"""Publish a prebuilt ZIP to the Function App's configured private package."""
import base64
from collections import Counter, deque
from datetime import datetime, timedelta, timezone
import http.client
import io
import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import unquote, urlsplit
import uuid
from zipfile import ZipFile


SCM = "fa-fakedata.scm.azurewebsites.net"
FUNCTIONS = {"topics", "scores", "timer"}


def authorization(xml):
    for profile in ET.fromstring(xml).iter("publishProfile"):
        url = profile.get("publishUrl", "")
        host = urlsplit(url if "://" in url else "//" + url).hostname
        if host == SCM and profile.get("userName") and profile.get("userPWD"):
            pair = f"{profile.get('userName')}:{profile.get('userPWD')}"
            return "Basic " + base64.b64encode(pair.encode()).decode()
    raise RuntimeError("The Function App publish profile has no matching SCM service")


def package_target(settings):
    # Restrict the deployment to the exact package configured on this app.
    url = urlsplit(settings.get("website_run_from_package", ""))
    storage = settings.get("azurewebjobsstorage", "")
    if (url.scheme != "https" or not re.fullmatch(r"[a-z0-9]+\.blob\.core\.windows\.net", url.netloc)
            or not url.path.lower().endswith(".zip") or url.query or url.fragment):
        raise RuntimeError("Expected an identity-protected Azure package ZIP")
    account = url.hostname.split(".")[0]
    if "AccountName=" + account + ";" not in storage + ";":
        raise RuntimeError("The package is outside the Function App storage account")
    container, name = unquote(url.path.lstrip("/")).split("/", 1)
    if not container or not name or ".." in name.split("/"):
        raise RuntimeError("Invalid package path")
    return storage, container, name, url.hostname


def configured_blob(auth, diagnose=False):
    from azure.storage.blob import BlobClient

    connection = http.client.HTTPSConnection(SCM, timeout=30)
    try:
        connection.request("GET", "/api/settings", headers={"Authorization": auth})
        response = connection.getresponse()
        if response.status != 200:
            raise RuntimeError(f"Deployment configuration unavailable (HTTP {response.status})")
        settings = {k.lower(): v for k, v in json.load(response).items()}
    finally:
        connection.close()

    storage, container, name, host = package_target(settings)
    blob = BlobClient.from_connection_string(storage, container, name)
    target = urlsplit(blob.url)
    if target.scheme != "https" or target.netloc != host or unquote(target.path) != f"/{container}/{name}":
        raise RuntimeError("Storage endpoint does not match the running application")
    if diagnose:
        from azure.storage.blob import ContainerClient
        hosts = ContainerClient.from_connection_string(storage, "azure-webjobs-hosts")
        if urlsplit(hosts.url).netloc != host:
            raise RuntimeError("Unexpected host storage endpoint")
        inspect_timer(hosts)
    prepare_activity(storage, host, diagnose)
    return blob


def prepare_activity(storage, host, diagnose):
    # This script also runs directly from tools/ in Actions.
    if __name__ == "__main__":
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from api.activity import private_container
    from azure.core.exceptions import ResourceNotFoundError

    try:
        container = private_container(storage, create=not diagnose, expected_host=host)
    except ResourceNotFoundError:
        if not diagnose:
            raise
        print("Daily activity storage has not been initialized.")
        return
    if diagnose:
        inspect_activity(container)
        return
    # Verify an isolated marker before the first invocation. It can never be
    # mistaken for a real refresh, and is removed even if readback fails.
    marker = container.get_blob_client("checks/" + uuid.uuid4().hex)
    marker.upload_blob(b"ready", overwrite=False)
    try:
        if marker.download_blob().readall() != b"ready":
            raise RuntimeError("Activity storage readback failed")
    finally:
        marker.delete_blob()
    print("Verified private daily activity storage.")


def inspect_activity(container):
    # GitHub Actions logs are public. Never display titles, free-form messages,
    # URLs, storage names or candidate IDs. Blob names sort by start time.
    latest = deque(container.list_blobs(name_starts_with="runs/"), maxlen=7)
    print(f"Recent daily activity reports: {len(latest)}")
    for blob in reversed(latest):
        raw = container.download_blob(blob.name, offset=0, length=1024 * 1024).readall()
        report = json.loads(raw)
        started = datetime.fromisoformat(report["started_at"].replace("Z", "+00:00"))
        state = report["state"]
        if state not in ("running", "completed", "empty", "partial", "failed"):
            raise RuntimeError("Unrecognized daily activity state")
        if state == "running" and datetime.now(timezone.utc) - started > timedelta(minutes=10):
            state = "interrupted or final report missing"
        print(f"Refresh {started.isoformat()} {state}, past due = {report['past_due'] is True}")
        for section in ("things", "people", "places", "refresh"):
            counts = report["sections"][section]
            keys = ("proposed", "rejected", "skipped", "published", "scored", "warning", "error", "failed")
            totals = " ".join(f"{key}={int(counts.get(key, 0))}" for key in keys)
            reasons = Counter()
            for event in report["events"]:
                if event["section"] != section or event["action"] not in (
                        "rejected", "skipped", "error", "warning", "failed"):
                    continue
                reason = event.get("reason")
                if reason not in ("news_unavailable", "no_headlines", "wikidata_unavailable",
                                  "generation", "scoring", "discovery", "growth", "lookup_failed",
                                  "invalid_proposals", "invalid_review", "icon_failed", "publish_failed",
                                  "invalid_scorecard", "scoring_failed", "score_generation_failed",
                                  "score_update_failed", "missing_score_target", "oversized_proposals",
                                  "duplicate", "duplicate_proposal", "already_cataloged", "already_exists",
                                  "unsuitable", "uncertain", "retired", "invalid_label", "invalid_title",
                                  "unverified_identity", "unverified_location", "missing_birth_year",
                                  "insufficient_knowledge", "insufficient_features", "insufficient_facts",
                                  "identity_mismatch", "model_declined", "flat_scores", "review_failed",
                                  "daily_limit", "proposal_limit", "candidate_limit", "source_limit",
                                  "publication_race", "section_failed", "news_generation_failed"):
                    reason = "other"
                status = event.get("http_status")
                if type(status) is int and 400 <= status < 600:
                    reason += f" (HTTP {status})"
                elif event.get("error_type") in ("TimeoutError", "ReadTimeout", "APITimeoutError",
                                                 "ConnectionError", "APIConnectionError", "RateLimitError",
                                                 "ValueError", "JSONDecodeError", "PermissionError",
                                                 "ModuleNotFoundError", "ImportError", "AttributeError"):
                    reason += f" ({event['error_type']})"
                reasons[reason] += 1
            if section != "refresh" or reasons:
                print(f"  {section} {totals}", dict(reasons) if reasons else "")


