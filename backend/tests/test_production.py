import os
import unittest
from unittest.mock import patch

from app import create_app


class DeploymentTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {
            "SMH_ENV": "production", "PUBLIC_APP_URL": "https://x-onemotorsport.store",
            "DB_USER": "demo.app", "DB_HOST": "example.invalid", "DB_PORT": "4000",
            "DB_PASSWORD": "test-only", "DB_NAME": "test", "DB_SSL": "true",
            "JWT_SECRET_KEY": "a" * 48, "FLASK_SECRET_KEY": "b" * 48,
        }, clear=True)
        env.start()
        self.addCleanup(env.stop)

    def test_unsafe_configuration_stops_startup(self):
        for name, value in [("DB_USER", "demo.root"), ("DB_SSL", "false"),
                            ("JWT_SECRET_KEY", ""), ("FLASK_SECRET_KEY", "a" * 48),
                            ("PUBLIC_APP_URL", "http://example.org"),
                            ("AUTH_BACKEND_URL", "http://localhost:5000")]:
            with self.subTest(name=name), patch.dict(os.environ, {name: value}):
                with self.assertRaises(RuntimeError):
                    create_app()

    def test_production_headers_and_host(self):
        app = create_app()
        self.assertFalse(app.debug)
        self.assertTrue(app.config["SESSION_COOKIE_SECURE"])
        client = app.test_client()
        response = client.get("/api/sales/ping", base_url=os.environ["PUBLIC_APP_URL"])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertIn("frame-ancestors 'none'", response.headers["Content-Security-Policy"])
        self.assertEqual(client.get("/api/sales/ping", base_url="https://other.invalid").status_code, 400)
