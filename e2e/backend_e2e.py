"""
End-to-end test: React build (vite preview, /api proxied) + PHP API + MariaDB.
Covers signup, legacy-data migration, quick add + split, settle, subcategory, debt,
reports + Excel/PDF export, backup export/import, account settings, logout/login,
two-user isolation, forgot password, and a mobile pass.
"""
# Run:  npm run build && npm run preview  (with the PHP API on :8080), then
#       npx vite-node e2e/make_legacy.mjs > e2e/legacy.json && python3 e2e/backend_e2e.py
import re, json, os, random, string, time, datetime
from playwright.sync_api import sync_playwright, expect

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.environ.get("E2E_BASE", "http://localhost:4173/")
OUT = os.path.join(HERE, "shots")
os.makedirs(OUT, exist_ok=True)
RUN = "".join(random.choices(string.ascii_lowercase, k=5))
U1, U2 = f"asha.{RUN}", f"ravi.{RUN}"
PW1, PW2, PW1_NEW = "Ganga!River9", "Kaveri#Delta7", "Yamuna*Bank42"
LEGACY = json.load(open(os.path.join(HERE, "legacy.json")))
errors, step_log = [], []


def step(name):
    step_log.append(name)
    print("✓", name, flush=True)


def shot(page, name, full=False):
    page.wait_for_timeout(500)
    page.screenshot(path=f"{OUT}/{name}.png", full_page=full)


def watch(page, tag=""):
    page.on("console", lambda m: m.type == "error" and errors.append(f"{tag}console: {m.text}"))
    page.on("pageerror", lambda e: errors.append(f"{tag}pageerror: {e}"))


def signup(page, name, username, pw, q=("1", "3"), a=("Kendriya Vidyalaya", "Chintu")):
    page.goto(BASE)
    page.get_by_role("button", name="Create an account").click()
    page.get_by_label("Full name").fill(name)
    page.get_by_label("Username").fill(username)
    page.get_by_label(re.compile(r"^Password")).fill(pw)
    page.get_by_label("Confirm password").fill(pw)
    page.get_by_label("Question 1").select_option(q[0])
    page.get_by_label("Answer 1").fill(a[0])
    page.get_by_label("Question 2").select_option(q[1])
    page.get_by_label("Answer 2").fill(a[1])
    page.get_by_role("button", name="Create account").click()


def login(page, username, pw):
    page.goto(BASE)
    page.locator("#username").fill(username)
    page.locator("#password").fill(pw)
    page.get_by_role("button", name="Log in", exact=True).click()


def logout(page):
    page.locator("header button[aria-haspopup=menu]").last.click()
    page.get_by_role("menuitem", name="Log out").click()
    expect(page.get_by_role("heading", name="Welcome back")).to_be_visible()


