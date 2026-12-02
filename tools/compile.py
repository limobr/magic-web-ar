import base64, subprocess, sys, time
from playwright.sync_api import sync_playwright
d = sys.argv[1]; out = sys.argv[2]
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8765", "-d", d], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
        pg = b.new_page()
        pg.on("console", lambda m: print("console:", m.text))
        pg.on("pageerror", lambda e: print("pageerror:", e))
        pg.goto("http://localhost:8765/compile.html")
        pg.wait_for_function("window.done === true", timeout=300000)
        open(out, "wb").write(base64.b64decode(pg.evaluate("window.result")))
        print("wrote", out)
        b.close()
finally:
    srv.terminate()
