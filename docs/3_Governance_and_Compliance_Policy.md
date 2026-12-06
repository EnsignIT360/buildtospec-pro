# Deliverable 3: Governance & Compliance Policy — BuildToSpec.pro

## 1. Purpose & Scope
This Governance & Compliance Policy establishes the identity, access control, data protection, and network perimeter standards for **BuildToSpec Compliance Group** (`buildtospec.pro`), hosted in Google Cloud Platform project `compliance-demo-2676` (`us-central1-a`) and fronted by Cloudflare.

## 2. Regulatory & Compliance Requirements
Although BuildToSpec.pro is not a healthcare (HIPAA) platform, it processes **Personally Identifiable Information (PII)** (client names, addresses, contact details, contractor logins) and **proprietary jobsite imagery**:
- **GDPR / CCPA Alignment**: Client and contractor data is collected strictly for compliance tracking, protected via TLS 1.2+ in transit and Google-managed AES-256 encryption at rest (Cloud SQL & GCS), and scoped by authenticated project ownership.
- **SOC 2 Operational Controls**: All production deployments are automated and auditable through GitHub Actions commit history (`EnsignIT360/buildtospec-pro`), container image digests in Artifact Registry, and Cloud Monitoring / Cloud Logging telemetry.
- **Secret Hygiene**: Service account keys (`k8s/sa-key.json`, `.env`, `*.key`) are blocked from version control via `.gitignore` and injected only through GitHub Actions Encrypted Secrets (`GCP_SA_KEY`) or Kubernetes Secrets (`compliance-secrets`).

## 3. IAM & Identity Protection Strategy
Our architecture enforces **separation of duties** and **least-privilege IAM** across human operators, CI/CD pipelines, and runtime workloads:
- **Runtime Workload Identity (`compliance-app@compliance-demo-2676.iam.gserviceaccount.com`)**:
  - `roles/cloudsql.client` — encrypted Cloud SQL Auth Proxy connectivity to PostgreSQL.
  - `roles/storage.objectAdmin` — read/write access to jobsite photo buckets in GCS.
  - `roles/aiplatform.user` — invocation of Gemini AI models for photo verification.
  - *(Hardening Note: Legacy `roles/editor` from initial prototyping is slated for removal in favor of strictly the three scoped roles above.)*
- **CI/CD Deployer Identity (`github-actions-deployer@compliance-demo-2676.iam.gserviceaccount.com`)**:
  - `roles/artifactregistry.writer` — push built container images to `compliance-repo`.
  - `roles/container.developer` — authenticate to `compliance-cluster` and roll out Kubernetes manifests.
  - Cannot read Cloud SQL data, GCS customer photos, or modify IAM policies.
- **End-User Authentication**: Contractor sessions use stateless **HMAC-SHA256 signed HTTP-only cookies** (`SameSite=Lax`, `Secure` in production), eliminating in-memory session affinity and preventing session forgery.

## 4. Google Identity-Aware Proxy (IAP) & Zero Trust Perimeter
To protect internal administrative, monitoring, and staging endpoints:
- **Google Identity-Aware Proxy (IAP)**: IAP is used as the Zero Trust identity gate in front of internal GCP Load Balancer backends and administrative surfaces, verifying Google Workspace / IAM identity and context-aware access policies *before* requests reach GKE services.
- **Edge & Ingress Defense-in-Depth**: Cloudflare proxies public DNS (`buildtospec.pro`, `www.buildtospec.pro`) with Full TLS, WAF/DDoS protection, and origin IP masking (`136.82.31.57`), while GKE workloads run on private ClusterIP services (`34.118.237.143:80 -> 8080`) reachable only via `compliance-ingress`.

## 5. Cloud Services Access Control Summary
| Cloud Service | Principal / Identity | Role / Mechanism | Access Scope |
| :--- | :--- | :--- | :--- |
| **Cloudflare DNS & CDN** | Admin / API Token | Zone Admin + Edge Cache Rules | Public DNS (`buildtospec.pro`), `/static/*` edge cache |
| **GCP HTTP(S) LB / IAP** | `compliance-ingress` + IAP | TLS Termination & Identity Gate | Routes HTTPS `80/443` to `compliance-api` ClusterIP |
| **GKE (`compliance-cluster`)** | `github-actions-deployer@` | `roles/container.developer` | Deployments, Services, HPA in namespace `compliance` |
| **Artifact Registry** | `github-actions-deployer@` | `roles/artifactregistry.writer` | Push `compliance-api` Docker images |
| **Cloud SQL (PostgreSQL)** | `compliance-app@` (Proxy) | `roles/cloudsql.client` | Encrypted `127.0.0.1:5432` sidecar tunnel |
| **Cloud Storage (GCS)** | `compliance-app@` | `roles/storage.objectAdmin` | Before/after jobsite photo storage |
| **Gemini AI / Vertex AI** | `compliance-app@` | `roles/aiplatform.user` | Automated spec compliance photo analysis |
