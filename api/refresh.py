"""Run the deployed refresh with its own Python dependencies.

The Azure Python worker imports its own gRPC and protobuf libraries before
function discovery. Changing sys.path inside that process cannot replace
those modules safely. Keep the daily job and both manual entry points on
the same, isolated set of packaged libraries.
"""
from concurrent.futures import ThreadPoolExecutor
import logging
from pathlib import Path
import re
import subprocess
import sys
import traceback


ROOT = Path(__file__).resolve().parent
PACKAGES = ROOT / ".python_packages" / "lib" / "site-packages"


class RefreshFailed(RuntimeError):
    """A sanitized failure category for the operation."""


def failure_kind(error):
    if isinstance(error, AttributeError):
        # Distinguish client initialization failures without returning paths,
        # stack frames or the contents of the exception to a public caller.
        components = {"azure": "Azure", "openai": "Provider", "firebase_admin": "Firebase",
                      "google": "Google", "grpc": "Grpc", "pydantic": "Validation"}
        module = ""
        for frame, _ in traceback.walk_tb(error.__traceback__):
            module = frame.f_globals.get("__name__", "").partition(".")[0]
        return components.get(module, "Runtime") + "AttributeError"
    return type(error).__name__


def execute(stage, past_due=False):
    if stage == "generate":
        from topics.topics import main
        main()
    elif stage in ("score", "ready"):
        from scores.relevance import main
        if stage == "score":
            main()
        else:
            from scores.relevance import archive_ready
            return archive_ready()
    elif stage == "daily":
        if __package__:
            from . import activity
        else:
            import activity

        def publish_additions():
            from topics.topics import grow_archives
            return grow_archives()

        def step(section, name, work):
            activity.record(section, "started", reason=name)
            try:
                work()
            except Exception as error:
                activity.record(section, "failed", reason=name, error=error)
                raise
            activity.record(section, "completed", reason=name)

        # Begin before importing provider clients. Each thread records its own
        # failure even if a second exception prevents us reading its future.
        with activity.capture(past_due), ThreadPoolExecutor(max_workers=1) as pool:
            additions = pool.submit(step, "refresh", "discovery", publish_additions)
            try:
                step("things", "generation", lambda: execute("generate"))
            finally:
                # An earlier run may have left things waiting for scores.
                step("things", "scoring", lambda: execute("score"))
            additions.result()
        logging.info("Daily refresh completed")
    else:
        raise ValueError("Unknown refresh stage")


def run(stage, past_due=False):
    if not PACKAGES.is_dir():
        # Local development uses the active virtual environment.
        return execute(stage, past_due)

    result = subprocess.run(
        [sys.executable, "-I", "-S", "-B", str(Path(__file__).resolve()), stage,
         *(["--past-due"] if past_due else [])],
        capture_output=True, text=True, errors="replace", timeout=570,
    )
    if result.stderr:
        logging.info("%s", result.stderr.rstrip())
    if result.returncode:
        kind = result.stdout.strip()
        raise RefreshFailed(kind if re.fullmatch(r"[A-Za-z_]\w{0,63}", kind) else "WorkerError")
    if stage == "ready":
        return result.stdout.strip() == "ready"


if __name__ == "__main__":
    # -I -S excludes PYTHONPATH, user and system packages. Only stdlib and
    # the contents of the deployed ZIP are available to application code.
    sys.path.extend([str(ROOT), str(PACKAGES)])
    logging.basicConfig(level=logging.INFO)
    logging.getLogger("azure").setLevel(logging.WARNING)
    logging.getLogger("httpx").setLevel(logging.WARNING)
    status = sys.stdout
    sys.stdout = sys.stderr
    try:
        ready = execute(sys.argv[1], "--past-due" in sys.argv[2:])
        if sys.argv[1] == "ready" and ready:
            print("ready", file=status)
    except Exception as error:
        # Keep provider responses, request headers and credentials out of logs.
        traceback.print_tb(error.__traceback__)
        print(failure_kind(error), file=status)
        sys.exit(1)
