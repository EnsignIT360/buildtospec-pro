# Deliverable 5: Load Balancing & Traffic Simulation — BuildToSpec.pro

## 1. Load-Balanced Architecture Diagram
![Architecture Diagram](./architecture_diagram.png)

- **DNS & Edge Caching (Cloudflare)**: `buildtospec.pro` and `www.buildtospec.pro` resolve via Proxied A records to `136.82.31.57`. Edge cache rules cache `/static/*` (`cf-cache-status: HIT`, 33 ms median) while bypassing `/` and `/healthz` so dynamic requests hit the origin pods.
- **Origin Load Balancing (GCP)**: `compliance-ingress` distributes traffic across `Service/compliance-api` pods (`X-Backend-Instance` alternating across `compliance-api-66c88b6dfd-svqv4` and `compliance-api-66c88b6dfd-twwqp`).
- **Two-Tier Autoscaling**: `HorizontalPodAutoscaler` (`compliance-api-hpa`: `1–5` pods @ `60%` CPU, `90s` scale-down window) + GKE `default-pool` node autoscaling (`1–3` `e2-standard-2` nodes).

## 2. Traffic Simulation Report (Locust)
- **Simulation Environment**: Dedicated GCP VM `locust-sim-vm` (`e2-small`, Ubuntu 22.04, `34.30.26.201:8089`) running Locust `2.46.0` with [`loadtest/locustfile.py`](../loadtest/locustfile.py) against `https://buildtospec.pro`.
- **Simulated Traffic Mix**: Concurrent user flows hitting `GET /`, `GET /static/hero.js`, `GET /healthz`, and `GET /login`.

| Load Stage | Throughput | Failures | Latency & Scaling Observations |
| :--- | :--- | :--- | :--- |
| **200 Users** | **63.4 RPS** | **0%** | Median **68 ms** overall; `/static/hero.js` **33 ms** via Cloudflare CDN (`HIT`). |
| **800 Users** | **257.8 RPS** | **0%** | Pod CPU hit `107%/60%`; HPA scaled `1 → 2` pods (`svqv4` + `twwqp`); P95 latency spiked briefly during pod startup, then settled near **90 ms**. |

### Verification Evidence
- **Locust Stats (200 Users)**: [`locust_stats.png`](../docs/Week_6_Team_Project_Report.docx) (embedded in Week 6 Report)
- **Cloud Monitoring Dashboard (`Lab 2 - buildtospec.pro Autoscaling & Load Test`)**: Tracks VM CPU Utilization (`locust-sim-vm` & GKE nodes), GKE Container CPU Utilization, Managed Instance Group Size, and HTTP(S) Load Balancer Request Rate.

## 3. Scaling Strategy & Findings
1. **CDN Offloading Works**: Caching `/static/*` at Cloudflare's edge kept static asset latency at ~33 ms even under 800-user load, saving origin GKE CPU for dynamic FastAPI + AI routes.
2. **Stateless Cookies Enable True Horizontal Scaling**: Switching from in-memory sessions to HMAC-signed cookies eliminated session loss during pod scale-out.
3. **Production Tuning Recommendation**: Raising `minReplicas` from `1` to `2` and lowering the HPA CPU target from `60%` to `50%` eliminates the brief P95 cold-start spike observed during rapid 4× traffic surges.
