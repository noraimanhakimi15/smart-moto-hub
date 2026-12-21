import os
from threading import Thread
from socketserver import ThreadingMixIn
import time
from urllib.parse import urlsplit
from wsgiref.simple_server import make_server, WSGIRequestHandler, WSGIServer
from pathlib import Path

from dotenv import dotenv_values

from app import create_app

app = create_app()

class CallbackServer(ThreadingMixIn, WSGIServer):
    # Never share a local callback port with another development process.
    allow_reuse_address = False
    daemon_threads = True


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
    app.config["LOCAL_GOOGLE_CALLBACK_PENDING"] = True

    def listen():
        warned = False
        while True:
            try:
                server = make_server("127.0.0.1", target.port, google_callback,
                                     server_class=CallbackServer, handler_class=CallbackHandler)
                break
            except OSError as exc:
                if not warned:
                    print(f"Waiting for Google callback port {target.port}: {exc}", flush=True)
                    warned = True
                time.sleep(3)
        with server:
            print(f"Google callback ready on port {target.port}", flush=True)
            app.config["LOCAL_GOOGLE_CALLBACK_PENDING"] = False
            try:
                server.serve_forever()
            finally:
                app.config["LOCAL_GOOGLE_CALLBACK_PENDING"] = True

    Thread(target=listen, daemon=True).start()


if __name__ == "__main__":
    # Keep Vite and Flask on the same development port override.
    local = dotenv_values(Path(__file__).resolve().parents[1] / ".env.local")
    port = int(os.getenv("SMH_API_PORT") or local.get("SMH_API_PORT") or 5000)
    start_callback_listener(port)
    app.run(port=port, debug=False, use_reloader=False)
