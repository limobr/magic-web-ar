import subprocess, sys, time
from playwright.sync_api import sync_playwright
site, cam, shots = sys.argv[1], sys.argv[2], sys.argv[3]
srv = subprocess.Popen([sys.executable, "/tmp/hdrserver.py", site, site + "/_headers"])
time.sleep(1)
errors = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=[
            "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
            f"--use-file-for-fake-video-capture={cam}", "--use-gl=swiftshader", "--enable-unsafe-swiftshader",
            "--autoplay-policy=no-user-gesture-required"])
        ctx = b.new_context(viewport={"width": 390, "height": 760}, permissions=["camera"])
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        pg.on("request", lambda r: ("localhost" not in r.url and not r.url.startswith(("data:", "blob:"))) and errors.append("EXTERNAL " + r.url))
        pg.goto("http://localhost:8766/face.html?debug=1" + (sys.argv[4] if len(sys.argv) > 4 else ""))
        pg.screenshot(path=f"{shots}/f1-start.png")
        pg.click("#startBtn")
        t0 = time.time(); seen = set()
        while time.time() - t0 < 120:
            st = pg.evaluate("() => window.__tp ? window.__tp.state : 'none'")
            if st not in seen:
                seen.add(st); print("%.1fs state=%s" % (time.time() - t0, st))
                if st == "learning": pg.screenshot(path=f"{shots}/f2-learning.png")
            if st == "talking": break
            time.sleep(0.3)
        mx = 0; best = 0
        for i in range(40):
            o = pg.evaluate("() => window.__tp.anim.open")
            if o > mx:
                mx = o; pg.screenshot(path=f"{shots}/f3-open.png")
            if i == 2: pg.screenshot(path=f"{shots}/f3-closed.png")
            time.sleep(0.2)
        print("max mouth open:", round(mx, 2))
        print(pg.evaluate("() => document.getElementById('diag') && document.getElementById('diag').textContent"))
        b.close()
finally:
    srv.terminate()
print("errors:", [e for e in errors][:10])
