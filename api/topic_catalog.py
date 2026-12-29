"""Published Things hidden from the site, with scores and duplicate history retained."""
import json
from pathlib import Path


WITHDRAWN_TOPICS = frozenset(json.loads(Path(__file__).with_name("withdrawn_topics.json").read_text(encoding="utf-8")))
