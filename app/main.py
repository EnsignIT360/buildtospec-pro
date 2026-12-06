"""Contractor compliance tracker — bedroom finish demo.

FastAPI service: public marketing page + login, and a session-protected
tracker UI/API. Data in Cloud SQL (Postgres), files in Cloud Storage, AI via
the Gemini API (PDF client intake + photo completion analysis).
"""
import base64
import hashlib
import hmac
import json
import os
import re
import socket
import time
import urllib.request
import uuid
from datetime import datetime, timezone

import psycopg2
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from google.cloud import storage

PROJECT_ID = os.environ["GCP_PROJECT"]
BUCKET = os.environ["GCS_BUCKET"]
DB_DSN = os.environ["DB_DSN"]
GEMINI_API_KEY = os.environ["GEMINI_API_KEY"]
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")

storage_client = storage.Client(project=PROJECT_ID)
bucket = storage_client.bucket(BUCKET)

GEMINI_URL = (
    "https://generativelanguage.googleapis.com/v1beta/models/"
    + GEMINI_MODEL + ":generateContent?key=" + GEMINI_API_KEY
)

HOSTNAME = socket.gethostname()
SESSION_SECRET = os.environ.get(
    "SESSION_SECRET",
    hashlib.sha256(f"{DB_DSN}:{GEMINI_API_KEY}".encode()).hexdigest(),
).encode()

app = FastAPI(title="buildtospec.pro Compliance Tracker")
app.mount("/static", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "static")), name="static")


