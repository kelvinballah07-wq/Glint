from flask import Blueprint
from controllers import users_controller as u, posts_controller as p, stories_controller as s, explore_controller as e
from controllers import messages_controller as m, notifications_controller as n, account_controller as a
from middleware.auth import login_required

def _bp(name, rules):
    bp = Blueprint(name, __name__, url_prefix="/api")
    for rule, fn, methods in rules:
        bp.add_url_rule(rule, endpoint=fn.__name__, view_func=login_required(fn), methods=methods)
    return bp

users_bp = _bp("users", [
    ("/users/<ident>", u.get_user, ["GET"]),
    ("/users/<int:id>", u.update_user, ["PUT"]),
    ("/users/<int:id>/followers", u.followers, ["GET"]),
    ("/users/<int:id>/following", u.following, ["GET"]),
    ("/users/<int:id>/follow", u.follow, ["POST"]),
    ("/users/<int:id>/follow", u.unfollow, ["DELETE"]),
    ("/users/<int:id>/block", u.block, ["POST"]),
    ("/users/<int:id>/block", u.unblock, ["DELETE"]),
    ("/users/<int:id>/posts", p.user_posts, ["GET"]),
    ("/blocks", u.blocked_list, ["GET"]),
    ("/follow-requests", u.follow_requests, ["GET"]),
    ("/follow-requests/<int:id>/approve", u.approve_request, ["POST"]),
    ("/follow-requests/<int:id>/reject", u.reject_request, ["POST"]),
])

posts_bp = _bp("posts", [
    ("/posts", p.feed, ["GET"]),
    ("/posts", p.create_post, ["POST"]),
    ("/posts/saved", p.saved, ["GET"]),
    ("/posts/drafts", p.drafts, ["GET"]),
    ("/posts/<int:id>", p.read_post, ["GET"]),
    ("/posts/<int:id>", p.update_post, ["PUT"]),
    ("/posts/<int:id>", p.delete_post, ["DELETE"]),
    ("/posts/<int:id>/like", p.like, ["POST"]),
    ("/posts/<int:id>/like", p.unlike, ["DELETE"]),
    ("/posts/<int:id>/likes", p.likes, ["GET"]),
    ("/posts/<int:id>/save", p.save, ["POST"]),
    ("/posts/<int:id>/save", p.unsave, ["DELETE"]),
    ("/posts/<int:id>/report", p.report, ["POST"]),
    ("/posts/<int:id>/comments", p.list_comments, ["GET"]),
    ("/posts/<int:id>/comments", p.add_comment, ["POST"]),
    ("/comments/<int:id>", p.delete_comment, ["DELETE"]),
])

stories_bp = _bp("stories", [
    ("/stories", s.tray, ["GET"]),
    ("/stories", s.create_story, ["POST"]),
    ("/stories/<int:id>", s.delete_story, ["DELETE"]),
    ("/stories/<int:id>/view", s.view_story, ["POST"]),
    ("/stories/<int:id>/viewers", s.viewers, ["GET"]),
])

explore_bp = _bp("explore", [
    ("/search", e.search, ["GET"]),
    ("/search/history", e.history, ["GET"]),
    ("/search/history", e.save_history, ["POST"]),
    ("/search/history", e.clear_history, ["DELETE"]),
    ("/search/history/<int:id>", e.delete_history_item, ["DELETE"]),
    ("/explore", e.explore, ["GET"]),
    ("/reels", e.reels, ["GET"]),
])
messages_bp = _bp("messages", [
    ("/conversations", m.list_conversations, ["GET"]),
    ("/conversations", m.start_conversation, ["POST"]),
    ("/conversations/<int:id>", m.read_conversation, ["GET"]),
    ("/conversations/<int:id>/read", m.mark_read, ["POST"]),
    ("/messages", m.send_message, ["POST"]),
    ("/messages/<int:id>", m.get_messages, ["GET"]),
    ("/messages/<int:id>", m.delete_message, ["DELETE"]),
])

notifications_bp = _bp("notifications", [
    ("/counts", n.counts, ["GET"]),
    ("/notifications", n.list_notifications, ["GET"]),
    ("/notifications/unread-count", n.unread_count, ["GET"]),
    ("/notifications/read-all", n.mark_all_read, ["PUT"]),
    ("/notifications/<int:id>/read", n.mark_read, ["PUT"]),
])

account_bp = _bp("account", [
    ("/account/email", a.change_email, ["PUT"]),
    ("/account/password", a.change_password, ["PUT"]),
    ("/account/deactivate", a.deactivate, ["POST"]),
    ("/account/delete", a.delete_account, ["POST"]),
    ("/settings/notifications", a.get_notification_settings, ["GET"]),
    ("/settings/notifications", a.update_notification_settings, ["PUT"]),
    ("/settings/story-hidden", a.story_hidden_list, ["GET"]),
    ("/settings/story-hidden", a.story_hide_add, ["POST"]),
    ("/settings/story-hidden/<int:id>", a.story_hide_remove, ["DELETE"]),
])
ALL = [users_bp, posts_bp, stories_bp, explore_bp, messages_bp, notifications_bp, account_bp]
