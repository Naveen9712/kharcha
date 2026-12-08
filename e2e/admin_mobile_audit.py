"""Layout audit of every admin page at phone widths (reuses the checks in mobile_audit.py)."""
import json, os, re
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "mobile_audit.py")).read()
CHECK = re.search(r'CHECK = r"""(.*?)"""', src, re.S).group(1)
BASE = os.environ.get("E2E_BASE", "http://localhost:4173/")
ADMIN, ADMIN_PW = os.environ.get("ADMIN_USER", "kharcha.admin"), os.environ.get("ADMIN_PW", "Admin#Inbox-2026")
OUT = os.path.join(HERE, "mobile-admin"); os.makedirs(OUT, exist_ok=True)
ROUTES = ["", "users", "activity", "feedback", "deleted", "team", "audit", "system"]
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(**({"executable_path": os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}))
    for w in [320, 360, 390, 430, 768]:
        c = b.new_context(viewport={"width": w, "height": 800}, is_mobile=w < 700, has_touch=True, device_scale_factor=2)
        pg = c.new_page()
        pg.goto(BASE + "#/admin-panel"); pg.fill("#admin-username", ADMIN); pg.fill("#admin-password", ADMIN_PW)
        pg.get_by_role("button", name="Sign in").click(); pg.wait_for_timeout(2500)
        targets = ROUTES + ["user"]
        for r in targets:
            if r == "user":
                pg.goto(BASE + "#/admin-panel/users"); pg.wait_for_timeout(1500)
                pg.locator("a[href*='admin-panel/users/']:visible").nth(1).click()
            else:
                pg.goto(BASE + "#/admin-panel/" + r)
            pg.wait_for_timeout(1800)
            res = pg.evaluate(CHECK)
            iss = [i for i in res["issues"] if i["kind"] != "small-tap"]
            taps = sorted({(i["text"], i["w"], i["h"]) for i in res["issues"] if i["kind"] == "small-tap"})
            if w in (360, 390): pg.screenshot(path=f"{OUT}/{w}-{r or 'overview'}.png", full_page=True)
            if res["overflow"] > 0 or iss:
                bad += 1; print(f"{w}:{r or 'overview'} overflow={res['overflow']}"); [print("   ", i) for i in iss[:6]]
            if taps and w == 390: print(f"{w}:{r or 'overview'} small taps:", taps[:6])
        # drawer
        if w < 1024:
            pg.get_by_role("button", name="Open admin menu").click(); pg.wait_for_timeout(500)
            res = pg.evaluate(CHECK)
            if res["overflow"] > 0 or [i for i in res["issues"] if i["kind"] != "small-tap"]: bad += 1; print(w, "drawer", res["issues"][:4])
        c.close()
    b.close()
print("admin pages with layout issues:", bad)
