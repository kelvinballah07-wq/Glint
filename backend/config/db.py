import ssl
import pymysql
from flask import current_app, g

def get_db():
    if "db" not in g:
        c = current_app.config
        extra = {}
        if c.get("DB_SSL"):   # verifies the server certificate and hostname
            extra["ssl"] = ssl.create_default_context(cafile=c.get("DB_SSL_CA") or None)
        g.db = pymysql.connect(
            host=c["DB_HOST"], port=c["DB_PORT"], user=c["DB_USER"], password=c["DB_PASSWORD"],
            database=c["DB_NAME"], charset="utf8mb4", autocommit=True, init_command="SET time_zone='+00:00'",
            cursorclass=pymysql.cursors.DictCursor, **extra,
        )
    return g.db

def close_db(_exc=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()

def query(sql, args=(), one=False):
    """Parameterised SELECT. Always pass user input via args, never string formatting."""
    with get_db().cursor() as cur:
        cur.execute(sql, args)
        rows = cur.fetchall()
    return (rows[0] if rows else None) if one else rows

def execute(sql, args=()):
    with get_db().cursor() as cur:
        cur.execute(sql, args)
        return cur.lastrowid

def affected(sql, args=()):
    """Run a write and return how many rows it changed."""
    with get_db().cursor() as cur:
        cur.execute(sql, args)
        return cur.rowcount
