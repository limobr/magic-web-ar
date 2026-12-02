(function () {
  const story = getStory();
  const $ = (id) => document.getElementById(id);
  document.title = story.title + " | Magic Page";
  $("title").textContent = story.title;
  $("page").textContent = "✨ " + story.page;
  $("watchLink").href = $("watchLink2").href = "watch.html?story=" + encodeURIComponent(story.id);

  let video, tracking = false;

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
    video.style.display = "none";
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
        vr-mode-ui="enabled: false" device-orientation-permission-ui="enabled: false" loading-screen="enabled: false">
        <a-camera position="0 0 0" look-controls="enabled: false"></a-camera>
        <a-entity id="target" mindar-image-target="targetIndex: 0">
          <a-video src="#storyVideo" width="1" height="${h}" position="0 0 0"></a-video>
        </a-entity>
      </a-scene>`;

    const scene = document.querySelector("a-scene");
    scene.addEventListener("arReady", () => {
      $("loading").hidden = true;
      $("hud").hidden = false;
    });
    scene.addEventListener("arError", () =>
      fail("Please allow camera access for this site in your browser settings, then try again."));

    const target = $("target");
    target.addEventListener("targetFound", () => {
      tracking = true;
      if (video.ended || video.currentTime >= (video.duration || 99) - 0.2) video.currentTime = 0;
      video.play().catch(() => {});
    });
    target.addEventListener("targetLost", () => {
      tracking = false;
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
