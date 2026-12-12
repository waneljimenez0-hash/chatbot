import hashlib
import hmac
import json
import os
import unittest
from unittest.mock import patch

import server


class BackendTests(unittest.TestCase):
    def test_sanitize_products_keeps_only_catalog_facts(self):
        products = server.sanitize_products(
            [
                {
                    "name": "Calentador",
                    "price": 1200,
                    "stock": 4,
                    "description": "Eléctrico",
                    "internal_token": "must not pass",
                },
                {"name": ""},
                "invalid",
            ]
        )
        self.assertEqual(
            products,
            [
                {
                    "name": "Calentador",
                    "price_DOP": 1200,
                    "stock": 4,
                    "description": "Eléctrico",
                }
            ],
        )

    def test_webhook_signature_requires_correct_meta_secret(self):
        raw_body = json.dumps({"entry": []}).encode()
        secret = "test-secret"
        signature = "sha256=" + hmac.new(
            secret.encode(), raw_body, hashlib.sha256
        ).hexdigest()
        with patch.dict(os.environ, {"WHATSAPP_APP_SECRET": secret}):
            self.assertTrue(server.verify_whatsapp_signature(raw_body, signature))
            self.assertFalse(server.verify_whatsapp_signature(raw_body, "sha256=invalid"))

    def test_shopify_is_optional_until_access_token_is_configured(self):
        with patch.dict(os.environ, {"SHOPIFY_ACCESS_TOKEN": ""}):
            self.assertEqual(server.shopify_products(), [])


if __name__ == "__main__":
    unittest.main()
