"""Publish the prebuilt Linux Consumption package with the app's SCM profile."""
import base64
import http.client
import json
import os
import re
import time
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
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


def check_package(auth):
    # Only report compatibility with the current deployment mode. Never
    # log the settings, package address or its SAS query.
    code, _, raw = request(SCM, "/api/settings", auth)
    if code != 200:
        raise RuntimeError(f"Deployment configuration unavailable (HTTP {code})")
    config = {k.lower(): v for k, v in json.loads(raw).items()}
    url = urlsplit(config.get("website_run_from_package", ""))
    if url.scheme != "https" or not re.fullmatch(r"[a-z0-9]+\.blob\.core\.windows\.net", url.hostname or ""):
        print("Package check: no external Azure blob configured")
        return
    same_account = "AccountName=" + url.hostname.partition(".")[0] + ";" in config.get("azurewebjobsstorage", "") + ";"
    print("Package check: using the Function App storage account:", same_account)
    print("Package check: timer disabled:", str(config.get("azurewebjobs.timer.disabled", "")).lower() in ("true", "1"))
    print("Package check: configured ZIP:", url.path.lower().endswith(".zip"))
    if "sig" not in parse_qs(url.query):
        print("Package check: requires identity-based access")
        return
    connection = http.client.HTTPSConnection(url.hostname, timeout=20)
    try:
        connection.request("HEAD", url.path + "?" + url.query)
        response = connection.getresponse()
        print("Package check: Azure blob availability HTTP", response.status)
    finally:
        connection.close()


def report_failure(result, auth):
    # Deployment messages can contain signed URLs. Only include sanitized
    # build messages and never include settings or application logs.
    def report(message):
        for line in str(message or "").splitlines():
            if re.search(r"(?i)(token|bearer|password|secret|accountkey|sig=|authorization:|connectionstring)", line):
                print("Azure build: protected log line omitted")
                continue
            line = re.sub(r"https?://\S+|\S*[?=]\S+|[a-zA-Z0-9+_%-]{24,}", "[omitted]", line)
            print("Azure build:", line[:240])

    report(result.get("status_text"))
    deployment = result.get("id", "")
    if not re.fullmatch(r"[\w-]+", deployment):
        return
    path = f"/api/deployments/{deployment}/log"
    code, _, data = request(SCM, path, auth)
    if code != 200:
        print(f"Deployment log unavailable (HTTP {code})")
        return
    for item in json.loads(data):
        report(item.get("message"))
        if re.fullmatch(r"[\w-]+", str(item.get("id", ""))):
            code, _, details = request(SCM, path + "/" + item["id"], auth)
            if code == 200:
                for detail in json.loads(details)[-10:]:
                    report(detail.get("message"))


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
        result = json.loads(data)
        if result.get("deployer") != "github-" + revision[:12]:
            print("Waiting for this deployment to start", flush=True)
            continue
        status = int(result["status"])
        print(f"Azure deployment status {status}", flush=True)
        if status == 3:
            report_failure(result, auth)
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
    auth = authorization(os.environ["AZURE_FUNCTIONAPP_PUBLISH_PROFILE"])
    if sys.argv[1:] == ["--diagnose"]:
        check_package(auth)
        status, _, data = request(SCM, "/api/deployments/latest", auth)
        if status != 200:
            raise RuntimeError(f"Deployment history unavailable (HTTP {status})")
        report_failure(json.loads(data), auth)
        sys.exit(0)
    # The package already contains the pinned Python 3.9 dependencies.
    settings = {"SCM_DO_BUILD_DURING_DEPLOYMENT": "false", "ENABLE_ORYX_BUILD": "false"}
    status, _, _ = request(SCM, "/api/settings", auth, json.dumps(settings).encode(), "application/json")
    if status not in (200, 204):
        raise RuntimeError(f"Could not disable remote build (HTTP {status})")
    deploy(Path("function.zip"), commit, auth)
    check_release(commit)
