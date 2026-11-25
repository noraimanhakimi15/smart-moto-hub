"""Quick DB connection test. Run from backend/ with venv active:  python check_db.py"""
import os, ssl, sys
import pymysql
from dotenv import load_dotenv

load_dotenv()
kw = dict(
    host=os.getenv("DB_HOST", "localhost"),
    port=int(os.getenv("DB_PORT", "3306")),
    user=os.getenv("DB_USER", "root"),
    password=os.getenv("DB_PASSWORD", ""),
    database=os.getenv("DB_NAME", "smart_moto_hub"),
    connect_timeout=10,
)
if os.getenv("DB_SSL", "false").lower() == "true":   # required for TiDB Cloud
    kw["ssl"] = ssl.create_default_context(cafile=os.getenv("DB_SSL_CA") or None)

try:
    conn = pymysql.connect(**kw)
    with conn.cursor() as cur:
        cur.execute("SHOW TABLES")
        tables = [r[0] for r in cur.fetchall()]
        print(f"Connected OK. {len(tables)} tables: {', '.join(tables)}")
        cur.execute("SELECT COUNT(*) FROM products")
        print("products:", cur.fetchone()[0])
    conn.close()
except Exception as e:
    print("FAILED:", e)
    sys.exit(1)
