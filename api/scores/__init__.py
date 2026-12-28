import logging
from pathlib import Path

import azure.functions as func
from refresh import RefreshFailed, run


def main(req: func.HttpRequest) -> func.HttpResponse:
    try:
        if req.method == "GET":
            ready = run("ready")
            revision = Path(__file__).resolve().parents[1] / 'revision.txt'
            return func.HttpResponse(
                revision.read_text().strip() if revision.exists() else "local",
                headers={"Cache-Control": "no-store", "X-Archive-Scoring": "ready" if ready else "pending"},
            )
        run("score")
        return func.HttpResponse("Function executed successfully.", status_code=200)
    except Exception as error:
        logging.exception("Scoring failed")
        kind = str(error) if isinstance(error, RefreshFailed) else type(error).__name__
        return func.HttpResponse(f"Scoring failed ({kind})", status_code=500)
