"""One private Azure blob per scheduled invocation, shared by its worker threads."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import logging
import os
from pathlib import Path
import re
import threading
from urllib.parse import urlsplit
import uuid


CONTAINER = "fakedata-refresh-activity"
SECTIONS = ("things", "people", "places", "refresh")
# Each deployed invocation has its own isolated Python process. Manual calls never
# install a recorder. The worker pool inside the daily process shares this instance.
_current = None


def utc():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def record(section, action, subject="", reason="", *, source="", error=None):
    """Accept only a short title and controlled codes, never exception messages or payloads."""
    journal = _current
    if journal is None:
        return
    event = dict(time=utc(), section=section, action=action)
    if isinstance(subject, str) and subject:
        event["subject"] = "".join(c for c in subject[:120] if c.isprintable())
    for key, code in (("reason", reason), ("source", source)):
        if code and re.fullmatch(r"[a-z0-9_]{1,64}", code):
            event[key] = code
    if error is not None:
        event["error_type"] = type(error).__name__[:64]
        status = (getattr(error, "status_code", None)
                  or getattr(getattr(error, "response", None), "status_code", None)
                  or getattr(error, "code", None))
        if type(status) is int and 400 <= status < 600:
            event["http_status"] = status
    journal.add(event)


def private_container(storage, *, create=False, expected_host=None):
    from azure.core.exceptions import ResourceExistsError
    from azure.storage.blob import ContainerClient

    container = ContainerClient.from_connection_string(
        storage, CONTAINER, retry_total=0, connection_timeout=3, read_timeout=4)
    if expected_host:
        target = urlsplit(container.url)
        if target.scheme != "https" or target.netloc != expected_host:
            raise RuntimeError("Unexpected activity storage endpoint")
    if create:
        try:
            container.create_container()
        except ResourceExistsError:
            pass
    if container.get_container_properties().public_access:
        raise RuntimeError("Daily activity storage must be private")
    return container


def _destination(run_id):
    storage = next(value for key, value in os.environ.items() if key.lower() == "azurewebjobsstorage")
    container = private_container(storage)
    return container.get_blob_client(f"runs/{run_id[:10]}/{run_id}.json")


class Journal:
    def __init__(self, past_due):
        start = utc()
        run_id = start.replace(":", "") + "-" + uuid.uuid4().hex
        self.data = dict(version=1, id=run_id, started_at=start, past_due=past_due,
                         state="running", sections={s: {} for s in SECTIONS}, events=[])
        revision = Path(__file__).with_name("revision.txt")
        if revision.is_file():
            self.data["revision"] = revision.read_text().strip()[:40]
        self.lock = threading.Lock()
        self.writer = ThreadPoolExecutor(max_workers=1)
        self.blob = None
        self.queued = False

    def save(self):
        # Serial writes prevent a slow checkpoint from replacing the final report.
        # A subsequent checkpoint includes all events even after a failed upload.
        try:
            with self.lock:
                self.data["updated_at"] = utc()
                payload = json.dumps(self.data, ensure_ascii=False).encode("utf-8")
                self.queued = False
            if self.blob is None:
                self.blob = _destination(self.data["id"])
            self.blob.upload_blob(payload, overwrite=True)
        except Exception as error:
            logging.warning("Could not save refresh activity (%s)", type(error).__name__)

    def add(self, event):
        with self.lock:
            counts = self.data["sections"][event["section"]]
            action = event["action"]
            counts[action] = counts.get(action, 0) + 1
            self.data["events"].append(event)
            # Coalesce bursts of proposals. Network I/O never holds the event lock.
            if not self.queued:
                self.queued = True
                self.writer.submit(self.save)

    def finish(self, failed):
        self.writer.shutdown(wait=True)
        counts = self.data["sections"].values()
        published = sum(c.get("published", 0) for c in counts)
        errors = any(c.get("error") or c.get("failed") for c in counts)
        if failed or (errors and not published):
            state = "failed"
        elif errors or any(c.get("warning") for c in counts):
            state = "partial"
        else:
            state = "completed" if published else "empty"
        self.data.update(state=state, finished_at=utc())
        self.save()
        logging.info("Daily activity %s %s %s", self.data["id"], state, self.data["sections"])


@contextmanager
def capture(past_due=False):
    global _current
    journal = Journal(past_due)
    _current = journal
    journal.save()
    failed = True
    try:
        yield
        failed = False
    finally:
        _current = None
        journal.finish(failed)
