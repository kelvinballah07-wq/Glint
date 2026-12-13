from flask import Blueprint
from controllers import discovery_controller as c
from middleware.auth import login_required

bp = Blueprint("discovery", __name__, url_prefix="/api")
bp.add_url_rule("/users/suggestions", view_func=login_required(c.suggestions), methods=["GET"])
bp.add_url_rule("/hashtags/trending", view_func=login_required(c.trending_hashtags), methods=["GET"])
