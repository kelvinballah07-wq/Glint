import os
from datetime import datetime
from decimal import Decimal
from flask.json.provider import DefaultJSONProvider
from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from sockets.core import socketio
from services.storage import StorageError

from config.settings import Config
from config.db import close_db

limiter = Limiter(key_func=get_remote_address, default_limits=["300 per minute"], storage_uri="memory://")

class JSONProvider(DefaultJSONProvider):
    @staticmethod
    def default(o):
        if isinstance(o, datetime): return o.isoformat() + "Z"   # DB runs in UTC
        if isinstance(o, Decimal): return float(o)
        return DefaultJSONProvider.default(o)

def create_app():
    app = Flask(__name__)
    app.json = JSONProvider(app)
    app.config.from_object(Config)
    CORS(app, origins=Config.CORS_RULES, supports_credentials=False)
    limiter.init_app(app)
    socketio.init_app(app)
    app.teardown_appcontext(close_db)

    from routes.auth_routes import bp as auth_bp
    app.register_blueprint(auth_bp)
    from routes.discovery_routes import bp as discovery_bp
    app.register_blueprint(discovery_bp)
    from routes.api_routes import ALL
    for bp in ALL: app.register_blueprint(bp)
    limiter.limit("20 per minute")(app.view_functions["posts.create_post"])
    limiter.limit("40 per minute")(app.view_functions["posts.add_comment"])
    limiter.limit("20 per minute")(app.view_functions["stories.create_story"])
    limiter.limit("90 per minute")(app.view_functions["messages.send_message"])
    limiter.limit("5 per hour")(app.view_functions["account.delete_account"])
    limiter.limit("10 per hour")(app.view_functions["account.change_password"])
    # Stricter limits on credential endpoints (brute-force protection)
    limiter.limit("10 per minute")(app.view_functions["auth.login"])
    limiter.limit("5 per minute")(app.view_functions["auth.register"])
    limiter.limit("5 per minute")(app.view_functions["auth.forgot_password"])

    @app.get("/api/health")
    def health(): return jsonify(status="ok")

    @app.get("/uploads/<path:path>")
    def uploads(path):
        if not os.path.isfile(os.path.join(app.config["UPLOAD_DIR"], path)):
            app.logger.warning("Missing upload %s (looked in %s). Files from an older project folder? Copy them here or set UPLOAD_DIR.", path, app.config["UPLOAD_DIR"])
        return send_from_directory(app.config["UPLOAD_DIR"], path)

    @app.errorhandler(404)
    def nf(_): return jsonify(error="Not found."), 404
    @app.errorhandler(413)
    def too_big(_): return jsonify(error="File is too large."), 413
    @app.errorhandler(429)
    def slow(_): return jsonify(error="Too many requests. Wait a moment and try again."), 429
    @app.errorhandler(StorageError)
    def storage_down(e):
        app.logger.error("Storage error: %s", e)
        return jsonify(error="We couldn't save your upload. Please try again in a moment."), 502
    @app.errorhandler(Exception)
    def boom(e):
        app.logger.exception(e)
        return jsonify(error="Something went wrong on our side."), 500
    return app

app = create_app()

if __name__ == "__main__":
    print(f"Serving uploaded media from: {app.config['UPLOAD_DIR']}")
    # Debug mode (auto-reload + interactive debugger) is for your own computer only: set FLASK_DEBUG=1 in backend/.env.
    # Never enable it on a public server.
    socketio.run(app, host="0.0.0.0", port=int(os.getenv("PORT", 5000)), debug=os.getenv("FLASK_DEBUG") == "1", allow_unsafe_werkzeug=True)
