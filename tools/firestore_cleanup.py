"""Exact-path Fake Data cleanup with a read-only plan by default."""
import argparse
import hashlib
import json
import re
from pathlib import Path

PROJECT = "galwort-fakedata"
PREFIX = f"projects/{PROJECT}/databases/(default)/documents/"
BASE = "https://firestore.googleapis.com/v1/" + PREFIX.rstrip("/")
PATH = re.compile(r"(topics|relevance)/[a-z0-9][a-z0-9_-]{0,179}")


class CleanupError(RuntimeError):
    pass


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON object key.")
        result[key] = value
    return result


def load_manifest(raw):
    obj = json.loads(raw, object_pairs_hook=unique_object)
    if not isinstance(obj, dict) or set(obj) != {"delete", "keep"}:
        raise ValueError("Expected exactly delete and keep arrays.")
    for values in obj.values():
        if not isinstance(values, list) or not 1 <= len(values) <= 200:
            raise ValueError("Each array must have 1–200 exact paths.")
        if not all(isinstance(x, str) and PATH.fullmatch(x) for x in values):
            raise ValueError("Only exact topics/ and relevance/ document paths are allowed.")
        if len(values) != len(set(values)):
            raise ValueError("Duplicate path.")
    if set(obj["delete"]) & set(obj["keep"]):
        raise ValueError("A protected document cannot also be a deletion target.")
    return obj


def get_state(session, manifest):
    paths = manifest["delete"] + manifest["keep"]
    r = session.post(BASE + ":batchGet", json={
        "documents": [PREFIX + p for p in paths], "mask": {"fieldPaths": ["__name__"]}
    }, timeout=30)
    r.raise_for_status()
    out = {}
    for row in r.json():
        found = row.get("found")
        name = found["name"] if found else row["missing"]
        if not name.startswith(PREFIX) or name[len(PREFIX):] not in paths:
            raise ValueError("Response included an unexpected document.")
        path = name[len(PREFIX):]
        if path in out:
            raise ValueError("Response included a duplicate document.")
        out[path] = found["updateTime"] if found else None
    if set(out) != set(paths):
        raise ValueError("Firestore returned an incomplete document list.")
    if any(out[path] is None for path in manifest["keep"]):
        raise ValueError("A protected document was not found.")
    return out


def plan(manifest, state):
    live = [path for path in manifest["delete"] if state[path] is not None]
    binding = {role: {p: state[p] for p in sorted(manifest[role])} for role in ("delete", "keep")}
    fingerprint = hashlib.sha256(json.dumps(binding, separators=(",", ":")).encode()).hexdigest()
    return live, fingerprint


def execute(session, manifest, expected_plan=None):
    state = get_state(session, manifest)
    live, fingerprint = plan(manifest, state)
    if expected_plan is None:
        return {"mode": "plan", "plan_sha256": fingerprint, "would_delete": live,
                "already_absent": len(manifest["delete"]) - len(live), "verified_keep": len(manifest["keep"])}
    if expected_plan != fingerprint:
        raise ValueError("The approved plan changed. No writes sent; review a fresh plan.")
    if live:
        response = None
        try:
            response = session.post(BASE + ":commit", json={
                "writes": [{"delete": PREFIX + p, "currentDocument": {"updateTime": state[p]}} for p in live],
            }, timeout=30)
            response.raise_for_status()
        except Exception:
            # A transport error is not proof the commit failed. Read once; never auto-retry.
            pass
        try:
            verified = get_state(session, manifest)
        except Exception as exc:
            raise CleanupError("Commit outcome unknown. Verify before retrying.") from exc
        if any(verified[p] is not None for p in manifest["delete"]):
            code = f" (HTTP {response.status_code})" if response is not None else ""
            raise CleanupError("Some targets remain" + code + ". No automatic retry.")
    return {"mode": "apply", "verified_absent": len(manifest["delete"]),
            "already_absent": len(manifest["delete"]) - len(live), "verified_keep": len(manifest["keep"])}


def existing_session(auth):
    from azure.identity import AzureCliCredential, ManagedIdentityCredential
    from azure.keyvault.secrets import SecretClient
    from google.auth.transport.requests import AuthorizedSession
    from google.oauth2.service_account import Credentials

    credential = AzureCliCredential() if auth == "azure-cli" else ManagedIdentityCredential()
    vault = SecretClient(vault_url="https://kv-galwort.vault.azure.net/", credential=credential)
    config = json.loads(vault.get_secret("FirebaseSDK").value)
    if config.get("project_id") != PROJECT:
        raise ValueError("The Key Vault credential is for a different Firebase project.")
    firebase = Credentials.from_service_account_info(
        config, scopes=["https://www.googleapis.com/auth/datastore"]
    )
    return AuthorizedSession(firebase, max_refresh_attempts=0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--auth", choices=("azure-cli", "managed-identity"), required=True)
    parser.add_argument("--apply", metavar="PLAN_SHA256",
                        help="Apply only the exact reviewed plan from a preceding read-only run.")
    args = parser.parse_args()
    try:
        manifest = load_manifest(args.manifest.read_text())
        if args.apply is not None and not re.fullmatch(r"[0-9a-f]{64}", args.apply):
            raise ValueError("Invalid plan digest.")
    except (ValueError, OSError) as exc:
        parser.exit(1, f"Manifest or argument validation failed ({type(exc).__name__}).\n")
    try:
        with existing_session(args.auth) as session:
            result = execute(session, manifest, args.apply)
    except CleanupError as exc:
        parser.exit(1, f"{exc}\n")
    except Exception as exc:
        # Never print provider responses, Azure credentials, or adapter debug details.
        parser.exit(1, f"Could not verify or apply cleanup ({type(exc).__name__}). No automated retry.\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
