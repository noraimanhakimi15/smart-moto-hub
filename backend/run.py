import os
from pathlib import Path

from dotenv import dotenv_values

from app import create_app

app = create_app()

if __name__ == "__main__":
    # Keep Vite and Flask on the same development port override.
    local = dotenv_values(Path(__file__).resolve().parents[1] / ".env.local")
    port = int(os.getenv("SMH_API_PORT") or local.get("SMH_API_PORT") or 5000)
    app.run(port=port)
