import json
import os
import unittest
from unittest.mock import patch

from flask import Flask

from app.m4_chatbot import bp


class ChatbotRouteTests(unittest.TestCase):
    def setUp(self):
        app = Flask(__name__)
        app.register_blueprint(bp)
        app.config["TESTING"] = True
        self.client = app.test_client()

    @patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"})
    @patch("app.m4_chatbot.genai.Client")
    def test_only_returns_compatible_in_stock_products_within_budget(self, client_class):
        client_class.return_value.interactions.create.return_value.output_text = json.dumps({
            "reply": "The compatible brake pad is available.",
            "recommended_product_ids": [3, 1, 6],
        })

        response = self.client.post("/api/chatbot/ask", json={
            "motorcycle_model_id": 2,
            "budget": 50,
            "message": "Recommend brake pads",
            "history": [{"role": "user", "text": "Hi"}],
        })

        self.assertEqual(response.status_code, 200)
        self.assertEqual([product["id"] for product in response.json["products"]], [3])

    def test_rejects_unknown_motorcycle_model(self):
        response = self.client.post("/api/chatbot/ask", json={
            "motorcycle_model_id": 999,
            "message": "Which sprocket fits?",
        })

        self.assertEqual(response.status_code, 400)

    @patch.dict(os.environ, {"GEMINI_API_KEY": ""})
    def test_reports_missing_gemini_configuration(self):
        response = self.client.post("/api/chatbot/ask", json={
            "message": "What are your opening hours?",
        })

        self.assertEqual(response.status_code, 503)
