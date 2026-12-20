"""Namecheap cPanel entry point. Configure secrets in the hosting panel."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
os.environ["SMH_ENV"] = "production"

from app import create_app

application = create_app()