@app.middleware("http")
async def add_cdn_and_instance_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Backend-Instance"] = HOSTNAME
    path = request.url.path
    if request.method == "GET" and path.startswith("/static/"):
        response.headers.setdefault("Cache-Control", "public, max-age=86400")
    elif request.method == "GET" and path in ("/", "/login"):
        response.headers.setdefault("Cache-Control", "no-cache")
    else:
        response.headers["Cache-Control"] = "no-store, private"
    return response

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS clients (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    address TEXT,
    source TEXT DEFAULT 'manual',
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS projects (
    id SERIAL PRIMARY KEY,
    client_id INTEGER REFERENCES clients(id),
    name TEXT NOT NULL,
    room_type TEXT DEFAULT 'bedroom',
    measurements JSONB,
    paint_color TEXT,
    spec TEXT,
    completion_pct REAL,
    findings TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS findings TEXT;
CREATE TABLE IF NOT EXISTS photos (
    id SERIAL PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id),
    kind TEXT NOT NULL,
    gcs_uri TEXT NOT NULL,
    uploaded_at TIMESTAMPTZ DEFAULT now()
);
"""

def sign_session(username: str) -> str:
    """Create a stateless HMAC-signed session cookie valid across all autoscaled replicas."""
    exp = int(time.time()) + 86400 * 7
    payload = f"{username}:{exp}".encode()
    sig = hmac.new(SESSION_SECRET, payload, hashlib.sha256).hexdigest()
    return f"{base64.urlsafe_b64encode(payload).decode()}.{sig}"


def verify_session(token: str | None) -> str | None:
    if not token or "." not in token:
        return None
    try:
        b64, sig = token.rsplit(".", 1)
        payload = base64.urlsafe_b64decode(b64.encode())
        expected = hmac.new(SESSION_SECRET, payload, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        username, exp_str = payload.decode().rsplit(":", 1)
        if int(exp_str) < int(time.time()):
            return None
        return username
    except Exception:  # noqa: BLE001
        return None


def db():
    return psycopg2.connect(DB_DSN)


def hash_password(password: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), b"compliance-demo", 100_000).hex()


def init_db():
    with db() as conn, conn.cursor() as cur:
        cur.execute(SCHEMA)
        cur.execute(
            "INSERT INTO users (username, password_hash) VALUES ('admin', %s) ON CONFLICT (username) DO NOTHING",
            (hash_password("admin123"),))


@app.on_event("startup")
def startup():
    for _ in range(30):
        try:
            init_db()
            return
        except psycopg2.OperationalError:
            time.sleep(5)
    init_db()


def current_user(request: Request) -> str:
    username = verify_session(request.cookies.get("session"))
    if not username:
        raise HTTPException(401, "login required")
    return username


def gemini_generate(parts: list, json_mode: bool = False) -> str:
    body = {"contents": [{"role": "user", "parts": parts}]}
    if json_mode:
        body["generationConfig"] = {"responseMimeType": "application/json"}
    req = urllib.request.Request(
        GEMINI_URL, data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"})
    try:
        resp = json.loads(urllib.request.urlopen(req, timeout=120).read())
        cand = resp["candidates"][0]
        parts_out = cand.get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts_out if "text" in p)
        if not text:
            raise HTTPException(502, f"Gemini returned empty response ({cand.get('finishReason', 'unknown')})")
        return text
    except HTTPException:
        raise
    except Exception as e:  # noqa: BLE001
        detail = getattr(e, "read", lambda: b"")()[:300]
        raise HTTPException(502, f"Gemini API error: {e} {detail}")


def upload_to_gcs(file_bytes: bytes, content_type: str, folder: str) -> str:
    name = f"{folder}/{uuid.uuid4()}-{datetime.now(timezone.utc).timestamp()}"
    blob = bucket.blob(name)
    blob.upload_from_string(file_bytes, content_type=content_type)
    return f"gs://{BUCKET}/{name}"


def gcs_bytes(gcs_uri: str) -> bytes:
    return bucket.blob(gcs_uri.replace(f"gs://{BUCKET}/", "")).download_as_bytes()


def serve_page(name: str) -> HTMLResponse:
    with open(os.path.join(os.path.dirname(__file__), "static", name), encoding="utf-8") as f:
        return HTMLResponse(f.read())


# ---------- Health & Public pages & auth ----------

@app.get("/healthz")
def healthz():
    return {"status": "ok", "instance": HOSTNAME}


@app.get("/", response_class=HTMLResponse)
def landing():
    return serve_page("landing.html")


@app.get("/login", response_class=HTMLResponse)
def login_page():
    return serve_page("login.html")


@app.post("/login")
def login(request: Request, username: str = Form(...), password: str = Form(...)):
    with db() as conn, conn.cursor() as cur:
        cur.execute("SELECT password_hash FROM users WHERE username=%s", (username,))
        row = cur.fetchone()
    if not row or row[0] != hash_password(password):
        raise HTTPException(401, "invalid credentials")
    token = sign_session(username)
    resp = RedirectResponse("/app", status_code=303)
    resp.set_cookie("session", token, httponly=True, samesite="lax")
    return resp


@app.get("/logout")
def logout(request: Request):
    resp = RedirectResponse("/", status_code=303)
    resp.delete_cookie("session")
    return resp


@app.get("/app", response_class=HTMLResponse)
def tracker_page(request: Request):
    if not verify_session(request.cookies.get("session")):
        return RedirectResponse("/login", status_code=303)
    return serve_page("app.html")


# ---------- API (login required) ----------

@app.post("/clients")
def create_client(name: str = Form(...), email: str = Form(None), phone: str = Form(None),
                  address: str = Form(None), user: str = Depends(current_user)):
    with db() as conn, conn.cursor() as cur:
        cur.execute(
            "INSERT INTO clients (name, email, phone, address, source) VALUES (%s,%s,%s,%s,'manual') RETURNING id, name, email, phone, address",
            (name, email, phone, address))
        row = cur.fetchone()
    return {"id": row[0], "name": row[1], "email": row[2], "phone": row[3], "address": row[4]}


def parse_client_text(text: str) -> dict:
    email = re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", text)
    phone = re.search(r"(?:\+?\d[\d\s().-]{7,}\d)", text)
    name = None
    for line in text.splitlines():
        m = re.search(r"(?:client|name)\s*[:\-]\s*(.+)", line, re.IGNORECASE)
        if m:
            name = m.group(1).strip()
            break
    if not name:
        lines = [l.strip() for l in text.splitlines() if l.strip()]
        name = lines[0] if lines else None
    address = None
    for line in text.splitlines():
        if re.search(r"\d+\s+\w+.*(street|st|avenue|ave|road|rd|drive|dr|lane|ln|blvd)", line, re.IGNORECASE):
            address = line.strip()
            break
    return {"name": name, "email": email.group(0) if email else None,
            "phone": phone.group(0).strip() if phone else None, "address": address}


def extract_json_object(text: str) -> dict:
    """Parse the first JSON object from a Gemini response, stripping markdown fences if present."""
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if not m:
        raise ValueError("No JSON object found")
    return json.loads(m.group(0))


def detect_mime(data: bytes, fallback: str = "image/jpeg") -> str:
    """Detect real MIME type from file magic bytes so Gemini & browsers never fail on mismatched headers."""
    if data[:4] == b"%PDF":
        return "application/pdf"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    return fallback


def guess_mime(file: UploadFile, data: bytes, default: str = "image/jpeg") -> str:
    sniffed = detect_mime(data, "")
    if sniffed:
        return sniffed
    if file.content_type and file.content_type != "application/octet-stream":
        return file.content_type
    fname = (file.filename or "").lower()
    if fname.endswith(".pdf"):
        return "application/pdf"
    if fname.endswith(".png"):
        return "image/png"
    if fname.endswith(".webp"):
        return "image/webp"
    return default


@app.post("/clients/import")
async def import_client_document(file: UploadFile = File(...), user: str = Depends(current_user)):
    """Extract one or multiple clients from a PDF or camera photo using Gemini."""
    data = await file.read()
    mime = guess_mime(file, data, "application/pdf")
    source_kind = "pdf" if mime == "application/pdf" else "camera"
    gcs_uri = upload_to_gcs(data, mime, "client-intake")

    prompt = (
        "You are a contractor intake assistant. Inspect this document or photo (contract, intake sheet, "
        "handwritten note, or business card) and extract ALL client records visible. "
        "Respond with JSON only: "
        "{\"clients\": [{\"name\": \"<string>\", \"email\": <string or null>, "
        "\"phone\": <string or null>, \"address\": <string or null>}]}"
    )
    raw = gemini_generate([
        {"inline_data": {"mime_type": mime, "data": base64.b64encode(data).decode()}},
        {"text": prompt},
    ], json_mode=True)

    extracted = []
    try:
        parsed = extract_json_object(raw)
        for item in parsed.get("clients", []):
            if item.get("name"):
                extracted.append({
                    "name": str(item["name"]).strip(),
                    "email": item.get("email"),
                    "phone": item.get("phone"),
                    "address": item.get("address"),
                })
    except (ValueError, json.JSONDecodeError, TypeError):
        info = parse_client_text(raw)
        if info.get("name"):
            extracted.append(info)

    if not extracted:
        raise HTTPException(422, "No client details found in upload")

    created = []
    with db() as conn, conn.cursor() as cur:
        for c in extracted:
            cur.execute(
                "INSERT INTO clients (name, email, phone, address, source) VALUES (%s,%s,%s,%s,%s) "
                "RETURNING id, name, email, phone, address, source",
                (c.get("name"), c.get("email"), c.get("phone"), c.get("address"), source_kind))
            row = cur.fetchone()
            created.append({
                "id": row[0], "name": row[1], "email": row[2],
                "phone": row[3], "address": row[4], "source": row[5],
            })

    first = created[0]
    return {**first, "clients": created, "count": len(created), "file_uri": gcs_uri}


@app.get("/clients")
def list_clients(user: str = Depends(current_user)):
    with db() as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT c.id, c.name, c.email, c.phone, c.address, c.source, COUNT(p.id) "
            "FROM clients c LEFT JOIN projects p ON p.client_id = c.id "
            "GROUP BY c.id ORDER BY c.id DESC"
        )
        return [{"id": r[0], "name": r[1], "email": r[2], "phone": r[3],
                 "address": r[4], "source": r[5], "room_count": r[6]}
                for r in cur.fetchall()]


@app.get("/projects")
def list_projects(client_id: int = None, user: str = Depends(current_user)):
    """List rooms/projects (optionally filtered by client_id) with photo status."""
    with db() as conn, conn.cursor() as cur:
        sql = (
            "SELECT p.id, p.client_id, c.name, p.name, p.room_type, p.measurements, "
            "p.paint_color, p.spec, p.completion_pct, p.findings "
            "FROM projects p JOIN clients c ON c.id = p.client_id "
        )
        params = ()
        if client_id is not None:
            sql += "WHERE p.client_id = %s "
            params = (client_id,)
        sql += "ORDER BY p.id DESC"
        cur.execute(sql, params)
        rows = cur.fetchall()
        cur.execute("SELECT id, project_id, kind FROM photos ORDER BY id")
        photo_map: dict = {}
        for photo_id, pid, kind in cur.fetchall():
            entry = photo_map.setdefault(pid, {})
            entry[kind] = photo_id
    return [{
        "id": r[0], "client_id": r[1], "client_name": r[2], "name": r[3],
        "room_type": r[4], "measurements": r[5], "paint_color": r[6],
        "spec": r[7], "completion_pct": r[8], "findings": r[9],
        "before_photo_id": photo_map.get(r[0], {}).get("before"),
        "current_photo_id": photo_map.get(r[0], {}).get("current"),
    } for r in rows]


def _to_float(val):
    if val is None or val == "":
        return None
    try:
        m = re.search(r"-?\d+(?:\.\d+)?", str(val))
        return float(m.group(0)) if m else None
    except (ValueError, TypeError):
        return None


def _to_int(val):
    f = _to_float(val)
    return int(round(f)) if f is not None else None


@app.post("/projects/import-spec")
async def import_room_specs(client_id: int = Form(...), file: UploadFile = File(...),
                            user: str = Depends(current_user)):
    """Extract one or multiple room specs from a camera photo or PDF using Gemini Vision."""
    data = await file.read()
    mime = guess_mime(file, data, "image/jpeg")
    gcs_uri = upload_to_gcs(data, mime, f"room-specs/{client_id}")

    prompt = (
        "You are an AI contractor estimator. Inspect this camera photo or PDF document. "
        "It may be a room spec sheet, handwritten measurements, a floorplan, or a photo of a room itself. "
        "Extract EVERY room described (or if it is a photo of a single room, infer its name, approximate "
        "width_m, length_m, height_m, window_count, paint_color, and finish spec). "
        "Also set \"is_room_photo\": true ONLY if this upload is a real photograph of a physical room (not paper/PDF/floorplan). "
        "Respond with JSON only: {\"is_room_photo\": <boolean>, \"rooms\": [{\"name\": \"<e.g. Master Bedroom>\", "
        "\"room_type\": \"<bedroom|kitchen|bathroom|livingroom|office>\", "
        "\"width_m\": <number or null>, \"length_m\": <number or null>, \"height_m\": <number or null>, "
        "\"window_count\": <int or null>, \"paint_color\": <string or null>, \"spec\": <string>}]}"
    )
    raw = gemini_generate([
        {"inline_data": {"mime_type": mime, "data": base64.b64encode(data).decode()}},
        {"text": prompt},
    ], json_mode=True)
    try:
        parsed = extract_json_object(raw)
        rooms = parsed.get("rooms", [])
        is_room_photo = bool(parsed.get("is_room_photo")) and mime.startswith("image/")
    except (ValueError, json.JSONDecodeError, TypeError) as exc:
        raise HTTPException(502, f"Could not parse room specs from AI response: {raw[:240]}") from exc

    if not rooms:
        raise HTTPException(422, "No room specifications found in upload")

    created = []
    skipped_premium = []
    with db() as conn, conn.cursor() as cur:
        for rm in rooms:
            rtype = str(rm.get("room_type") or "bedroom").lower().strip()
            if rtype not in ("bedroom", "kitchen", "bathroom", "livingroom", "office"):
                rtype = "bedroom"
            if rtype != "bedroom":
                skipped_premium.append({"name": rm.get("name") or rtype.title(), "room_type": rtype})
                continue
            name = str(rm.get("name") or "Bedroom").strip()
            measurements = {
                "width_m": _to_float(rm.get("width_m")),
                "length_m": _to_float(rm.get("length_m")),
                "height_m": _to_float(rm.get("height_m")),
                "window_count": _to_int(rm.get("window_count")),
            }
            paint = rm.get("paint_color")
            spec = rm.get("spec") or "Walls painted, trim installed, floor finished"
            cur.execute(
                "INSERT INTO projects (client_id, name, room_type, measurements, paint_color, spec) "
                "VALUES (%s,%s,%s,%s,%s,%s) RETURNING id",
                (client_id, name, rtype, json.dumps(measurements), paint, spec))
            pid = cur.fetchone()[0]
            created.append({
                "id": pid, "client_id": client_id, "name": name, "room_type": rtype,
                "measurements": measurements, "paint_color": paint, "spec": spec,
            })

        # If the user snapped a photo of the actual room to read specs, attach it as the initial before photo
        if is_room_photo and len(created) == 1:
            cur.execute(
                "INSERT INTO photos (project_id, kind, gcs_uri) VALUES (%s, 'before', %s)",
                (created[0]["id"], gcs_uri))

    if not created and skipped_premium:
        raise HTTPException(402, "Only bedroom projects are available on the free plan — other room types are a premium feature.")

    return {"created": created, "skipped_premium": skipped_premium, "count": len(created),
            "is_room_photo": is_room_photo, "spec_uri": gcs_uri}


@app.post("/projects")
def create_project(client_id: int = Form(...), name: str = Form(...),
                   room_type: str = Form("bedroom"),
                   width_m: float = Form(None), length_m: float = Form(None),
                   height_m: float = Form(None), window_count: int = Form(None),
                   paint_color: str = Form(None), spec: str = Form(None),
                   user: str = Depends(current_user)):
    if room_type != "bedroom":
        raise HTTPException(402, "Only bedroom projects are available on the free plan — other room types are a premium feature.")
    measurements = {"width_m": width_m, "length_m": length_m, "height_m": height_m,
                    "window_count": window_count}
    with db() as conn, conn.cursor() as cur:
        cur.execute(
            "INSERT INTO projects (client_id, name, room_type, measurements, paint_color, spec) "
            "VALUES (%s,%s,%s,%s,%s,%s) RETURNING id",
            (client_id, name, room_type, json.dumps(measurements), paint_color, spec))
        pid = cur.fetchone()[0]
    return {"id": pid, "client_id": client_id, "name": name, "room_type": room_type,
            "measurements": measurements, "paint_color": paint_color, "spec": spec}


@app.get("/projects/{pid}")
def get_project(pid: int, user: str = Depends(current_user)):
    with db() as conn, conn.cursor() as cur:
        cur.execute("SELECT id, client_id, name, room_type, measurements, paint_color, spec, completion_pct, findings FROM projects WHERE id=%s", (pid,))
        r = cur.fetchone()
        if not r:
            raise HTTPException(404, "project not found")
        cur.execute("SELECT id, kind, gcs_uri, uploaded_at FROM photos WHERE project_id=%s ORDER BY id", (pid,))
        photos = [{"id": p[0], "kind": p[1], "gcs_uri": p[2], "uploaded_at": str(p[3])} for p in cur.fetchall()]
    return {"id": r[0], "client_id": r[1], "name": r[2], "room_type": r[3], "measurements": r[4],
            "paint_color": r[5], "spec": r[6], "completion_pct": r[7], "findings": r[8], "photos": photos}


@app.get("/projects/{pid}/photos/{photo_id}")
def get_photo_image(pid: int, photo_id: int, user: str = Depends(current_user)):
    with db() as conn, conn.cursor() as cur:
        cur.execute("SELECT gcs_uri FROM photos WHERE id=%s AND project_id=%s", (photo_id, pid))
        row = cur.fetchone()
    if not row:
        raise HTTPException(404, "photo not found")
    data = gcs_bytes(row[0])
    return Response(content=data, media_type=detect_mime(data, "image/jpeg"))


@app.post("/projects/{pid}/photos/{kind}")
async def upload_photo(pid: int, kind: str, file: UploadFile = File(...),
                       user: str = Depends(current_user)):
    if kind not in ("before", "current"):
        raise HTTPException(400, "kind must be 'before' or 'current'")
    data = await file.read()
    mime = guess_mime(file, data, "image/jpeg")
    gcs_uri = upload_to_gcs(data, mime, f"photos/{pid}")
    with db() as conn, conn.cursor() as cur:
        cur.execute("INSERT INTO photos (project_id, kind, gcs_uri) VALUES (%s,%s,%s) RETURNING id", (pid, kind, gcs_uri))
        photo_id = cur.fetchone()[0]
    return {"id": photo_id, "project_id": pid, "kind": kind, "gcs_uri": gcs_uri}


@app.post("/projects/{pid}/analyze")
def analyze(pid: int, user: str = Depends(current_user)):
    with db() as conn, conn.cursor() as cur:
        cur.execute("SELECT id, kind, gcs_uri FROM photos WHERE project_id=%s ORDER BY id", (pid,))
        photos = cur.fetchall()
        cur.execute("SELECT name, measurements, paint_color, spec FROM projects WHERE id=%s", (pid,))
        proj = cur.fetchone()
    if not proj:
        raise HTTPException(404, "project not found")
    by_kind = {p[1]: p for p in photos}
    if "current" not in by_kind:
        raise HTTPException(400, "upload at least a 'current' photo first")

    current_bytes = gcs_bytes(by_kind["current"][2])
    current_mime = detect_mime(current_bytes, "image/jpeg")
    parts = []
    if "before" in by_kind:
        before_bytes = gcs_bytes(by_kind["before"][2])
        before_mime = detect_mime(before_bytes, "image/jpeg")
        parts.append({"inline_data": {"mime_type": before_mime, "data": base64.b64encode(before_bytes).decode()}})
        parts.append({"inline_data": {"mime_type": current_mime, "data": base64.b64encode(current_bytes).decode()}})
        photo_note = "The FIRST image is the bedroom BEFORE work started. The SECOND image is the bedroom NOW."
    else:
        parts.append({"inline_data": {"mime_type": current_mime, "data": base64.b64encode(current_bytes).decode()}})
        photo_note = "This image is the bedroom NOW (no before photo was provided)."

    prompt = (
        f"You are a contractor compliance inspector. A bedroom was renovated to this spec: {proj[3] or 'walls painted, trim installed, floor finished, fixtures complete'}. "
        f"Required paint color: {proj[2] or 'unspecified'}. Room measurements: {json.dumps(proj[1])}. "
        f"{photo_note} "
        "Estimate what percentage of the spec is complete (0-100) and check whether each spec item is done. "
        "Respond as JSON only: {\"completion_pct\": <number>, \"findings\": \"<short bullet list of what is done and what is missing>\"}."
    )
    parts.append({"text": prompt})
    text = gemini_generate(parts, json_mode=True)
    try:
        result = extract_json_object(text)
        pct = float(result["completion_pct"])
    except (ValueError, json.JSONDecodeError, KeyError, TypeError):
        raise HTTPException(502, f"Model returned unparsable result: {text[:300]}")
    findings = result.get("findings", "")
    if isinstance(findings, list):
        findings = "\n".join(str(x) for x in findings)
    with db() as conn, conn.cursor() as cur:
        cur.execute("UPDATE projects SET completion_pct=%s, findings=%s WHERE id=%s", (pct, findings, pid))
    return {"project_id": pid, "completion_pct": pct, "findings": findings}


@app.get("/projects/{pid}/report")
def report(pid: int, user: str = Depends(current_user)):
    with db() as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT p.id, p.name, p.room_type, p.measurements, p.paint_color, p.spec, p.completion_pct, p.findings, "
            "c.name, c.email, c.phone, c.address FROM projects p JOIN clients c ON c.id = p.client_id WHERE p.id=%s",
            (pid,))
        r = cur.fetchone()
        if not r:
            raise HTTPException(404, "project not found")
        cur.execute("SELECT kind, gcs_uri, uploaded_at FROM photos WHERE project_id=%s ORDER BY id", (pid,))
        photos = [{"kind": p[0], "gcs_uri": p[1], "uploaded_at": str(p[2])} for p in cur.fetchall()]
    return {
        "project": {"id": r[0], "name": r[1], "room_type": r[2], "measurements": r[3],
                    "paint_color": r[4], "spec": r[5], "completion_pct": r[6], "findings": r[7]},
        "client": {"name": r[8], "email": r[9], "phone": r[10], "address": r[11]},
        "photos": photos,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
