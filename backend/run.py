import os
from threading import Thread
from urllib.parse import urlsplit
from wsgiref.simple_server import make_server, WSGIRequestHandler
from pathlib import Path

from dotenv import dotenv_values

from app import create_app

app = create_app()

class CallbackHandler(WSGIRequestHandler):
    def log_request(self, *args, **kwargs):
        # OAuth codes and state must not appear in request logs.
        pass


def google_callback(environ, start_response):
    if environ["PATH_INFO"] != "/api/auth/google/callback":
        start_response("404 Not Found", [("Content-Type", "text/plain")])
        return [b"Not found"]
    return app(environ, start_response)


def start_callback_listener(port):
    target = urlsplit(app.config["AUTH_BACKEND_URL"])
    if (target.scheme != "http" or target.hostname not in ("localhost", "127.0.0.1")
            or not target.port or target.port == port or not os.getenv("GOOGLE_CLIENT_ID")):
        return
    try:
        server = make_server("127.0.0.1", target.port, google_callback, handler_class=CallbackHandler)
    except OSError:
        print(f"Google callback port {target.port} is already occupied. Check the existing local service.")
        return
    Thread(target=server.serve_forever, daemon=True).start()


if __name__ == "__main__":
    # Keep Vite and Flask on the same development port override.
    local = dotenv_values(Path(__file__).resolve().parents[1] / ".env.local")
    port = int(os.getenv("SMH_API_PORT") or local.get("SMH_API_PORT") or 5000)
    start_callback_listener(port)
    app.run(port=port, debug=False, use_reloader=False)
