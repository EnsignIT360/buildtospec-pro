# BuildToSpec.pro — Contractor Compliance Tracker (IT 360 Final Project)

**Live Application:** [https://buildtospec.pro](https://buildtospec.pro)  
**GitHub Repository:** [https://github.com/EnsignIT360/buildtospec-pro](https://github.com/EnsignIT360/buildtospec-pro)  
**Team Members:** Aaron Smith, Edgar Osorio Lagunas, Alan Sanchez, Carlos Vazquez

> [!NOTE]
> **BuildToSpec.pro** is a cloud-native contractor compliance and AI photo-verification platform built with **FastAPI**, **Three.js**, **Google Kubernetes Engine (GKE)**, **Cloud SQL (PostgreSQL)**, **Google Cloud Storage**, **Gemini AI**, **Cloudflare DNS/CDN**, **Locust**, **Cloud Monitoring**, and **GitHub Actions CI/CD**.

---

## 7.1 Final Project Deliverables Index

| # | Deliverable | Document / File Location | Key Evidence & Configs |
| :-: | :--- | :--- | :--- |
| **1** | **Business Project Summary** | [`docs/1_Business_Project_Summary.md`](./docs/1_Business_Project_Summary.md) | Organization, problem statement, cloud strategy, scalability & security alignment |
| **2** | **CI/CD Pipeline & Automated Deployment** | [`docs/2_CICD_Pipeline_and_Deployment.md`](./docs/2_CICD_Pipeline_and_Deployment.md) | [`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml), [`app/Dockerfile`](./app/Dockerfile), [`k8s/`](./k8s/), [`docs/github_actions_run.png`](./docs/github_actions_run.png) |
| **3** | **Governance & Compliance Policy** | [`docs/3_Governance_and_Compliance_Policy.md`](./docs/3_Governance_and_Compliance_Policy.md) | Compliance posture, least-privilege IAM, Google IAP / Zero Trust perimeter, access control matrix |
| **4** | **Secure Infrastructure Setup** | [`docs/4_Secure_Infrastructure_Setup.md`](./docs/4_Secure_Infrastructure_Setup.md) | Verified IAM roles, auth flow, security checklist, [`docs/api_healthz.png`](./docs/api_healthz.png) |
| **5** | **Load Balancing & Traffic Simulation** | [`docs/5_Load_Balancing_and_Traffic_Simulation.md`](./docs/5_Load_Balancing_and_Traffic_Simulation.md) | [`docs/architecture_diagram.png`](./docs/architecture_diagram.png), [`k8s/hpa.yaml`](./k8s/hpa.yaml), [`loadtest/locustfile.py`](./loadtest/locustfile.py), [`infra/nginx-lb.conf`](./infra/nginx-lb.conf) |
| **All** | **Combined Final Project Report (Word)** | [`docs/7.1_Team_Final_Project_Report.docx`](./docs/7.1_Team_Final_Project_Report.docx) | Complete 5-part report + Individual Reflection template |

---

## Previous Weekly Deliverables Included in [`docs/`](./docs/)
- **Week 6 Lab 1 (Load Balancer, DNS & CDN):** [`docs/Lab_6.2_Team_Lab_1_Deliverables.docx`](./docs/Lab_6.2_Team_Lab_1_Deliverables.docx)
- **Week 6 Lab 2 (Autoscaling, Locust & Monitoring):** [`docs/Lab_6.3_Team_Lab_2_Deliverables.docx`](./docs/Lab_6.3_Team_Lab_2_Deliverables.docx)
- **Week 6 Team Project Report:** [`docs/Week_6_Team_Project_Report.docx`](./docs/Week_6_Team_Project_Report.docx)
- **Week 6 Team Scrum Report:** [`docs/Week_6_Team_Scrum_Report.docx`](./docs/Week_6_Team_Scrum_Report.docx)

---

## Architecture & Repository Layout

```text
final-project/
├── .github/workflows/ci-cd.yml   # Automated CI validation + Docker build/push + GKE rollout
├── .gitignore                    # Excludes k8s/sa-key.json, *.key, .env, __pycache__
├── README.md                     # Final project deliverables index (this file)
├── app/
│   ├── main.py                   # FastAPI app (stateless HMAC cookies, /healthz, CDN headers, Gemini AI)
│   ├── Dockerfile                # Container image build definition
│   ├── requirements.txt
│   └── static/                   # 3D landing page, login, tracker UI, hero.js, three.min.js
├── k8s/
│   ├── namespace.yaml            # compliance namespace
│   ├── serviceaccount.yaml       # compliance-sa
│   ├── deployment.yaml           # compliance-api + cloud-sql-proxy sidecar + /healthz probes
│   ├── service.yaml              # ClusterIP 34.118.237.143:80 -> 8080
│   ├── hpa.yaml                  # HorizontalPodAutoscaler (1-5 pods @ 60% CPU)
│   └── ingress.yaml              # GCE Ingress (136.82.31.57) + ManagedCertificate + FrontendConfig
├── infra/
│   └── nginx-lb.conf             # Reference NGINX Load Balancer config
├── loadtest/
│   └── locustfile.py             # Locust traffic simulation script (200-800 users)
└── docs/                         # Final project deliverables (1-5), diagrams, screenshots & Word reports
```
