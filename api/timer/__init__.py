import logging

import azure.functions as func


def main(mytimer: func.TimerRequest) -> None:
    if mytimer.past_due:
        logging.warning("Daily refresh is past due")

    # Both stages live in this Function App. Calling them directly lets Azure
    # record failures, without two HTTP round trips or extra Key Vault keys.
    # Import at invocation so a provider outage cannot stop timer discovery.
    try:
        logging.info("Daily refresh starting generation")
        from topics.topics import main as generate

        generate()
    finally:
        # An earlier run may have left things waiting for scores. Still honor
        # the original failure even when the scoring queue is empty.
        logging.info("Daily refresh starting scoring")
        from scores.relevance import main as score

        score()

    logging.info("Daily refresh completed")
