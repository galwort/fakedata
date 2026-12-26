import logging

import azure.functions as func
from refresh import run


def main(mytimer: func.TimerRequest) -> None:
    if mytimer.past_due:
        logging.warning("Daily refresh is past due")

    run("daily", past_due=mytimer.past_due)
