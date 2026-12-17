"""Publish the built static files without putting a signed upload URL in the shell or logs."""
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys
import time
from urllib.request import Request
from http_client import open_url
from zipfile import ZipFile, ZIP_DEFLATED


def amplify(action, *args):
    return json.loads(subprocess.check_output(
        ["aws", "amplify", action, "--app-id", sys.argv[1], "--branch-name", "main",
         "--output", "json", *args]))


dist = Path("frontend/dist")
if not (dist / "index.html").is_file():
    sys.exit("Build the frontend first.")
package = BytesIO()
with ZipFile(package, "w", ZIP_DEFLATED) as archive:
    for path in dist.rglob("*"):
        if path.is_file():
            archive.write(path, path.relative_to(dist))
deployment = amplify("create-deployment")
job = deployment["jobId"]
with open_url(Request(deployment["zipUploadUrl"], data=package.getvalue(),
                     method="PUT", headers={"Content-Type": "application/zip"}), timeout=90):
    pass
amplify("start-deployment", "--job-id", job)
for _ in range(60):
    state = amplify("get-job", "--job-id", job)["job"]["summary"]["status"]
    print(f"Amplify deployment {job} · {state}", flush=True)
    if state == "SUCCEED":
        break
    if state in ("FAILED", "CANCELLED"):
        sys.exit("Check the Amplify deployment log.")
    time.sleep(5)
else:
    sys.exit("Still waiting for Amplify. Check the main branch before retrying.")
