import logging

import azure.functions as func
from refresh import RefreshFailed, run


def main(req: func.HttpRequest) -> func.HttpResponse:
    try:
        run("generate")
        return func.HttpResponse("Function executed successfully.", status_code=200)
    except Exception as error:
        logging.exception("Generation failed")
        kind = str(error) if isinstance(error, RefreshFailed) else type(error).__name__
        return func.HttpResponse(f"Generation failed ({kind})", status_code=500)
