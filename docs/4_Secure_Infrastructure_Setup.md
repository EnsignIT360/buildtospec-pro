# Deliverable 4: Secure Infrastructure Setup — BuildToSpec.pro

## 1. Secure Service-to-Service Architecture
In **BuildToSpec.pro**, the FastAPI application (`compliance-api`) communicates securely with **Google Cloud SQL (PostgreSQL 15)**, **Google Cloud Storage (`compliance-demo-2676-uploads`)**, and **Gemini AI (`gemini-3.5-flash-lite`)** without exposing any database or storage endpoints to the public internet:

1. **Client → Edge & Ingress TLS**: End-user browsers connect over HTTPS to **Cloudflare** (`buildtospec.pro`), which forwards traffic over TLS to the **GCP HTTP(S) Load Balancer** (`compliance-ingress`, `136.82.31.57`, managed TLS certificate `buildtospec-cert`).
2. **Ingress → Private Kubernetes Service**: Public traffic terminates at the Load Balancer and routes internally to `Service/compliance-api` (`ClusterIP 34.118.237.143:80 -> 8080`) inside namespace `compliance`.
3. **Stateless Application Auth**: `POST /login` validates PBKDF2-hashed credentials against PostgreSQL and issues an **HMAC-SHA256 signed HTTP-only session cookie** (`SameSite=Lax`), allowing any pod replica to verify requests without in-memory state.
4. **Pod → Cloud SQL (Encrypted Sidecar Tunnel)**: Inside each pod, the `api` container connects to `127.0.0.1:5432`, which is served by the `cloud-sql-proxy` sidecar container authenticating via the `compliance-app@` IAM Service Account (`roles/cloudsql.client`) over an encrypted Cloud SQL Auth Proxy tunnel.
5. **Pod → Cloud Storage & Gemini AI**: Jobsite photos are uploaded to GCS using the `compliance-app@` service account (`roles/storage.objectAdmin`), and AI compliance checks invoke Gemini via an API key stored in Kubernetes Secret `compliance-secrets`.
6. **CI/CD → Artifact Registry & GKE**: GitHub Actions authenticates as `github-actions-deployer@` (`GCP_SA_KEY` secret) with `roles/artifactregistry.writer` and `roles/container.developer`.

## 2. Verified IAM Role & Service Account Configuration
Output from `gcloud projects get-iam-policy compliance-demo-2676` for our workload and CI/CD service accounts:

```text
ROLE                           MEMBERS
roles/aiplatform.user          serviceAccount:compliance-app@compliance-demo-2676.iam.gserviceaccount.com
roles/artifactregistry.writer  serviceAccount:github-actions-deployer@compliance-demo-2676.iam.gserviceaccount.com
roles/cloudsql.client          serviceAccount:compliance-app@compliance-demo-2676.iam.gserviceaccount.com
roles/container.developer      serviceAccount:github-actions-deployer@compliance-demo-2676.iam.gserviceaccount.com
roles/storage.objectAdmin      serviceAccount:compliance-app@compliance-demo-2676.iam.gserviceaccount.com
```

## 3. Working API Call Verification
Live API verification against `https://buildtospec.pro/healthz` confirms end-to-end TLS, Cloudflare routing, load-balanced pod distribution (`X-Backend-Instance`), and healthy backend execution:

![Live API Health Check Response](./api_healthz.png)

```text
GET https://buildtospec.pro/healthz -> 200 OK (X-Backend-Instance: compliance-api-66c88b6dfd-svqv4 / twwqp)
GET https://buildtospec.pro/static/hero.js -> 200 OK (server: cloudflare, cf-cache-status: HIT)
```

## 4. Completed Security Checklist
- [x] **End-to-End HTTPS**: Cloudflare Full TLS + GCP `ManagedCertificate` (`buildtospec-cert`) + `FrontendConfig` HTTP-to-HTTPS redirect.
- [x] **Private Backend Compute**: `compliance-api` exposed only as `ClusterIP` (`34.118.237.143`) behind `compliance-ingress`—no direct public pod IPs.
- [x] **Database Isolation**: Cloud SQL accessed exclusively through the encrypted `cloud-sql-proxy` sidecar on `127.0.0.1:5432`.
- [x] **Secrets Management**: DB DSN, Gemini API key, and runtime SA JSON stored in Kubernetes Secret `compliance-secrets`; CI/CD key stored in GitHub Encrypted Secret `GCP_SA_KEY`.
- [x] **Repository Secret Hygiene**: `.gitignore` blocks `k8s/sa-key.json`, `*.key`, `*.pem`, and `.env` from ever being committed to the public GitHub repository.
- [x] **Stateless Tamper-Proof Sessions**: PBKDF2 password hashing + HMAC-SHA256 signed `HttpOnly` session cookies + `Cache-Control: no-store, private` on authenticated API responses.
- [x] **Least-Privilege CI/CD Identity**: Dedicated `github-actions-deployer@` service account restricted to `roles/artifactregistry.writer` and `roles/container.developer`.
