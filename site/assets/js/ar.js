(function () {
  const story = getStory();
  const $ = (id) => document.getElementById(id);
  document.title = story.title + " | Magic Page";
  $("title").textContent = story.title;
  $("page").textContent = "✨ " + story.page;
  $("watchLink").href = $("watchLink2").href = "watch.html?story=" + encodeURIComponent(story.id);

  let video, tracking = false, everFound = false;

  // ---------- diagnostics (open ar.html?story=moss&debug=1) ----------
  const DEBUG = new URLSearchParams(location.search).has("debug");
  const diag = { stage: "waiting for Start", frames: 0, fps: 0, found: 0, errors: [] };
  window.addEventListener("error", (e) => diag.errors.push(String(e.message || e)));
  window.addEventListener("unhandledrejection", (e) => diag.errors.push("promise: " + String(e.reason && (e.reason.message || e.reason))));
  if (DEBUG) {
    const panel = document.createElement("pre");
    panel.id = "diag";
    document.body.appendChild(panel);
    let last = 0;
    setInterval(() => {
      diag.fps = diag.frames - last; last = diag.frames;
      const sys = document.querySelector("a-scene")?.systems?.["mindar-image-system"];
      const cam = sys && sys.video;
      let gl = "";
      try { const c = document.createElement("canvas").getContext("webgl"); const ext = c && c.getExtension("WEBGL_debug_renderer_info"); gl = c ? (ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "webgl ok") : "NO WEBGL"; } catch (e) { gl = "err " + e.message; }
      panel.textContent = [
        "stage:   " + diag.stage,
        "camera:  " + (cam ? cam.videoWidth + "x" + cam.videoHeight : "-"),
        "frames/s analysed: " + diag.fps + "  (total " + diag.frames + ")",
        "page found: " + (tracking ? "YES (now)" : "no") + "  times found: " + diag.found,
        "video:   " + (video ? "state " + video.readyState + (video.paused ? " paused" : " playing") + " t=" + video.currentTime.toFixed(1) + (video.error ? " ERR " + video.error.code : "") : "-"),
        "screen:  " + innerWidth + "x" + innerHeight + " dpr " + devicePixelRatio,
        "gpu:     " + gl,
        "browser: " + navigator.userAgent,
        "errors:  " + (diag.errors.slice(-4).join(" | ") || "none"),
      ].join("\n");
    }, 1000);
  }

  function show(id) {
    ["start", "loading", "error"].forEach((o) => ($(o).hidden = o !== id));
  }

  function fail(msg) {
    if (msg) $("errMsg").textContent = msg;
    show("error");
  }

  $("startBtn").addEventListener("click", () => {
    if (!window.isSecureContext) {
      return fail("This page needs a secure (https://) address to use the camera.");
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return fail("This browser can't use the camera. Try Safari on iPhone or Chrome on Android, or just watch the video.");
    }

    // Create the video inside the tap so phones allow it to play with sound later.
    video = document.createElement("video");
    video.id = "storyVideo";
    video.src = story.video;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.preload = "auto";
    video.crossOrigin = "anonymous";
    // Keep it "visible" but off-screen: iPhones won't update a display:none video as a texture.
    video.style.cssText = "position:fixed;left:-10px;top:-10px;width:2px;height:2px;opacity:0.01;pointer-events:none";
    document.body.appendChild(video);
    const unlock = video.play();
    if (unlock && unlock.then) unlock.then(() => { if (!tracking) video.pause(); video.currentTime = 0; }).catch(() => {});

    show("loading");
    buildScene();
  });

  function buildScene() {
    const h = (1 / story.aspect).toFixed(4);
    $("sceneHost").innerHTML = `
      <a-scene
        mindar-image="imageTargetSrc: ${story.target}; uiScanning: #scanning; uiLoading: no; uiError: no; filterMinCF: 0.0001; filterBeta: 0.001"
        color-space="sRGB" renderer="colorManagement: true; physicallyCorrectLights: false"
        vr-mode-ui="enabled: false" xr-mode-ui="enabled: false" device-orientation-permission-ui="enabled: false" loading-screen="enabled: false">
        <a-camera position="0 0 0" look-controls="enabled: false"></a-camera>
        <a-entity id="target" mindar-image-target="targetIndex: 0">
          <a-video src="#storyVideo" width="1" height="${h}" position="0 0 0"></a-video>
        </a-entity>
      </a-scene>`;

    const scene = document.querySelector("a-scene");
    diag.stage = "loading AR engine + page file";
    scene.addEventListener("arReady", () => {
      $("loading").hidden = true;
      $("hud").hidden = false;
      diag.stage = "scanning";
      const sys = scene.systems["mindar-image-system"];
      const c = sys && sys.controller;
      if (c && c.onUpdate) {
        const orig = c.onUpdate;
        c.onUpdate = (d) => { if (d.type === "processDone") diag.frames++; orig(d); };
      }
      // Gentle help if the page hasn't been found after a while
      setTimeout(() => { if (!everFound) $("help").hidden = false; }, 12000);
    });
    scene.addEventListener("arError", () => (diag.stage = "camera error") &&
      fail("Please allow camera access for this site in your browser settings, then try again."));

    const target = $("target");
    target.addEventListener("targetFound", () => {
      tracking = true; everFound = true; diag.found++; diag.stage = "page found";
      $("help").hidden = true;
      if (video.ended || video.currentTime >= (video.duration || 99) - 0.2) video.currentTime = 0;
      video.play().catch(() => {});
    });
    target.addEventListener("targetLost", () => {
      tracking = false; diag.stage = "page lost, scanning";
      video.pause();
    });
  }

  $("muteBtn").addEventListener("click", () => {
    if (!video) return;
    video.muted = !video.muted;
    $("muteBtn").textContent = video.muted ? "🔇 Sound off" : "🔊 Sound on";
  });
  $("replayBtn").addEventListener("click", () => {
    if (!video) return;
    video.currentTime = 0;
    if (tracking) video.play().catch(() => {});
  });

  // Stop the camera fully when leaving the page.
  window.addEventListener("pagehide", () => {
    const scene = document.querySelector("a-scene");
    const sys = scene && scene.systems && scene.systems["mindar-image-system"];
    if (sys) try { sys.stop(); } catch (e) {}
  });
})();
