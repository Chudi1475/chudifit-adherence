"""
modal deployment for the adherence agent.

deploy: modal deploy modal/deploy.py
run on demand: modal run modal/deploy.py::run_checkin
schedule: handled by the @modal.Cron decorator below.
"""

import modal
import subprocess
import os

app = modal.App("chudifit-adherence")

image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("nodejs", "npm", "git", "curl")
    .run_commands(
        "curl -fsSL https://deb.nodesource.com/setup_22.x | bash -",
        "apt-get install -y nodejs",
        "npm i -g tsx@^4.19.0",
    )
    .add_local_dir(".", remote_path="/app", copy=True)
    .workdir("/app")
    .run_commands("npm ci")
)

secrets = [
    modal.Secret.from_name("anthropic"),
    modal.Secret.from_name("stripe"),
    modal.Secret.from_name("calendly"),
    modal.Secret.from_name("obsidian"),
    modal.Secret.from_name("supabase"),
    modal.Secret.from_name("slack"),
    modal.Secret.from_name("e2b"),
    modal.Secret.from_name("otel"),
]


@app.function(
    image=image,
    secrets=secrets,
    schedule=modal.Cron("0 3 * * 1"),  # Mon 03:00 UTC = Sun 21:00 CT (CST/CDT-aware in code)
    timeout=900,
    memory=2048,
)
def run_checkin():
    result = subprocess.run(
        ["tsx", "src/run-checkin.ts"],
        cwd="/app",
        capture_output=True,
        text=True,
        env={**os.environ, "DIGEST_TIMEZONE": "America/Chicago"},
    )
    print(result.stdout)
    if result.returncode != 0:
        print("STDERR:", result.stderr)
        raise RuntimeError(f"checkin failed with code {result.returncode}")
    return result.stdout


@app.function(image=image, secrets=secrets, timeout=900, memory=2048)
def run_benchmark():
    result = subprocess.run(
        ["tsx", "src/benchmark.ts"],
        cwd="/app",
        capture_output=True,
        text=True,
        env=os.environ.copy(),
    )
    print(result.stdout)
    if result.returncode != 0:
        raise RuntimeError("benchmark failed")
    return result.stdout


@app.local_entrypoint()
def main():
    print("deployed. trigger a one-off run with:")
    print("  modal run modal/deploy.py::run_checkin")
