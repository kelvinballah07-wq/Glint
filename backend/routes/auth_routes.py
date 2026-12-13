from flask import Blueprint
from controllers import auth_controller as c
from middleware.auth import login_required

bp = Blueprint("auth", __name__, url_prefix="/api/auth")
bp.add_url_rule("/register", view_func=c.register, methods=["POST"])
bp.add_url_rule("/login", view_func=c.login, methods=["POST"])
bp.add_url_rule("/logout", view_func=login_required(c.logout), methods=["POST"])
bp.add_url_rule("/me", view_func=login_required(c.me), methods=["GET"])
bp.add_url_rule("/forgot-password", view_func=c.forgot_password, methods=["POST"])
bp.add_url_rule("/reset-password", view_func=c.reset_password, methods=["POST"])