with sync_playwright() as p:
    b = p.chromium.launch(**({"executable_path": os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}))

    # ---------- User 1: browser that still holds offline-version data ----------
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    ctx.add_init_script("(() => { const d = %s; if (!localStorage.getItem('kharcha:meta')) for (const k in d) localStorage.setItem(k, d[k]); })()" % json.dumps(LEGACY))
    page = ctx.new_page()
    watch(page, "u1 ")

    page.goto(BASE)
    expect(page.get_by_role("heading", name="Welcome back")).to_be_visible()
    expect(page.get_by_text("Data found on this device")).to_be_visible()
    shot(page, "01-login-with-local-data")
    step("login screen + local data notice")

    # wrong login → generic error
    login(page, "nobody." + RUN, "whatever123")
    expect(page.get_by_role("alert")).to_contain_text("Incorrect username or password")
    step("unknown user gets generic error")

    # client-side signup validation
    page.get_by_role("button", name="Create an account").click()
    page.get_by_role("button", name="Create account").click()
    expect(page.get_by_text("Enter your full name")).to_be_visible()
    shot(page, "02-signup-validation")
    page.get_by_label("Full name").fill("Asha Rao")
    page.get_by_label("Username").fill(U1)
    page.get_by_label(re.compile(r"^Password")).fill("short")
    page.get_by_label("Confirm password").fill("short")
    page.get_by_role("button", name="Create account").click()
    expect(page.get_by_text("at least 8 characters").first).to_be_visible()
    # same question can't be picked twice: option disabled in the second select
    page.get_by_label("Question 1").select_option("1")
    assert page.get_by_label("Question 2").locator("option[value='1']").is_disabled()
    step("signup validation")

    signup(page, "Asha Rao", U1, PW1)
    expect(page.get_by_text("This device has data from the offline version")).to_be_visible(timeout=15000)
    shot(page, "03-dashboard-migration-banner")
    step("signup → dashboard, migration banner shown")

    page.get_by_role("button", name="Import", exact=True).click()
    expect(page.get_by_text("Imported 2 expenses into your account")).to_be_visible(timeout=15000)
    page.goto(BASE + "#/transactions")
    expect(page.get_by_text("Old offline cab with Kiran").first).to_be_visible()
    # local copy still there
    assert page.evaluate("JSON.parse(localStorage.getItem('kharcha:expenses')).length") == 2
    step("local data imported, local copy kept")

    # quick add with split
    page.goto(BASE + "#/")
    page.wait_for_timeout(600)
    page.keyboard.press("n")
    dlg = page.get_by_role("dialog")
    dlg.get_by_label("Amount in rupees").fill("1500")
    dlg.get_by_placeholder("What was it for?").fill("Team dinner")
    dlg.locator("select").first.select_option(label="Food")
    pick = dlg.get_by_label("Add people")
    for n in ["Rahul", "Priya", "Arjun"]:
        pick.fill(n); pick.press("Enter")
    dlg.get_by_role("radio", name="Split", exact=True).click()
    dlg.locator("input[type=date]").fill("2099-01-01")
    dlg.get_by_role("button", name="Add expense").click()
    expect(dlg.get_by_text("Future dates are not allowed")).to_be_visible()
    dlg.locator("input[type=date]").fill(datetime.date.today().isoformat())
    dlg.get_by_role("button", name="Add expense").click()
    expect(page.get_by_text("saved").first).to_be_visible(timeout=10000)
    step("quick add split expense (future date blocked)")

    page.goto(BASE + "#/transactions")
    row = page.locator("tr:has-text('Team dinner')")
    expect(row).to_contain_text("Not settled")
    serial = row.locator("text=/#\\d{4}/").first.inner_text()
    row.click()
    det = page.get_by_role("dialog")
    expect(det).to_contain_text("₹375.00")
    det.get_by_role("button", name="Mark paid").first.click()
    page.wait_for_timeout(800)
    shot(page, "04-split-detail")
    page.keyboard.press("Escape")
    step(f"split detail + mark paid ({serial})")

    # subcategory + full add page
    page.goto(BASE + "#/add")
    page.get_by_role("radio", name="Travel").click()
    page.get_by_role("button", name="Add subcategory").click()
    page.get_by_label("New subcategory name").fill("Metro")
    page.get_by_role("button", name="Save subcategory").click()
    expect(page.get_by_text("Subcategory “Metro” added")).to_be_visible()
    page.get_by_label("Amount in rupees").fill("45.50")
    page.get_by_placeholder("What was it for?").fill("Metro card topup")
    page.get_by_role("button", name="Save expense").click()
    expect(page.get_by_text("saved").first).to_be_visible(timeout=10000)
    page.wait_for_url("**#/transactions**")
    step("subcategory + add page")

    # debt
    page.goto(BASE + "#/debts")
    try:
        page.get_by_role("button", name="Record debt").first.click(timeout=8000)
    except Exception:
        page.screenshot(path=OUT + "/fail-debt.png"); print(page.get_by_role("button", name="Record debt").count()); raise
    d = page.get_by_role("dialog")
    d.get_by_placeholder("Name").fill("Sneha")
    d.locator("input[inputmode=decimal]").fill("2000")
    d.get_by_role("button", name="Save").click()
    expect(page.get_by_text("Debt recorded")).to_be_visible()
    step("debt recorded")

    # reload → data persists from server
    page.reload()
    page.goto(BASE + "#/transactions")
    expect(page.get_by_text("Metro card topup").first).to_be_visible(timeout=10000)
    step("data persists after reload (server)")

    # reports + exports
    page.goto(BASE + "#/reports/monthly")
    page.wait_for_timeout(900)
    shot(page, "05-monthly-report", True)
    for kind in ["Excel (.xlsx)", "PDF report"]:
        page.get_by_role("button", name="Download month").click()
        with page.expect_download() as dl:
            page.get_by_role("menuitem", name=kind).click()
        f = dl.value
        path = f"{OUT}/{f.suggested_filename}"
        f.save_as(path)
        assert os.path.getsize(path) > 3000, kind
    step("monthly report Excel + PDF downloads")

    # backup export + merge import (no duplicates)
    page.goto(BASE + "#/settings#data")
    with page.expect_download() as dl:
        page.get_by_role("button", name="Export backup").click()
    f = dl.value; bpath = f"{OUT}/{f.suggested_filename}"; f.save_as(bpath)
    bk = json.load(open(bpath))
    assert bk["type"] == "kharcha-backup" and len(bk["data"]["expenses"]) == 4, len(bk["data"]["expenses"])
    page.locator("input[type=file]").set_input_files(bpath)
    page.get_by_role("button", name="Merge into my data").click()
    expect(page.get_by_text("Backup imported")).to_be_visible(timeout=10000)
    page.goto(BASE + "#/transactions")
    expect(page.locator("tr:has-text('Team dinner')")).to_have_count(1)
    step("backup export + merge import without duplicates")

    # settings: local data card, profile, password change
    page.goto(BASE + "#/settings")
    expect(page.get_by_text("Data saved on this device (offline version)")).to_be_visible()
    expect(page.get_by_text(f"Imported into @{U1}")).to_be_visible()
    page.get_by_label("Display name").fill("Asha R.")
    page.get_by_role("button", name="Save name").click()
    expect(page.get_by_text("Name updated")).to_be_visible()
    shot(page, "06-settings", True)
    sec = page.locator("#security")
    sec.get_by_label("Current password").first.fill("wrong-password")
    sec.get_by_label("New password", exact=True).fill(PW1_NEW)
    sec.get_by_label("Confirm new password").fill(PW1_NEW)
    sec.get_by_role("button", name="Change password").click()
    expect(sec.get_by_text("Current password is incorrect")).to_be_visible()
    sec.get_by_label("Current password").first.fill(PW1)
    sec.get_by_role("button", name="Change password").click()
    expect(page.get_by_text("Password changed")).to_be_visible()
    step("profile name + change password (wrong current rejected)")

    # remove local copy (explicit confirmation)
    page.get_by_role("button", name="Remove local copy").click()
    cd = page.get_by_role("dialog")
    cd.get_by_label("Type DELETE to confirm").fill("DELETE")
    cd.get_by_role("button", name="Remove local copy").click()
    expect(page.get_by_text("Local copy removed from this browser")).to_be_visible()
    assert page.evaluate("localStorage.getItem('kharcha:expenses')") is None
    step("local copy removed only after confirmation")

    logout(page)
    login(page, U1, PW1)
    expect(page.get_by_role("alert")).to_contain_text("Incorrect")
    login(page, U1, PW1_NEW)
    expect(page.get_by_text("Asha R.").first).to_be_visible(timeout=10000)
    step("logout, old password rejected, new password works")

    # ---------- User 2 in a separate browser: isolation ----------
    ctx2 = b.new_context(viewport={"width": 1280, "height": 860})
    p2 = ctx2.new_page()
    watch(p2, "u2 ")
    signup(p2, "Ravi Kumar", U2, PW2, q=("2", "5"), a=("Suresh", "Bengaluru"))
    expect(p2.get_by_text("Start tracking your spending")).to_be_visible(timeout=15000)
    expect(p2.get_by_text("This device has data from the offline version")).to_have_count(0)
    p2.goto(BASE + "#/transactions"); p2.wait_for_timeout(800)
    expect(p2.get_by_text("Team dinner")).to_have_count(0)
    p2.goto(BASE + "#/people"); p2.wait_for_timeout(800)
    expect(p2.get_by_text("Rahul")).to_have_count(0)
    shot(p2, "07-user2-empty")
    step("second user sees none of user 1's data")

    # user 2 duplicate username
    p3 = ctx2.new_page()
    p3.goto(BASE)
    p3.wait_for_timeout(1000)  # already logged in as U2 in this context → dashboard
    ctx2.clear_cookies()
    signup(p3, "Someone", U1.upper(), "Another#Pass1")
    expect(p3.get_by_text("This username is already taken")).to_be_visible()
    step("duplicate username (case-insensitive) rejected")
    ctx2.close()

    # ---------- Forgot password for user 1 in a fresh browser ----------
    ctx3 = b.new_context(viewport={"width": 1280, "height": 860})
    p4 = ctx3.new_page()
    watch(p4, "fp ")
    p4.goto(BASE)
    p4.get_by_role("button", name="Forgot password?").click()
    p4.get_by_label("Your username").fill(U1)
    p4.get_by_role("button", name="Continue").click()
    expect(p4.get_by_label("What was the name of your first school?")).to_be_visible()
    p4.get_by_label("What was the name of your first school?").fill("  kendriya   VIDYALAYA ")
    p4.get_by_label("What was your childhood nickname?").fill("wrong")
    p4.get_by_role("button", name="Verify answers").click()
    expect(p4.get_by_role("alert")).to_contain_text("do not match")
    p4.get_by_label("What was your childhood nickname?").fill("CHINTU")
    p4.get_by_role("button", name="Verify answers").click()
    p4.get_by_label("New password", exact=True).fill("Narmada@Flow55")
    p4.get_by_label("Confirm new password").fill("Narmada@Flow55")
    shot(p4, "08-forgot-reset")
    p4.get_by_role("button", name="Set new password").click()
    expect(p4.get_by_text("Your password has been changed")).to_be_visible()
    step("forgot password: normalized answers, wrong answer rejected, reset works")

    # the old session in browser 1 is now invalid
    page.goto(BASE + "#/transactions")
    page.reload()
    expect(page.get_by_role("heading", name="Welcome back")).to_be_visible(timeout=10000)
    step("reset logged out the other device")
    login(page, U1, "Narmada@Flow55")
    expect(page.get_by_text("Asha R.").first).to_be_visible(timeout=10000)
    step("login with reset password")

    # decoy questions for an unknown username look like real ones
    p4.get_by_role("button", name="Go to log in").click()
    p4.get_by_role("button", name="Forgot password?").click()
    p4.get_by_label("Your username").fill("ghost." + RUN)
    p4.get_by_role("button", name="Continue").click()
    expect(p4.get_by_role("button", name="Verify answers")).to_be_visible()
    step("unknown username gets indistinguishable question step")
    ctx3.close()

    # ---------- Mobile ----------
    m = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    mp = m.new_page()
    watch(mp, "mobile ")
    mp.goto(BASE)
    shot(mp, "09-mobile-login")
    login(mp, U1, "Narmada@Flow55")
    mp.wait_for_timeout(1500)
    shot(mp, "10-mobile-dashboard", True)
    mp.get_by_role("button", name="Quick add expense").click()
    expect(mp.get_by_role("dialog")).to_be_visible()
    mp.keyboard.press("Escape")
    overflow = mp.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    assert overflow <= 1, f"horizontal overflow {overflow}px"
    mp.goto(BASE + "#/settings"); mp.wait_for_timeout(900)
    shot(mp, "11-mobile-settings", True)
    step("mobile dashboard, quick add, settings, no overflow")

    b.close()

noise = [e for e in errors if "401" in e or "Failed to load resource" in e]
real = [e for e in errors if e not in noise]
print(f"\n{len(step_log)} steps passed")
print("expected 401/4xx console noise:", len(noise))
print("ERRORS:", real)
