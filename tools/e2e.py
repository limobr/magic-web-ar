import subprocess, sys, time
from playwright.sync_api import sync_playwright
site, cam, shots = sys.argv[1], sys.argv[2], sys.argv[3]
srv = subprocess.Popen([sys.executable] + (["/tmp/hdrserver.py", site, site + "/_headers"] if len(sys.argv) > 4 else ["-m", "http.server", "8766", "-d", site]), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
errors = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=[
            "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
            f"--use-file-for-fake-video-capture={cam}", "--use-gl=swiftshader", "--enable-unsafe-swiftshader",
            "--autoplay-policy=no-user-gesture-required"])
        ctx = b.new_context(viewport={"width": 390, "height": 844}, permissions=["camera"])
        pg = ctx.new_page()
        pg.on("request", lambda r: ("localhost" not in r.url and not r.url.startswith(("data:", "blob:"))) and errors.append("EXTERNAL " + r.url))
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        pg.goto("http://localhost:8766/index.html"); pg.screenshot(path=f"{shots}/1-landing.png", full_page=True)
        pg.goto("http://localhost:8766/watch.html?story=moss"); time.sleep(1); pg.screenshot(path=f"{shots}/2-watch.png")
        pg.goto("http://localhost:8766/ar.html?story=moss&debug=1"); pg.screenshot(path=f"{shots}/3-start.png")
        pg.click("#startBtn")
        t0 = time.time(); found = False
        while time.time() - t0 < 90:
            st = pg.evaluate("""() => { const v = document.getElementById('storyVideo');
                 return {ready: !document.getElementById('hud').hidden, playing: v ? (!v.paused && v.currentTime > 0.3) : false, t: v ? v.currentTime : -1}; }""")
            if st["playing"]:
                found = True; break
            time.sleep(1)
        print("arReady:", st["ready"], "target found & video playing:", found, "after %.1fs" % (time.time() - t0), st)
        time.sleep(5); pg.screenshot(path=f"{shots}/4-ar.png")
        b.close()
finally:
    srv.terminate()
print("errors:", [e for e in errors if "favicon" not in e][:10])
