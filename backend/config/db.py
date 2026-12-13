
import pymysql
from flask import current_app, g


def get_db():
    if "db" not in g:
        c = current_app.config

        # Configure SSL for TiDB Cloud
        ssl_options = {}

        ssl_ca = c.get("DB_SSL_CA")

        if ssl_ca:
            ssl_options = {
                "ssl_ca": ssl_ca,
                "ssl_verify_cert": True,
                "ssl_verify_identity": True,
            }

        g.db = pymysql.connect(
            host=c["DB_HOST"],
            port=c["DB_PORT"],
            user=c["DB_USER"],
            password=c["DB_PASSWORD"],
            database=c["DB_NAME"],
            charset="utf8mb4",
            autocommit=True,
            init_command="SET time_zone='+00:00'",
            cursorclass=pymysql.cursors.DictCursor,
            connect_timeout=15,
            **ssl_options
        )

    return g.db


def close_db(_exc=None):
    db = g.pop("db", None)

    if db is not None:
        db.close()


def query(sql, args=(), one=False):
    """Parameterized SELECT query."""
    with get_db().cursor() as cur:
        cur.execute(sql, args)
        rows = cur.fetchall()

    return (rows[0] if rows else None) if one else rows


def execute(sql, args=()):
    """Execute INSERT, UPDATE or DELETE."""
    with get_db().cursor() as cur:
        cur.execute(sql, args)
        return cur.lastrowid


def affected(sql, args=()):
    """Execute a write and return affected rows."""
    with get_db().cursor() as cur:
        cur.execute(sql, args)
        return cur.rowcount
