"""Publish the prebuilt Linux Consumption package with the app's SCM profile."""
import base64
import http.client
import json
import os
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile


SCM = "fa-fakedata.scm.azurewebsites.net"
SITE = "fa-fakedata.azurewebsites.net"


def authorization(xml):
    for profile in ET.fromstring(xml).iter("publishProfile"):
        url = profile.get("publishUrl", "")
        host = urlsplit(url if "://" in url else "//" + url).hostname
        if host == SCM and profile.get("userName") and profile.get("userPWD"):
            pair = f"{profile.get('userName')}:{profile.get('userPWD')}"
            return "Basic " + base64.b64encode(pair.encode()).decode()
    raise RuntimeError("The Function App publish profile has no matching SCM service")


def request(host, path, auth=None, body=None, content_type=None):
    headers = {}
    if auth:
        if host != SCM:
            raise ValueError("SCM authorization is restricted to the deployment service")
        headers["Authorization"] = auth
    if content_type:
        headers["Content-Type"] = content_type
    # Do not follow redirects with the publish credentials or log response bodies.
    connection = http.client.HTTPSConnection(host, timeout=120 if body else 30)
    try:
        connection.request("POST" if body else "GET", path, body, headers)
        response = connection.getresponse()
        return response.status, response.getheader("Location"), response.read()
    finally:
        connection.close()


def deploy(path, revision, auth):
    with ZipFile(path) as package:
        required = {"host.json", "scores/function.json", "topics/function.json",
                    "timer/function.json", ".python_packages/lib/site-packages/openai/__init__.py"}
        if not required.issubset(package.namelist()) or package.read("revision.txt").decode().strip() != revision:
            raise RuntimeError("Incomplete or mismatched Function App artifact")

    # KuduLite on Linux Consumption packages the zip in the app's storage,
    # switches WEBSITE_RUN_FROM_PACKAGE, resets workers and syncs triggers.
    # https://github.com/Azure-App-Service/KuduLite/blob/master/Kudu.Services/Deployment/PushDeploymentController.cs
    endpoint = ("/api/zipdeploy?isAsync=true&overwriteWebsiteRunFromPackage=true"
                "&syncTriggers=true&deployer=github-" + revision[:12])
    code, location, _ = request(SCM, endpoint, auth, path.read_bytes(), "application/zip")
    if code != 202 or not location:
        raise RuntimeError(f"Azure rejected the deployment (HTTP {code})")

    poll = urlsplit(location)
    if not poll.path.startswith("/api/deployments/"):
        raise RuntimeError("Unexpected deployment status location")
    deadline = time.monotonic() + 600
    while time.monotonic() < deadline:
        time.sleep(5)
        code, _, data = request(SCM, poll.path + "?" + poll.query, auth)
        if code in (202, 404, 502, 503, 504):
            continue
        if code != 200:
            raise RuntimeError(f"Azure deployment status unavailable (HTTP {code})")
        status = int(json.loads(data)["status"])
        print(f"Azure deployment status {status}", flush=True)
        if status == 3:
            raise RuntimeError("Azure reported deployment failure")
        if status == 4:
            return
    raise RuntimeError("Timed out waiting for Azure deployment")


def check_release(revision):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        try:
            status, _, data = request(SITE, "/api/scores")
            if status == 200 and data.decode().strip() == revision:
                print("Verified deployed revision and scoring dependencies.")
                return
            print(f"Waiting for the scoring worker (HTTP {status})", flush=True)
        except (OSError, http.client.HTTPException):
            print("Waiting for worker restart.", flush=True)
        time.sleep(8)
    raise RuntimeError("Scoring worker did not confirm the deployed revision")


if __name__ == "__main__":
    commit = os.environ["GITHUB_SHA"]
    deploy(Path("function.zip"), commit, authorization(os.environ["AZURE_FUNCTIONAPP_PUBLISH_PROFILE"]))
    check_release(commit)
