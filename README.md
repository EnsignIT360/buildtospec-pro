# FinishLine — Contractor Compliance Tracker (Bedroom Demo)

A web app for contractors to track finishing work on a bedroom: client intake
(manual or PDF/photo parsed by AI), room measurements/spec, before/after photo
upload, AI compliance check (completion %), and a progress report. Marketing
landing page with a scroll-driven 3D animation is public; the tracker is behind
login. Deployed on **Google Kubernetes Engine** with HTTPS at
**https://buildtospec.pro**.

---

## 1. Architecture

```
Browser ──HTTPS──> GCE Ingress (136.82.31.57, managed cert) ──> K8s Service (ClusterIP)
                                                                    │
                                          Deployment compliance-api (FastAPI)
                                          ├── container: api (uvicorn :8080)
                                          └── sidecar: cloud-sql-proxy ──> Cloud SQL Postgres
                                          api also calls: Cloud Storage (uploads), Gemini API (AI)
```

| Component | Detail |
|---|---|
| GCP project | `compliance-demo-2676` (billing: `016D8A-3119AB-0F0A58`) |
| GKE cluster | `compliance-cluster`, zone `us-central1-a`, 2× e2-standard-2, autoscaling 1–3 |
| Database | Cloud SQL Postgres 15 `compliance-db`, db `compliance`, user `complianceapp` / `AppPass123!` (root: `RootPass123!`) |
| Storage | GCS bucket `compliance-demo-2676-uploads` |
| Images | Artifact Registry `us-central1-docker.pkg.dev/compliance-demo-2676/compliance-repo/compliance-api` |
| AI | Gemini API (`gemini-3.5-flash-lite` via `generativelanguage.googleapis.com`), API key stored in k8s secret (key belongs to project `gen-lang-client-0030556385`) |
| Domain | `buildtospec.pro` + `www`, A records → Ingress IP `136.82.31.57`; managed cert `buildtospec-cert` (Active) |
| Auth | `users` table in Postgres, PBKDF2-hashed passwords, httpOnly session cookie. Demo login: **admin / admin123** |

## 2. API

All `/clients`, `/projects*` endpoints require the session cookie (401 otherwise).

| Method & path | Purpose |
|---|---|
| `GET /` | Public marketing landing page (3D scroll animation) |
| `GET /login`, `POST /login` | Login page / auth (form fields `username`, `password`) |
| `GET /app` | Tracker UI (redirects to `/login` if not authed) |
| `POST /clients` | Manual client create (form: name, email, phone, address) |
| `POST /clients/import` | Upload PDF/photo of intake doc → Gemini extracts client(s) → DB |
| `GET /clients` | List clients |
| `POST /projects` | Create project (client_id, name, room_type, width_m, length_m, height_m, window_count, paint_color, spec). Only `room_type=bedroom` allowed; others → 402 "premium feature" |
| `GET /projects/{id}` | Project detail incl. photos & completion_pct |
| `POST /projects/{id}/photos/before|current` | Upload photo (multipart `file`) → GCS |
| `POST /projects/{id}/analyze` | Gemini compares before/current photos vs spec → `{completion_pct, findings}` |
| `GET /projects/{id}/report` | Full progress report JSON |

## 3. Local layout

```
final-project/
├── app/
│   ├── main.py            # FastAPI app (auth, API, Gemini calls)
│   ├── Dockerfile
│   ├── requirements.txt
│   └── static/            # landing.html, login.html, app.html, hero.js, three.min.js (self-hosted)
└── k8s/
    ├── namespace.yaml
    ├── deployment.yaml    # api + cloud-sql-proxy sidecar, env from secret compliance-secrets
    ├── service.yaml       # ClusterIP (Ingress terminates public traffic)
    ├── ingress.yaml       # Ingress + ManagedCertificate + FrontendConfig (HTTP→HTTPS redirect)
    ├── serviceaccount.yaml
    └── sa-key.json        # GCP SA key (compliance-app@…) — keep private, do not commit
```

## 4. Environment variables (set via k8s secret `compliance-secrets`)

- `db-dsn` = `host=127.0.0.1 port=5432 dbname=compliance user=complianceapp password=AppPass123!`
- `gemini-api-key` = Gemini API key (from project `gen-lang-client-0030556385`)
- `gcp-sa.json` = service account key for GCS access
- Container env: `GCP_PROJECT=compliance-demo-2676`, `GCP_REGION=us-central1`, `GCS_BUCKET=compliance-demo-2676-uploads`, `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), `GOOGLE_APPLICATION_CREDENTIALS=/secrets/gcp-sa.json`

## 5. Deploy / redeploy

```bash
export PATH="$LOCALAPPDATA/Google/Cloud SDK/google-cloud-sdk/bin:$LOCALAPPDATA/Python312:$PATH"
gcloud config set project compliance-demo-2676
cd app
docker build -t us-central1-docker.pkg.dev/compliance-demo-2676/compliance-repo/compliance-api:latest .
docker push us-central1-docker.pkg.dev/compliance-demo-2676/compliance-repo/compliance-api:latest
kubectl rollout restart deployment/compliance-api -n compliance
```

First-time infra (already done): project created + billing linked, APIs enabled
(container, artifactregistry, sqladmin, storage, vision, aiplatform,
generativelanguage, iamcredentials, compute), SQL instance/db/user, GKE
cluster + `get-credentials`, GCS bucket, AR repo, SA `compliance-app` with
storage.objectAdmin + cloudsql.client + editor (demo scope), secret
`compliance-secrets`, Ingress resources.

Tooling installed on the machine: Google Cloud SDK + gke-gcloud-auth-plugin at
`%LOCALAPPDATA%\Google\Cloud SDK`, Python 3.12 embeddable at
`%LOCALAPPDATA%\Python312`, 7-Zip. `~/.bashrc` prepends both to PATH.

## 6. Domain & HTTPS

- DNS (at registrar): `A @ → 136.82.31.57`, `A www → 136.82.31.57`, TTL 300
- Cert: `kubectl get managedcertificate buildtospec-cert -n compliance`
  (takes 10–60 min after DNS points at the Ingress; check `kubectl describe`
  for `ProvisioningFailed` if stuck)
- HTTP→HTTPS redirect via FrontendConfig `buildtospec-frontend`

## 7. Notes / gotchas

- Vertex AI publisher models return 404 on this new project (Model Garden not
  provisioned); the app therefore uses the **Gemini API with an API key**.
  Gemini occasionally returns 503 under load — the app surfaces it as 502; retry.
- Room types other than bedroom are greyed out in the UI and rejected with
  402 server-side ("premium feature").
- Sessions are in-memory (single replica) — restarting the pod logs everyone out.
- Cloud SQL is reached through the `cloud-sql-proxy` sidecar using the SA key
  (Workload Identity was not fully enabled); app retries DB connect at startup.

## 8. Cleanup (avoid charges)

```bash
gcloud container clusters delete compliance-cluster --zone=us-central1-a
gcloud sql instances delete compliance-db
gcloud storage buckets delete gs://compliance-demo-2676-uploads --force
# optionally: gcloud projects delete compliance-demo-2676
```
