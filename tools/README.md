# Fake Data maintenance

`firestore_cleanup.py` is a local or authorized operator CLI, not a web endpoint.
It uses the repo's existing `FirebaseSDK` secret from Azure Key Vault. It does
not grant permissions, expose the credential, save record bodies, touch
subcollections, or run the topic generator. Use the personal Azure login
already authorized for this vault, or the existing authorized managed identity.

With the API's Python dependencies available, prepare a manifest containing
explicit document paths. Keep the scored topic and its score rows together.

```json
{"delete":["topics/example-to-remove","relevance/example-to-remove_1"],"keep":["topics/example-to-keep"]}
```

Plan first. It reads names and versions only, with no writes:

```sh
python3 tools/firestore_cleanup.py manifest.json --auth azure-cli
```

Only after reviewing the exact list for permanent deletion, use the printed
digest with `--apply PLAN_SHA256`. A changed plan blocks writes. A single atomic
commit checks each target's version, and the script rereads both target and
protected names after the operation. On ambiguity or failure, verify the state
before a fresh reviewed plan; the command does not retry the write automatically.

Run the isolated tests with `python3 -m unittest discover -s tools`.
