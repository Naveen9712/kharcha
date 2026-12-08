"""
Admin panel end-to-end (React build + PHP API). Needs an owner account listed in config.php
admin_usernames (default here: kharcha.admin / Admin#Inbox-2026, override with ADMIN_USER / ADMIN_PW).

  npm run build && npm run preview          # API on :8080 behind the /api proxy
  python3 e2e/admin_e2e.py
"""
import base64, csv, io, os, random, string, struct, zlib
import requests
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("E2E_BASE", "http://localhost:4173/")
API = BASE.rstrip("/") + "/api/v1"
ADMIN, ADMIN_PW = os.environ.get("ADMIN_USER", "kharcha.admin"), os.environ.get("ADMIN_PW", "Admin#Inbox-2026")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "shots-admin"); os.makedirs(OUT, exist_ok=True)
RUN = "".join(random.choices(string.ascii_lowercase, k=5))
TARGET, TPW = f"meera.{RUN}", "Meera#Kharcha-1"
errors = []


def step(m): print("✓", m, flush=True)


def png():
    raw = b"".join(b"\x00" + b"\x20\x90\xd0" * 4 for _ in range(4))
    ch = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", 4, 4, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw)) + ch(b"IEND", b"")


class Api:
    def __init__(self):
        self.s = requests.Session(); self.csrf = None

    def call(self, m, path, body=None):
        r = self.s.request(m, API + path, json=body, headers={"X-CSRF-Token": self.csrf or ""})
        j = r.json()
        if isinstance(j.get("data"), dict) and j["data"].get("csrfToken"): self.csrf = j["data"]["csrfToken"]
        return r.status_code, j


def admin_login(pg):
    pg.goto(BASE.rstrip("/") + "/admin-panel")  # pretty URL → redirected to #/admin-panel
    expect(pg.get_by_role("heading", name="Sign in to the admin panel")).to_be_visible()
    pg.fill("#admin-username", ADMIN); pg.fill("#admin-password", ADMIN_PW)
    pg.get_by_role("button", name="Sign in").click()
    expect(pg.get_by_role("heading", name="Overview")).to_be_visible(timeout=15000)


