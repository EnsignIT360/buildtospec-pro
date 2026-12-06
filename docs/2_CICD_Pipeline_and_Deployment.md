# Deliverable 2: CI/CD Pipeline & Automated Deployment — BuildToSpec.pro

## 1. Pipeline Overview (Build → Test → Deploy)
Our team automated build, validation, container registry publishing, and GKE deployment using **GitHub Actions**, **Docker**, and **Google Kubernetes Engine (GKE)** in [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml):

1. **Trigger**: Runs automatically on every `push` or `pull_request` to `main`, plus manual `workflow_dispatch`.
2. **CI Validation Job (`Validate App, K8s Manifests & Docker Build`)**:
   - Checks out `EnsignIT360/buildtospec-pro`.
   - Sets up Python 3.12 and runs syntax/bytecode compilation checks (`python -m py_compile app/main.py loadtest/locustfile.py`).
   - Validates that [`app/Dockerfile`](../app/Dockerfile) builds cleanly (`docker build -t compliance-api:ci ./app`).
3. **CD Deployment Job (`Push to Artifact Registry & Deploy to GKE`)**:
   - Runs on `push` to `main` when `ENABLE_GKE_DEPLOY == 'true'`.
   - Authenticates to GCP using `google-github-actions/auth@v2` and the encrypted `GCP_SA_KEY` secret (`github-actions-deployer@compliance-demo-2676.iam.gserviceaccount.com`).
   - Builds and tags the container image with both `${{ github.sha }}` and `:latest`, then pushes to `us-central1-docker.pkg.dev/compliance-demo-2676/compliance-repo/compliance-api`.
   - Fetches credentials for GKE cluster `compliance-cluster` (`us-central1-a`), applies all manifests in [`k8s/`](../k8s/) (`namespace.yaml`, `serviceaccount.yaml`, `deployment.yaml`, `service.yaml`, `hpa.yaml`, `ingress.yaml`), updates the deployment image to `${{ github.sha }}`, and verifies rollout completion with `kubectl rollout status`.

## 2. Live Pipeline Execution Evidence
GitHub Actions Run [`47616203762`](https://github.com/EnsignIT360/buildtospec-pro/actions/runs/47616203762) completed with **Success** (`2m 6s` total: `26s` CI validation + `1m 36s` GKE build & rollout), automatically deploying pod `compliance-api-846cbfb9f5-7cxlj` to production:

![GitHub Actions Passing CI/CD Run](./github_actions_run.png)

## 3. Configuration Files
- Workflow Definition: [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml)
- Container Image Definition: [`app/Dockerfile`](../app/Dockerfile)
- Kubernetes Manifests: [`k8s/deployment.yaml`](../k8s/deployment.yaml), [`k8s/service.yaml`](../k8s/service.yaml), [`k8s/hpa.yaml`](../k8s/hpa.yaml), [`k8s/ingress.yaml`](../k8s/ingress.yaml), [`k8s/namespace.yaml`](../k8s/namespace.yaml), [`k8s/serviceaccount.yaml`](../k8s/serviceaccount.yaml)
