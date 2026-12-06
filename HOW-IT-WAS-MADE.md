# How FinishLine was made

A build log of the bedroom compliance tracker, from empty folder to
https://buildtospec.pro on GKE.

## 1. Scoping

Started as a broad "contractor compliance tracker" (multi-room, multi-project,
invoicing). Scope was deliberately cut to a **single bedroom demo**: client
intake (manual + PDF parsed by AI), room measurements/paint/spec, before+after
photos with an AI completion estimate, and a progress report. Everything else
was deferred.

## 2. Getting the machine ready

The edge machine had Docker and kubectl (pointing at minikube) but **no gcloud
CLI and no Python**. Installed:

- Google Cloud SDK 594.0.1 → `%LOCALAPPDATA%\Google\Cloud SDK` (the zip was
  extracted with 7-Zip after `unzip`/`tar`/PowerShell all failed or were too
  slow on Windows; 7-Zip was installed via its MSI)
- Python 3.12.7 embeddable → `%LOCALAPPDATA%\Python312` (gcloud's bundled
  scripts need `python` on PATH)
- `gke-gcloud-auth-plugin` component (kubectl couldn't auth to GKE without it)
- Both paths added to `~/.bashrc`

Then `gcloud auth login` (browser flow), created a **new project**
`compliance-demo-2676`, linked billing account `016D8A-3119AB-0F0A58`, and
enabled the needed APIs (container, artifactregistry, sqladmin, storage,
aiplatform, vision, generativelanguage, iamcredentials, compute, cloudbuild).

## 3. Infrastructure

- **Cloud SQL** Postgres 15 `compliance-db` (db-f1-micro), database
  `compliance`, user `complianceapp`
- **GKE** `compliance-cluster` in us-central1-a (2× e2-standard-2, autoscaling)
- **Artifact Registry** repo `compliance-repo` (Docker) in us-central1
- **GCS bucket** `compliance-demo-2676-uploads`
- **Service account** `compliance-app@…` with storage.objectAdmin,
  cloudsql.client, editor (demo scope); key stored as k8s secret
  `compliance-secrets` (`gcp-sa.json`) and mounted into the pod

## 4. The app (FastAPI, single service)

`app/main.py` — one FastAPI container plus a `cloud-sql-proxy` sidecar:

- Tables: `users`, `clients`, `projects`, `photos`
- Auth: PBKDF2-hashed passwords, httpOnly session cookie; `/`, `/login` public,
  `/app` and all data APIs behind `Depends(current_user)`. Demo: admin/admin123
- Endpoints: client create/import, project CRUD, photo upload, AI analyze,
  report
- **AI choice saga**: Vertex AI publisher models returned 404 for every model on
  the brand-new project (Model Garden access isn't provisioned for new
  projects), and the Gemini API free tier was credit-depleted (402) on the new
  project. Fix: created an API key in the user's existing
  `gen-lang-client-0030556385` project and call the **Gemini API**
  (`gemini-3.5-flash-lite`) directly via REST. Used for PDF/photo client
  extraction (multimodal inline_data) and for the before/after photo
  compliance check (returns JSON `completion_pct` + findings)
- Early iteration used Cloud Vision OCR/labels; replaced by Gemini once the
  key worked
- Bug fixes along the way: Vision proto field is `image_uri` not `gcs_uri`;
  PDF OCR needs `BatchAnnotateFilesRequest` (later replaced by Gemini anyway);
  SQL proxy sidecar needed the SA key via `GOOGLE_APPLICATION_CREDENTIALS`
  (node scopes were insufficient); app retries DB connect at startup; a
  `RETUR`→`RETURNING` typo in the client insert was fixed

## 5. Frontend

Three static pages served by FastAPI (`/static` mounted, Three.js self-hosted):

- `landing.html` — marketing page. First a standard hero; then reworked into a
  **scroll-driven story**: sticky full-viewport 3D stage with scrolling text
  "beats", progress rail on the right, cards highlight as the 3D scene reacts
- `hero.js` — Three.js scene synced to scroll: miniature diorama house on a
  wooden base (Airbnb-commercial style), roof lifts off, siding strips away to
  expose framing/floorplan, bedroom glows, room badges appear, a phone rises
  and "photographs" the room, camera zooms into the phone screen where the spec
  checklist draws ✓/✗ marks and a progress bar
- `login.html`, `app.html` — tracker UI; room-type selector with only Bedroom
  enabled, other rooms disabled + "Premium" badge (server enforces with 402)
- Palette: warm off-white `#faf8f5`, charcoal ink, **Airbnb coral `#ff5a5f`**
  (replaced an earlier indigo scheme)

## 6. Deployment & domain

1. `docker build` / `push` to Artifact Registry, `kubectl apply` of
   `k8s/*.yaml`, `rollout restart` on changes
2. Public exposure moved from Service `LoadBalancer` to **GCE Ingress**
   (ClusterIP service) so TLS can terminate properly
3. `ManagedCertificate` for `buildtospec.pro` + `www.buildtospec.pro`;
   `FrontendConfig` for HTTP→HTTPS redirect
4. Reserved a static IP first, then released it once the Ingress had its own
   (`136.82.31.57`); registrar DNS: `A @/www → 136.82.31.57`
5. Cert went `Provisioning` → `Active` after ~37 min (DNS was already correct);
   https://buildtospec.pro and https://www.buildtospec.pro now return 200

## 7. Verified end to end

- Landing page 200, scroll beats + 3D animation assets served
- Login (admin/admin123) → 303 to /app; wrong password → 401; API 401 without
  session
- PDF import via Gemini → client row created
- Project create (bedroom OK; kitchen → 402)
- Photo upload → GCS; analyze → Gemini completion % + findings; report JSON
- HTTPS 200 on both hosts with valid cert

## 8. Cost note

GKE cluster + Cloud SQL run continuously — to avoid charges, delete the
cluster and SQL instance (commands in README §8).
