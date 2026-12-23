import logging
from pathlib import Path

import azure.functions as func


def main(req: func.HttpRequest) -> func.HttpResponse:
    try:
        # Keep discovery independent of Key Vault. The release check loads
        # the actual clients without starting a scoring run.
        from .relevance import main as relevance_main

        if req.method == "GET":
            revision = Path(__file__).resolve().parents[1] / 'revision.txt'
            return func.HttpResponse(
                revision.read_text().strip() if revision.exists() else "local",
                headers={"Cache-Control": "no-store"},
            )
        relevance_main()
        return func.HttpResponse("Function executed successfully.", status_code=200)
    except Exception as error:
        logging.exception("Scoring failed")
        return func.HttpResponse(f"Scoring failed ({type(error).__name__})", status_code=500)
