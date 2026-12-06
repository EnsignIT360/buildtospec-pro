# Deliverable 1: Business Project Summary — BuildToSpec.pro

## Organization & Business Problem
**BuildToSpec Compliance Group** is a fictional mid-sized residential and commercial general contracting firm managing dozens of active renovation and build-out sites across multiple subcontractors. Historically, the company relied on ad-hoc text messages, email threads, and manual spreadsheets to verify that rooms and trades met project specifications. When clients or inspectors disputed whether electrical, framing, drywall, or finish work was completed to spec, project managers spent hours hunting for dated photos and measurements—leading to delayed sign-offs, costly rework, and payment disputes.

## Deployed Cloud Solution (`buildtospec.pro`)
To solve this, our team designed and deployed **BuildToSpec.pro**, a cloud-native **Contractor Compliance Tracker & AI Verification Platform** at [https://buildtospec.pro](https://buildtospec.pro):
- **Interactive 3D Client & Job Walkthrough**: A responsive web portal (`FastAPI` + `Three.js`) where contractors and project managers record clients, job sites, room measurements, and specification checklists.
- **AI-Powered Photo Verification**: Before-and-after jobsite photos are uploaded securely to **Google Cloud Storage (GCS)** and analyzed by **Gemini AI (`Vertex AI / google-genai`)** to verify whether work meets documented specifications and automatically generate client-ready compliance reports.
- **Managed Persistence**: Client records, room specs, and compliance statuses are stored in **Google Cloud SQL (PostgreSQL)** via an encrypted Cloud SQL Auth Proxy sidecar.
- **Global Edge Delivery & Cloud-Native Compute**: Fronted by **Cloudflare DNS & CDN** (`buildtospec.pro`) and hosted on **Google Kubernetes Engine (GKE)** behind a **GCP HTTP(S) Load Balancer** (`136.82.31.57`).

## Why This Solution Is Scalable, Secure, and Realistic
- **Scalable**: Stateless HMAC-signed session cookies allow any GKE pod to serve any authenticated user. Static assets (`/static/*`) are cached at Cloudflare's edge (`cf-cache-status: HIT`, 33 ms median), while **GKE HorizontalPodAutoscaler (`1–5` pods @ `60%` CPU)** and **Node Pool Autoscaling (`1–3` `e2-standard-2` nodes)** scale compute automatically—validated up to **800 concurrent simulated users (257.8 RPS, 0% failures)** with Locust.
- **Secure**: All traffic is TLS-encrypted end-to-end through Cloudflare and GCP Load Balancing. Workload credentials are separated by least-privilege IAM service accounts (`compliance-app@` for runtime Cloud SQL/GCS/Gemini AI; `github-actions-deployer@` for CI/CD), secrets are excluded from source control via `.gitignore` and stored in Kubernetes Secrets / GitHub Actions Secrets, and HTTP-only HMAC cookies prevent client-side session tampering.
- **Realistic**: General contractors operate from mobile devices on active jobsites where network latency varies and reporting surges occur at the end of each workday. Combining edge caching for 3D/JS assets, managed PostgreSQL and object storage, automated GitHub Actions CI/CD, and Cloud Monitoring directly mirrors how modern SaaS field-operations platforms operate in production.
