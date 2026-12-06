"""Locust traffic simulation for buildtospec.pro (Lab 6.2 / 6.3 Team Lab 2).

Run on the simulation VM:
  locust -f locustfile.py --host=https://buildtospec.pro
or directly against the GCP Load Balancer IP:
  locust -f locustfile.py --host=http://<LOAD_BALANCER_IP>
"""
from locust import HttpUser, between, task


class WebsiteUser(HttpUser):
    wait_time = between(1, 5)

    @task(4)
    def load_main_page(self):
        self.client.get("/")

    @task(2)
    def load_hero_script(self):
        self.client.get("/static/hero.js")

    @task(1)
    def check_backend_health(self):
        self.client.get("/healthz")