def inspect_timer(hosts):
    # The timer extension advances this checkpoint after an invocation,
    # including failed invocations. It is distinct from a successful refresh.
    prefix = "timers/fa-fakedata/"
    statuses = [b.name for b in hosts.list_blobs(name_starts_with=prefix)
                if re.fullmatch(re.escape(prefix) + r"(?:[\w.]+\.)?timer/status", b.name, re.I)]
    if len(statuses) == 1:
        data = json.loads(hosts.download_blob(statuses[0], offset=0, length=4096).readall())
        for field in ("Last", "Next", "LastUpdated"):
            date = str(data.get(field, ""))
            if re.fullmatch(r"[0-9T:.+Z-]{10,40}", date):
                print(f"Timer {field}: {date}")
    else:
        print(f"Timer checkpoints found: {len(statuses)}")
    lock = hosts.get_blob_client("locks/fa-fakedata/host")
    if lock.exists():
        print("Active Functions host lease:", lock.get_blob_properties().lease.status == "locked")


def inspect_package(content, revision=None):
    with ZipFile(io.BytesIO(content)) as package:
        names = set(package.namelist())
        functions = {name.split("/")[0] for name in names if name.count("/") == 1 and name.endswith("/function.json")}
        if functions != FUNCTIONS or "host.json" not in names:
            raise RuntimeError("Unexpected Function App layout")
        if package.testzip() is not None:
            raise RuntimeError("Invalid package CRC")
        if revision:
            required = {f"{name}/__init__.py" for name in FUNCTIONS}
            required.update({"refresh.py", "activity.py", "revision.txt",
                             ".python_packages/lib/site-packages/openai/__init__.py",
                             ".python_packages/lib/site-packages/azure/storage/blob/__init__.py"})
            if not required <= names or package.read("revision.txt").decode().strip() != revision:
                raise RuntimeError("Incomplete or mismatched Function App artifact")
        abis = sorted(set(re.findall(r"cpython-(\d+)-", " ".join(names))))
        timer = json.loads(package.read("timer/function.json"))["bindings"]
        daily = any(binding.get("schedule") == "0 0 2 * * *" for binding in timer)
        print(f"Validated {len(functions)} functions, Python ABIs {abis}, daily schedule {daily}")
        if not daily:
            raise RuntimeError("The timer schedule has changed")
        return abis


def publish(blob, path, revision):
    from azure.core import MatchConditions
    from azure.storage.blob import ContentSettings

    # Check the existing app before changing it. Preserve a recoverable snapshot.
    props = blob.get_blob_properties()
    condition = dict(etag=props.etag, match_condition=MatchConditions.IfNotModified)
    previous = blob.download_blob(**condition).readall()
    old_abis = inspect_package(previous)
    if path is None:
        return

    artifact = path.read_bytes()
    new_abis = inspect_package(artifact, revision)
    if old_abis and old_abis != new_abis:
        raise RuntimeError("Cannot change Python ABIs during package deployment")
    if previous == artifact:
        print("The requested package is already present.")
        return
    snapshot = str(blob.create_snapshot(**condition)["snapshot"])
    print("Created a rollback snapshot.")
    result = blob.upload_blob(
        artifact, overwrite=True, **condition,
        metadata={**props.metadata, "revision": revision, "previous_snapshot": snapshot},
        content_settings=ContentSettings(content_type="application/zip"),
    )
    current = blob.download_blob(etag=result["etag"], match_condition=MatchConditions.IfNotModified)
    if current.readall() != artifact:
        raise RuntimeError("The published ZIP did not match the build")
    print(f"Verified package bytes for {revision} in Azure storage.")


if __name__ == "__main__":
    # Never print app settings, signed URLs, SDK exceptions or the publish profile.
    try:
        auth = authorization(os.environ["AZURE_FUNCTIONAPP_PUBLISH_PROFILE"])
        path = None if sys.argv[1:] == ["--diagnose"] else Path("function.zip")
        publish(configured_blob(auth, diagnose=path is None), path, os.environ["GITHUB_SHA"])
    except Exception as error:
        if type(error) is RuntimeError:
            sys.exit(str(error))
        code = getattr(error, "status_code", None)
        sys.exit(f"Package operation failed ({type(error).__name__}, HTTP {code})")
