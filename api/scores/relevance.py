from azure.identity import DefaultAzureCredential
from azure.keyvault.secrets import SecretClient
from datetime import datetime, timezone
from firebase_admin import credentials, firestore
from json import loads
from openai import OpenAI
import firebase_admin

if __package__ == "scores":
    import activity
    import anthropic_scoring
    import comparisons
else:
    from api import activity, anthropic_scoring, comparisons

vault_url = "https://kv-galwort.vault.azure.net/"
credential = DefaultAzureCredential()
secret_client = SecretClient(vault_url=vault_url, credential=credential)

client = OpenAI(api_key=secret_client.get_secret("OAIKey").value, timeout=60, max_retries=1)

# The generator may have initialized the default app in this worker.
try:
    firebase_admin.get_app()
except ValueError:
    firestore_sdk = secret_client.get_secret("FirebaseSDK").value
    firebase_admin.initialize_app(credentials.Certificate(loads(firestore_sdk)))
db = firestore.client()

SCORE_YEARS = {str(year): {"type": "number"} for year in range(1980, 2021)}
SCORE_FORMAT = {
    "type": "json_schema",
    "json_schema": {
        "name": "annual_relevance",
        "strict": True,
        "schema": {
            "type": "object",
            "properties": {
                "relevance": {
                    "type": "object",
                    "properties": SCORE_YEARS,
                    "required": list(SCORE_YEARS),
                    "additionalProperties": False,
                },
            },
            "required": ["relevance"],
            "additionalProperties": False,
        },
    },
}


def archive_ready():
    # Only check availability. No generations, writes or credential details.
    try:
        return bool(anthropic_scoring.key(secret_client))
    except Exception:
        return False


def gen_relevance_scores(topic, model):
    system_message = (
        "You are tasked to evaluate the relevance of a given topic "
        "in each year from 1980 to 2020. "
        "Reply in JSON format with the word 'relevance' as the overall key, "
        "and each year as a key with a value between 0.00 and 1.00."
    )

    messages = [{"role": "system", "content": system_message}]
    user_message = {"role": "user", "content": topic}
    messages.append(user_message)

    response = client.chat.completions.create(
        model=model,
        response_format=SCORE_FORMAT,
        messages=messages,
    )

    json_response = loads(response.choices[0].message.content)
    return json_response["relevance"]


def update_firestore(topic, relevance_scores, model):
    if not isinstance(relevance_scores, dict) or relevance_scores.keys() != SCORE_YEARS.keys():
        raise ValueError("Expected relevance scores for exactly 1980 through 2020")
    for year, score in relevance_scores.items():
        if type(score) not in (int, float) or not 0 <= score <= 1:
            raise ValueError(f"Expected a numeric relevance score from 0 to 1 for {year}")

    topic = topic.replace(" ", "-").lower()
    topic_ref = db.collection("topics").document(topic)
    topic_doc = topic_ref.get()

    current_time = datetime.now(timezone.utc)

    if not topic_doc.exists:
        # Admission and icon generation belong to topics, never the score worker.
        activity.record("things", "warning", topic, "missing_score_target")
        return
    topic_data = topic_doc.to_dict()
    run = topic_data.get("runs", 0)

    new_run = run + 1
    relevance_id = f"{topic}_{new_run}"
    relevance_ref = db.collection("relevance").document(relevance_id)
    relevance_data = {
        "topic": topic,
        "model": model,
        "insert_time": current_time,
        "run": new_run,
        **relevance_scores,
    }

    relevance_ref.set(relevance_data)

    updates = {"runs": new_run, "modified_time": current_time}
    if new_run == 1:
        # The detail page uses the first available score for each year.
        # Only the first run should populate the home cards and comparison.
        series = [relevance_scores[year] for year in SCORE_YEARS]
        updates["homeSeries"] = series
        peers = topic_data.get("comparisonCandidates")
        if peers:
            comparisons.attach(updates, comparisons.thing_partner, db, topic, series, peers)
            updates["comparisonCandidates"] = firestore.DELETE_FIELD
    topic_ref.update(updates)
    activity.record("things", "scored", topic, f"run_{new_run}")


def process_topics(model):
    while True:
        topics_query = db.collection("topics").where("runs", "<", 3).stream()
        topics = [doc.id for doc in topics_query]

        if not topics:
            print("No more topics with fewer than 3 runs.")
            break

        for topic in topics:
            print(f"Processing topic: {topic}")
            reason = "score_generation_failed"
            try:
                relevance_scores = gen_relevance_scores(topic, model)
                reason = "score_update_failed"
                update_firestore(topic, relevance_scores, model)
            except Exception as error:
                activity.record("things", "error", topic, reason, error=error)
                raise
            print(f"Completed processing topic: {topic}")


def main():
    process_topics("gpt-4o")
