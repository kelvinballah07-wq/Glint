import requests
from playwright.sync_api import sync_playwright
API, B = "http://localhost:5000/api", "http://localhost:4173"
def tok(u):
    requests.post(f"{API}/auth/register", data=dict(full_name=u.title()+" Demo", username=u, email=f"{u}@x.com", password="Passw0rdX", confirm_password="Passw0rdX"))
    r = requests.post(f"{API}/auth/login", json=dict(identifier=u, password="Passw0rdX")).json(); return {"Authorization": "Bearer "+r["token"]}, r["user"]["id"]
ha, ia = tok("alice"); hc, ic = tok("carol")
cid = requests.post(f"{API}/conversations", headers=hc, json={"user_id": ia}).json()["conversation"]["id"]
for t in ["Hey Alice! Did you see the new Glint update?", "The messaging feels really smooth now", "Let's catch up tomorrow"]:
    requests.post(f"{API}/messages", headers=hc, json={"conversation_id": cid, "content": t})
requests.post(f"{API}/messages", headers=ha, json={"conversation_id": cid, "content": "Yes! Looks great on mobile too"})
with sync_playwright() as p:
    br = p.chromium.launch(); c = br.new_context(viewport={"width": 390, "height": 800}, color_scheme="dark"); pg = c.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(B+"/login"); pg.fill("input[autocomplete=username]", "alice"); pg.fill("input[autocomplete=current-password]", "Passw0rdX"); pg.click("button:has-text('Log in')"); pg.wait_for_url(B+"/")
    pg.goto(B+"/messages"); pg.wait_for_selector("a[href^='/messages/']:has-text('carol')"); pg.screenshot(path="m_list.png")
    pg.click("a[href^='/messages/']:has-text('carol')"); pg.wait_for_selector("p:has-text('Let')"); pg.wait_for_timeout(500); pg.screenshot(path="m_chat.png")
    pg.goto(B+"/settings?tab=privacy"); pg.wait_for_selector("text=Account privacy"); pg.screenshot(path="m_settings.png")
    print("errors:", errs or "none"); br.close()
