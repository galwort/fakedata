import logging

import azure.functions as func


def main(req: func.HttpRequest) -> func.HttpResponse:
    try:
        from .topics import main as topics_main

        topics_main()
        return func.HttpResponse("Function executed successfully.", status_code=200)
    except Exception as error:
        logging.exception("Generation failed")
        return func.HttpResponse(f"Generation failed ({type(error).__name__})", status_code=500)
