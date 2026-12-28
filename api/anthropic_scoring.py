"""Server-side Claude transport. The browser never receives provider credentials."""
import json
import os


def key(vault):
    configured = os.environ.get("ANTHROPIC_API_KEY", "").strip()
    if configured:
        return configured
    return vault.get_secret("AnthropicKey").value


def provide(api_key, model, instructions, identity, unique):
    import httpx
    response = httpx.post(
        "https://api.anthropic.com/v1/messages",
        headers={"x-api-key": api_key, "anthropic-version": "2023-06-01"},
        json={"model": model, "system": instructions,
              "messages": [{"role": "user", "content": identity}],
              "max_tokens": 1800, "output_config": {"effort": "low"}},
        timeout=httpx.Timeout(135, connect=10),
    )
    response.raise_for_status()
    result = response.json()
    if result.get("model") != model or result.get("stop_reason") != "end_turn":
        raise ValueError("Incomplete or unexpected scoring response")
    parts = result.get("content")
    if not isinstance(parts, list) or len(parts) != 1 or parts[0].get("type") != "text":
        raise ValueError("Expected a single scorecard")
    return json.loads(parts[0]["text"], object_pairs_hook=unique)