with sync_playwright() as p:
    b = p.chromium.launch(**({"executable_path": os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}))

    # ---- a real user with real activity (through the API)
    t = Api()
    s, j = t.call("POST", "/auth/signup", {"name": "Meera Iyer", "username": TARGET, "password": TPW, "confirmPassword": TPW, "question1": 1, "answer1": "abc school", "question2": 2, "answer2": "madurai"})
    assert s == 201, j
    cat = t.call("GET", "/bootstrap")[1]["data"]["categories"][0]["id"]
    for i in range(2):
        t.call("POST", "/expenses", {"date": t.call("GET", "/bootstrap")[1]["data"]["meta"]["today"], "amountPaise": 25000, "categoryId": cat, "description": f"Secret lunch {i}", "paymentMethod": "upi", "participants": [], "splitStatus": "not_split", "splitMethod": "equal", "includeSelf": True, "customShares": {}, "settlementStatus": "settled"})
    t.call("POST", "/feedback", {"category": "bug", "message": f"Admin e2e feedback {RUN}: chart cut off", "photos": [base64.b64encode(png()).decode()]})
    step("target user signed up, added 2 expenses and sent feedback with a photo")

    # ---- non-admin cannot get in
    ctx = b.new_context(viewport={"width": 1280, "height": 860})
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE + "#/admin-panel"); pg.fill("#admin-username", TARGET); pg.fill("#admin-password", TPW)
    pg.get_by_role("button", name="Sign in").click()
    expect(pg.get_by_role("heading", name="No admin access")).to_be_visible(timeout=10000)
    pg.get_by_role("button", name="Sign in with another account").click()
    step("regular account sees 'No admin access'")

    # ---- admin desktop
    admin_login(pg)
    expect(pg.get_by_text("Total users").first).to_be_visible()
    pg.wait_for_timeout(800); pg.screenshot(path=f"{OUT}/1-overview.png", full_page=True)
    pg.get_by_role("radio", name="90 days").click(); pg.wait_for_timeout(700)
    pg.get_by_role("button", name="Show table").first.click()
    expect(pg.locator("table").first).to_be_visible()
    step("overview loads (pretty /admin-panel URL), range switch + table view")

    pg.get_by_role("link", name="Users").first.click()
    pg.get_by_label("Search users").fill(TARGET)
    expect(pg.get_by_text("1 account match")).to_be_visible(timeout=10000)
    pg.locator(f"tr:has-text('{TARGET}')").click()
    expect(pg.get_by_role("heading", name="Meera Iyer")).to_be_visible()
    body = pg.locator("main").inner_text()
    assert "Secret lunch" not in body and "250" not in body.split("EXPENSES")[0][-50:], "detail must not leak descriptions"
    expect(pg.locator("main")).to_contain_text("Sent feedback")
    pg.wait_for_timeout(500); pg.screenshot(path=f"{OUT}/2-user-detail.png", full_page=True)
    step("search → user detail with counts and event history, no financial details")

    pg.get_by_role("button", name="Disable").click()
    pg.get_by_role("dialog").get_by_label("Reason (optional, visible to admins only)").fill("E2E check")
    pg.get_by_role("dialog").get_by_role("button", name="Disable account").click()
    expect(pg.get_by_text("Disabled: E2E check")).to_be_visible()
    assert Api().call("POST", "/auth/login", {"username": TARGET, "password": TPW})[0] == 401
    pg.get_by_role("button", name="Enable").click()
    expect(pg.get_by_role("button", name="Disable")).to_be_visible()
    step("disable (user can't log in) and re-enable")

    pg.get_by_role("button", name="Reset password").click()
    pg.get_by_role("dialog").get_by_role("button", name="Create temporary password").click()
    temp = pg.get_by_test_id("temp-password").inner_text().strip()
    assert len(temp) == 14, temp
    pg.get_by_role("button", name="Done").click()
    step(f"temporary password issued ({len(temp)} chars, shown once)")

    # ---- the user logs in with it and must choose a new password
    uctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    up = uctx.new_page(); up.on("pageerror", lambda e: errors.append("user " + str(e)))
    up.goto(BASE); up.locator("#username").fill(TARGET); up.locator("#password").fill(temp)
    up.get_by_role("button", name="Log in", exact=True).click()
    expect(up.get_by_role("heading", name="Choose a new password")).to_be_visible(timeout=10000)
    up.screenshot(path=f"{OUT}/3-force-change-mobile.png")
    up.get_by_label("Temporary password").fill(temp)
    up.get_by_label("New password", exact=True).fill("Meera#Fresh-22"); up.get_by_label("Confirm new password").fill("Meera#Fresh-22")
    up.get_by_role("button", name="Save new password").click()
    expect(up.get_by_text("Password changed — welcome back")).to_be_visible(timeout=10000)
    step("user forced to replace the temporary password, then gets into the app")

    # ---- export
    pg.get_by_role("link", name="All users").click()
    pg.get_by_label("Search users").fill(RUN); pg.wait_for_timeout(900)
    pg.get_by_role("button", name="Export").click()
    with pg.expect_download() as dl:
        pg.get_by_role("menuitem", name="CSV").click()
    path = os.path.join(OUT, "users.csv"); dl.value.save_as(path)
    rows = list(csv.DictReader(io.StringIO(open(path, encoding="utf-8-sig").read())))
    assert any(r["Username"] == TARGET and r["Expenses recorded"] == "2" for r in rows), rows[:2]
    pg.get_by_role("button", name="Export").click()
    with pg.expect_download() as dl:
        pg.get_by_role("menuitem", name="Excel (.xlsx)").click()
    xp = os.path.join(OUT, "users.xlsx"); dl.value.save_as(xp)
    assert os.path.getsize(xp) > 5000
    step("export to CSV (contents verified) and Excel")

    # ---- feedback
    pg.get_by_role("link", name="Feedback").first.click()
    pg.get_by_label("Search feedback").fill(RUN)
    card = pg.locator("div.rounded-2xl", has_text=f"Admin e2e feedback {RUN}").first
    expect(card).to_be_visible(timeout=10000)
    expect(card.locator("button[aria-label='Open photo'] img")).to_be_visible(timeout=10000)
    card.get_by_role("radio", name="Resolved").click()
    card.get_by_label("Reply (the user sees this under My feedback)").fill("Fixed, thanks Meera!")
    card.get_by_role("button", name="Save").click()
    expect(pg.get_by_text("Feedback updated")).to_be_visible()
    step("feedback inbox: photo loads privately, resolve + reply")

    # ---- lock / unlock
    pg.get_by_role("button", name="Lock").first.click()
    expect(pg.get_by_role("heading", name="Confirm it's you")).to_be_visible()
    pg.fill("#admin-confirm-password", "wrong-password"); pg.get_by_role("button", name="Unlock admin panel").click()
    expect(pg.get_by_text("Password is incorrect.")).to_be_visible()
    pg.fill("#admin-confirm-password", ADMIN_PW); pg.get_by_role("button", name="Unlock admin panel").click()
    expect(pg.get_by_role("heading", name="Feedback")).to_be_visible()
    step("lock screen: wrong password refused, right one unlocks")

    # ---- the user deletes their own account from Settings
    up.goto(BASE + "#/settings"); up.wait_for_timeout(1200)
    up.get_by_role("button", name="Delete my account").click()
    d = up.get_by_role("dialog")
    d.get_by_label("Your password").fill("Meera#Fresh-22")
    d.get_by_label("Why are you leaving? (optional)").fill(f"e2e {RUN}")
    d.get_by_label("Type DELETE to confirm").fill("DELETE")
    d.get_by_role("button", name="Delete forever").click()
    expect(up.get_by_role("heading", name="Welcome back")).to_be_visible(timeout=10000)
    step("user deletes own account (password + DELETE), lands on login")

    pg.get_by_role("link", name="Deleted accounts").first.click()
    expect(pg.get_by_text(f"“e2e {RUN}”")).to_be_visible(timeout=10000)
    assert TARGET not in pg.locator("main").inner_text()
    pg.wait_for_timeout(400); pg.screenshot(path=f"{OUT}/4-deleted.png", full_page=True)
    pg.get_by_role("link", name="Audit log").first.click()
    for label in ["disabled account", "issued temporary password", "exported user list", "updated feedback", "opened admin panel"]:
        expect(pg.locator("main li", has_text=label).first).to_be_visible()
    assert TARGET not in pg.locator("main").inner_text(), "audit must stop naming a deleted account"
    step("deleted-accounts record and audit log entries (no username after deletion)")

    pg.get_by_role("link", name="System").first.click()
    expect(pg.get_by_text("Database tables")).to_be_visible()
    pg.get_by_role("link", name="Activity").first.click()
    expect(pg.get_by_text("Event log")).to_be_visible()
    step("system + activity pages")

    # ---- mobile admin
    mctx = b.new_context(viewport={"width": 360, "height": 780}, is_mobile=True, has_touch=True, device_scale_factor=2)
    mp = mctx.new_page(); mp.on("pageerror", lambda e: errors.append("mobile " + str(e)))
    admin_login(mp)
    mp.get_by_role("button", name="Open admin menu").click()
    mp.get_by_role("dialog", name="Admin menu").get_by_role("link", name="Users").click()
    mp.get_by_role("button", name="Filters").click()
    mp.get_by_label("Status").select_option("active")
    expect(mp.get_by_role("button", name="Filters (1)")).to_be_visible()
    ov = mp.evaluate("document.documentElement.scrollWidth - innerWidth"); assert ov <= 0, ov
    mp.locator("ul a[href*='admin-panel/users/']").first.click()
    expect(mp.get_by_role("button", name="Log out everywhere").or_(mp.get_by_text("This is your own account"))).to_be_visible()
    mp.screenshot(path=f"{OUT}/5-mobile-user.png", full_page=True)
    step("mobile: drawer navigation, filters, user cards, detail")
    b.close()

print("ERRORS:", errors)
