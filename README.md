# Glint: Instagram-inspired social platform

Stack: React + Vite + Tailwind (frontend) · Flask + Flask-SocketIO + JWT + bcrypt (backend) · MySQL via XAMPP.
Media is stored on the backend's local `uploads/` folder (see "Decisions" below).

## Upgrading an existing database (do this once)
Open each file below, **copy its contents** (not the file path), and paste them into phpMyAdmin: `glint` database -> SQL tab -> Go.
1. `database/migrations/002_search_history.sql` (skip if you already ran it)
2. `database/migrations/003_messaging_settings.sql` (adds message delivery times and the hidden-story list)

New installs get everything from `schema.sql`. Then `pip install -r backend/requirements.txt` again (adds `simple-websocket`).

## Run locally (Stage 1: auth)
1. Start **MySQL** in XAMPP. In phpMyAdmin → Import → choose `database/schema.sql` (creates the `glint` database).
2. Backend:
   ```
   cd backend
   python -m venv venv && venv\Scripts\activate      # macOS/Linux: source venv/bin/activate
   pip install -r requirements.txt
   copy .env.example .env                              # macOS/Linux: cp .env.example .env  (then set SECRET_KEY)
   python server.py                                    # http://localhost:5000
   ```
3. Frontend:
   ```
   cd frontend
   npm install
   npm run dev                                         # http://localhost:5173
   ```
Real-time (chat, typing, online status, badges) uses Socket.IO on the same backend port. Presence is kept in memory, so run **one** backend process.
If the frontend runs on a port other than 5173, add it to `CORS_ORIGINS` in `backend/.env` (it protects both the API and Socket.IO).

Password reset: with no SMTP configured, the reset link prints in the backend terminal.

## Decisions
- Flask replaces Express (`server.js` → `server.py`); `socket/` is named `sockets/` because a folder called `socket` shadows Python's standard library.
- MySQL replaces Supabase: no Supabase Auth/Storage/RLS. Auth is JWT + bcrypt; ownership checks live in the API; media goes to `backend/uploads/`.
- Render's disk is ephemeral, so for production media we will need a persistent disk or object storage (Stage 14).

## Photos or videos not showing?
Uploaded files are stored on disk in `backend/uploads/` (the database only stores their paths). If you unzip a new version of the project into a different folder, copy the old `backend/uploads/` contents into the new one, or set `UPLOAD_DIR=C:/glint-uploads` (any fixed folder) in `backend/.env` so this never happens again. On startup the backend prints the folder it serves from, and logs a warning for every missing file.

## Tests
- `backend/tests/test_api.py` (79 checks: follows, private accounts, visibility, drafts, comments, stories, search, explore, reels, blocking) and `backend/tests/test_realtime.py` (77 checks: Socket.IO auth, presence, delivery/read receipts, typing, chat images and shared posts, message deletes, notifications, settings, deactivate/delete). Each needs a freshly imported `schema.sql`: `cd backend && python tests/test_api.py`.
- Browser (Playwright; backend on :5000 with `CORS_ORIGINS` including :4173, and `npm run build && npx vite preview --port 4173`): `backend/tests/e2e_browser.py` (stages 1-6) and `backend/tests/e2e_realtime.py` (two users chatting live, notifications, settings). Reload `schema.sql` between runs.

## Stage status
- [x] 1. Structure, schema, auth
- [x] 2. App shell: sidebar, mobile nav, right panel, routing, themes
- [x] 3. Profiles, follows, private accounts + requests, blocking
- [x] 4. Posts, likes, comments, saves, drafts, crop/adjust
- [x] 5. Stories
- [x] 6. Search, Explore, Reels
- [x] 7. Messaging: real-time chat, typing, online status, sent/delivered/seen, photos, shared posts, delete
- [x] 8. Notifications: live updates, unread badge, mark read / all read, history, follow-request actions
- [x] 9. Settings: personal info, email, password, privacy (private account, requests, blocked, hide stories), notification toggles, theme, deactivate/delete
- [ ] 10. Deployment (Vercel, Render, production database and media storage)
