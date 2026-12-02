# quick detection check: python3 detect.py site cam1.y4m cam2.y4m ...
import subprocess, sys, time
from playwright.sync_api import sync_playwright
site=sys.argv[1]
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8767", "-d", site], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
  with sync_playwright() as p:
    for cam in sys.argv[2:]:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream",f"--use-file-for-fake-video-capture={cam}","--use-gl=swiftshader","--enable-unsafe-swiftshader","--autoplay-policy=no-user-gesture-required"])
        pg = b.new_context(viewport={"width":390,"height":844}, permissions=["camera"]).new_page()
        pg.goto("http://localhost:8767/ar.html?story=moss"); pg.click("#startBtn")
        t0=time.time(); found=False
        while time.time()-t0<25:
            if pg.evaluate("()=>{const v=document.getElementById('storyVideo');return !!v && !v.paused && v.currentTime>0.3}"): found=True; break
            time.sleep(0.5)
        print(cam, "FOUND" if found else "not found", "%.1fs"%(time.time()-t0))
        b.close()
finally: srv.terminate()
