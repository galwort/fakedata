import os
import sys
import unittest
from unittest.mock import Mock, patch

from api import anthropic_scoring, growth


class MessagesTest(unittest.TestCase):
    def setUp(self):
        self.http = Mock()
        self.post = self.http.post
        self.reply = self.post.return_value.json
        self.parts = [{"type": "text", "text": '{"sufficient":false,"scores":null}'}]
        self.valid = dict(model=growth.FABLE, stop_reason="end_turn", content=self.parts)
        self.reply.return_value = self.valid
        self.request = growth.ask(lambda req: req, "score this", {"name": "Example"}, {}, growth.FABLE)
        modules = patch.dict(sys.modules, {"httpx": self.http})
        modules.start()
        self.addCleanup(modules.stop)

    def test_send_only_native_messages_fields(self):
        result = growth.provide_fable("test-key", self.request)
        self.assertEqual(result, {"sufficient": False, "scores": None})
        self.assertEqual(self.post.call_args.args, ("https://api.anthropic.com/v1/messages",))
        kw = self.post.call_args.kwargs
        self.assertEqual(kw["headers"]["x-api-key"], "test-key")
        self.assertNotIn("Authorization", kw["headers"])
        self.assertEqual(kw["json"]["model"], growth.FABLE)
        self.assertTrue(kw["json"]["system"].startswith("score this\n"))
        self.assertEqual(kw["json"]["messages"], [{"role": "user", "content": self.request["input"]}])
        self.assertNotIn("text", kw["json"])
        self.post.return_value.raise_for_status.assert_called_once_with()

    def test_incomplete_wrong_model_multiple_and_duplicate_fields_rejected(self):
        for bad in ({"model": growth.SCORER}, {"stop_reason": "max_tokens"},
                    {"content": self.parts * 2}, {"content": [{"type": "tool_use"}]},
                    {"content": [{"type": "text", "text": '{"a":1,"a":2}'}]}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.reply.return_value = {**self.valid, **bad}
                growth.provide_fable("test-key", self.request)

    def test_server_credentials_never_fall_back_to_other_provider(self):
        vault = Mock()
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "server-key"}):
            self.assertEqual(anthropic_scoring.key(vault), "server-key")
        vault.get_secret.assert_not_called()
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": ""}):
            vault.get_secret.return_value.value = "vault-key"
            self.assertEqual(anthropic_scoring.key(vault), "vault-key")
        vault.get_secret.assert_called_once_with("AnthropicKey")
