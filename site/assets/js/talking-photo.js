/* Talking Photo: point the camera at any photo with a face, and the picture talks.
 *
 * 1. face-api.js finds the face and 68 landmarks in the live camera (on the phone).
 * 2. When the face is steady, we take a snapshot ("learning the picture").
 * 3. The snapshot face is turned into a triangle mesh. Mouth, jaw, eyelids and brows
 *    are moved by warping that mesh in WebGL; edges are feathered (blurred) so the
 *    moving face blends into the real photo.
 * 4. Every camera frame we find the photo's face again and pin the animated face onto
 *    it, so it stays glued to the photo as the phone moves.
 * 5. The phone's built-in voice (speechSynthesis) reads the text; the mouth follows.
 * Nothing is uploaded: all processing happens in the browser.
 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const MODELS = "assets/vendor/face-models";
  const DEFAULT_SCRIPT =
    "Hello! Yes, you. I'm the picture you're pointing at. " +
    "A moment ago I was just a photo, but your phone helped me wake up and talk. " +
    "Isn't that magic? Imagine every picture in a storybook saying hello like this. " +
    "Thank you for waking me up. Bye for now!";
  const DEBUG = new URLSearchParams(location.search).has("debug");
  const TINT = new URLSearchParams(location.search).has("tint");

  const cam = $("cam"), canvas = $("gl");
  let state = "start"; // start | scanning | learning | talking
  let detector, trackerOpts, gl, prog, buffers = {};
  let model = null;      // learned face: snapshot, points, triangles, etc.
  let track = { target: null, cur: null, lastSeen: 0, fade: 0 };
  let stableSince = 0, lastBox = null;
  const anim = { baseEnv: 0, open: 0, blink: 0, smile: 0, brow: 0, env: 0, speaking: false, nextBlink: 0, blinkT: -1 };
  const stats = { det: 0, detMs: 0, errors: [] };

  $("script").value = DEFAULT_SCRIPT;
  window.addEventListener("error", (e) => stats.errors.push(String(e.message)));
  window.addEventListener("unhandledrejection", (e) => stats.errors.push(String(e.reason && (e.reason.message || e.reason))));

  // ---------------------------------------------------------------- voices
  const synth = window.speechSynthesis;
  function pickDefaultVoice(list) {
    const lang = (navigator.language || "en").slice(0, 2);
    const same = list.filter((v) => v.lang && v.lang.toLowerCase().startsWith(lang));
    const pool = same.length ? same : list.filter((v) => v.lang && v.lang.startsWith("en"));
    return pool.find((v) => /google|samantha|daniel|karen|serena|natural/i.test(v.name)) || pool.find((v) => v.default) || pool[0] || null;
  }
  function loadVoices() {
    if (!synth) return;
    const list = synth.getVoices();
    const sel = $("voice");
    if (!list.length || sel.options.length > 1) return;
    const def = pickDefaultVoice(list);
    list.forEach((v) => {
      const o = document.createElement("option");
      o.value = v.name; o.textContent = v.name + " (" + v.lang + ")";
      if (def && v.name === def.name) o.selected = true;
      sel.appendChild(o);
    });
  }
  if (synth) { loadVoices(); synth.addEventListener && synth.addEventListener("voiceschanged", loadVoices); }

  // ---------------------------------------------------------------- UI helpers
  function overlay(id) { ["start", "loading", "error"].forEach((o) => ($(o).hidden = o !== id)); }
  function fail(msg) { $("errMsg").textContent = msg; overlay("error"); }
  function chip(text, busy) {
    const c = $("chip");
    if (!text) { c.hidden = true; return; }
    c.hidden = false;
    c.innerHTML = (busy ? '<span class="dot"></span>' : "") + "<span></span>";
    c.lastChild.textContent = text;
  }

  // ---------------------------------------------------------------- start
  $("startBtn").addEventListener("click", async () => {
    if (!window.isSecureContext) return fail("This page needs a secure (https://) address to use the camera.");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fail("This browser can't use the camera. Try Chrome on Android or Safari on iPhone.");
    // Unlock speech inside the tap (needed on iPhone).
    if (synth) { try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synth.speak(u); } catch (e) {} }
    overlay("loading");
    $("loadingMsg").textContent = "Starting the camera…";
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      cam.srcObject = stream;
      await cam.play();
      await new Promise((r) => (cam.videoWidth ? r() : cam.addEventListener("loadedmetadata", r, { once: true })));
    } catch (e) {
      return fail("Please allow camera access for this site in your browser settings, then try again.");
    }
    $("loadingMsg").textContent = "Waking up the face finder…";
    try {
      await faceapi.tf.setBackend("webgl").catch(() => {});
      await faceapi.tf.ready();
      await faceapi.nets.tinyFaceDetector.loadFromUri(MODELS);
      await faceapi.nets.faceLandmark68Net.loadFromUri(MODELS);
      detector = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.35 });
      trackerOpts = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.3 });
      initGL();
    } catch (e) {
      return fail("This phone couldn't start the face finder (" + (e.message || e) + ").");
    }
    overlay(null);
    $("hud").hidden = false;
    startScanning();
    detectLoop();
    requestAnimationFrame(render);
  });

  $("newBtn").addEventListener("click", () => {
    if (synth) synth.cancel();
    anim.speaking = false;
    model = null;
    $("caption").hidden = true;
    $("againBtn").disabled = true;
    startScanning();
  });
  $("againBtn").addEventListener("click", () => { if (model) speak(); });

  function startScanning() {
    state = "scanning";
    stableSince = 0;
    track = { target: null, cur: null, lastSeen: 0, fade: 0 };
    chip("Point at a photo with a face", false);
  }

  // ---------------------------------------------------------------- detection loop
  async function detectOn(input, fast) {
    const t0 = performance.now();
    const r = await faceapi.detectSingleFace(input, fast ? trackerOpts : detector).withFaceLandmarks();
    stats.det++; stats.detMs = performance.now() - t0;
    return r;
  }

  async function detectLoop() {
    while (true) {
      if (state === "learning" || cam.readyState < 2) { await sleep(60); continue; }
      let r = null;
      try { r = await detectOn(cam, state === "talking"); } catch (e) { stats.errors.push("detect: " + e.message); await sleep(200); }
      const now = performance.now();
      if (r) {
        const pts = r.landmarks.positions.map((p) => [p.x, p.y]);
        showBox(r.detection.box);
        if (state === "scanning") {
          const big = r.detection.box.width > cam.videoWidth * 0.12;
          if (big && r.detection.score > 0.55) {
            if (!stableSince) stableSince = now;
            chip("Found a face. Hold still…", true);
            if (now - stableSince > 700) learn();
          } else {
            stableSince = 0;
            chip(big ? "Hold still…" : "Move a little closer", false);
          }
        } else if (state === "talking" && model) {
          const A = fitAffine(model.rigidSrc, RIGID.map((i) => pts[i]));
          if (A) { track.target = A; if (!track.cur) track.cur = A.slice(); track.lastSeen = now; }
          $("chip").hidden = true;
        }
      } else {
        $("faceBox").hidden = true;
        if (state === "scanning") { stableSince = 0; chip("Point at a photo with a face", false); }
        if (state === "talking" && now - track.lastSeen > 900) chip("Keep the photo in view", false);
      }
      await sleep(0);
    }
  }

  // camera pixel -> screen CSS pixel (video uses object-fit: cover)
  function camToScreen() {
    const W = innerWidth, H = innerHeight, vw = cam.videoWidth, vh = cam.videoHeight;
    const s = Math.max(W / vw, H / vh);
    return { s, ox: (W - vw * s) / 2, oy: (H - vh * s) / 2, W, H };
  }
  function showBox(b) {
    if (state === "talking") { $("faceBox").hidden = true; return; }
    const m = camToScreen(), el = $("faceBox");
    el.hidden = false;
    el.style.left = b.x * m.s + m.ox - 10 + "px";
    el.style.top = b.y * m.s + m.oy - 10 + "px";
    el.style.width = b.width * m.s + 20 + "px";
    el.style.height = b.height * m.s + 20 + "px";
    lastBox = b;
  }

  // ---------------------------------------------------------------- learning
  async function learn() {
    state = "learning";
    $("faceBox").classList.add("learning");
    chip("✨ Learning this picture…", true);
    const t0 = performance.now();
    // take a few snapshots and keep the best one
    let best = null;
    for (let k = 0; k < 3; k++) {
      const snap = document.createElement("canvas");
      snap.width = cam.videoWidth; snap.height = cam.videoHeight;
      snap.getContext("2d").drawImage(cam, 0, 0);
      try {
        const r = await detectOn(snap);
        if (r && (!best || r.detection.score > best.r.detection.score)) best = { snap, r };
      } catch (e) {}
      await sleep(120);
    }
    if (!best) { $("faceBox").classList.remove("learning"); startScanning(); return; }
    model = buildModel(best.snap, best.r.landmarks.positions.map((p) => [p.x, p.y]));
    uploadTexture(best.snap);
    // keep the "processing" moment visible for a beat, like the app is thinking
    const wait = 1600 - (performance.now() - t0);
    if (wait > 0) await sleep(wait);
    $("flash").classList.add("on");
    requestAnimationFrame(() => requestAnimationFrame(() => $("flash").classList.remove("on")));
    $("faceBox").classList.remove("learning");
    $("faceBox").hidden = true;
    const A = [1, 0, 0, 0, 1, 0]; // snapshot == current frame at this instant
    track = { target: A, cur: A.slice(), lastSeen: performance.now(), fade: 0 };
    state = "talking";
    chip(null);
    $("againBtn").disabled = false;
    setTimeout(speak, 500);
  }

  // ---------------------------------------------------------------- face model
  // Landmarks used to pin the animated face onto the photo (they don't move when talking).
  const RIGID = [0, 1, 15, 16, 17, 21, 22, 26, 27, 28, 29, 30, 31, 33, 35, 36, 39, 42, 45];
  const INNER_MOUTH = [60, 61, 62, 63, 64, 65, 66, 67];
  const UPPER_LIP = [49, 50, 51, 52, 53, 61, 62, 63];
  const LOWER_LIP = [55, 56, 57, 58, 59, 65, 66, 67];

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }
  function len(a) { return Math.hypot(a[0], a[1]); }
  function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l]; }

  function buildModel(snap, lm) {
    const u = norm(sub(lm[45], lm[36]));          // face "right" axis
    const v = [-u[1], u[0]];                      // face "down" axis
    const faceH = len(sub(lm[8], lm[27]));
    const mouthW = len(sub(lm[54], lm[48]));
    // face-aligned bounds
    const ref = lm[27];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    lm.forEach((p) => {
      const q = sub(p, ref), x = dot(q, u), y = dot(q, v);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    });
    const h = maxY - minY;
    const top = minY - 0.5 * h, bottom = maxY + 0.32 * h;
    const a = ((maxX - minX) / 2) * 1.42, b = (bottom - top) / 2;
    const cx = (minX + maxX) / 2, cy = (top + bottom) / 2;
    const center = add(ref, add(mul(u, cx), mul(v, cy)));

    // mesh points: 68 landmarks + an inner and an outer ring that never move
    const pts = lm.map((p) => p.slice());
    pts[60] = mul(add(lm[60], lm[48]), 0.5); pts[48] = pts[60].slice();
    pts[64] = mul(add(lm[64], lm[54]), 0.5); pts[54] = pts[64].slice();
    pts[48] = add(pts[48], mul(u, -0.6)); pts[54] = add(pts[54], mul(u, 0.6));
    for (const r of [0.84, 1.0]) {
      for (let i = 0; i < 20; i++) {
        const t = (i / 20) * Math.PI * 2;
        pts.push(add(center, add(mul(u, Math.cos(t) * a * r), mul(v, Math.sin(t) * b * r))));
      }
    }
    // triangulate (nudge lower inner lip down a hair so a closed mouth still triangulates cleanly)
    const tri = pts.map((p, i) => (i >= 65 && i <= 67 ? add(p, mul(v, 1.5)) : i === 60 || i === 64 ? add(p, mul(v, 0.7)) : p));
    const flat = new Float64Array(tri.length * 2);
    tri.forEach((p, i) => { flat[2 * i] = p[0] + ((i * 7) % 3) * 1e-3; flat[2 * i + 1] = p[1]; });
    const d = new Delaunator(flat);
    const model = { snap, lm, pts, u, v, faceH, mouthW, center, a, b, tris: null, n: pts.length };
    // classify triangles: those whose centre lies inside the fully-open mouth are "cavity" (skipped)
    const open = warp(model, { open: 1, blink: 0, smile: 0, brow: 0 });
    const mouthPoly = INNER_MOUTH.map((i) => open[i]);
    const mc = mul(mouthPoly.reduce((s2, p) => add(s2, p), [0, 0]), 1 / mouthPoly.length);
    const mouthCore = mouthPoly.map((p) => add(mc, mul(sub(p, mc), 0.9)));
    const keep = [];
    for (let i = 0; i < d.triangles.length; i += 3) {
      const A = d.triangles[i], B = d.triangles[i + 1], C = d.triangles[i + 2];
      const c = mul(add(add(open[A], open[B]), open[C]), 1 / 3);
      // "inside the mouth" = joins the upper lip to the lower lip AND sits inside the opened mouth
      const vs = [A, B, C];
      const spans = vs.some((k) => UPPER_LIP.includes(k)) && vs.some((k) => LOWER_LIP.includes(k));
      if (vs.every((k) => INNER_MOUTH.includes(k))) continue; // the mouth opening itself is painted separately
      void spans; void c;
      keep.push(A, B, C);
    }
    model.tris = new Uint16Array(keep);
    model.rigidSrc = RIGID.map((i) => lm[i]);
    model.colors = sampleColors(snap, lm);
    return model;
  }

  function pointInPoly(p, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  // average colours so the inside of the mouth and the teeth match the photo (colour or black & white)
  function sampleColors(snap, lm) {
    const ctx = snap.getContext("2d");
    const avg = (p, r) => {
      const x = Math.max(0, Math.round(p[0] - r)), y = Math.max(0, Math.round(p[1] - r));
      const w = Math.max(1, Math.round(r * 2)), dat = ctx.getImageData(x, y, w, w).data;
      let R = 0, G = 0, B = 0, n = 0;
      for (let i = 0; i < dat.length; i += 4) { R += dat[i]; G += dat[i + 1]; B += dat[i + 2]; n++; }
      return [R / n / 255, G / n / 255, B / n / 255];
    };
    const r = len(sub(lm[54], lm[48])) * 0.12;
    const skin = avg(lm[29], r * 1.5), lip = avg(lm[57], r * 0.8);
    const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    const L = lum(skin), Ll = lum(lip);
    const sat = Math.min(1, (Math.max(...skin) - Math.min(...skin)) * 3); // ~0 for black & white photos
    const dark = Math.max(0.04, Ll * 0.22);
    return {
      cavity: [dark * (1 + 0.9 * sat), dark * (1 - 0.35 * sat), dark * (1 - 0.35 * sat)],
      teeth: [0, 1, 2].map((i) => Math.min(1, (L * 0.92 + 0.06) * (1 - sat * 0.15) + skin[i] * sat * 0.15)),
    };
  }

  // Move mesh points for the current expression (all in snapshot coordinates)
  function warp(m, e) {
    const P = m.pts.map((p) => p.slice());
    const down = m.v, right = m.u;
    const mv = (i, dx, dy) => { P[i] = add(P[i], add(mul(right, dx), mul(down, dy))); };
    const dy = e.open * 0.12 * m.faceH;
    // jaw + lower lip drop
    const jaw = { 3: 0.1, 4: 0.25, 5: 0.45, 6: 0.65, 7: 0.8, 8: 0.85, 9: 0.8, 10: 0.65, 11: 0.45, 12: 0.25, 13: 0.1 };
    for (const k in jaw) mv(+k, 0, dy * jaw[k]);
    [56, 57, 58, 65, 66, 67].forEach((i) => mv(i, 0, dy));
    [55, 59].forEach((i) => mv(i, 0, dy * 0.8));
    // inner and outer mouth corners move together (they're almost the same point; moving them apart folds the mesh)
    [48, 54, 60, 64].forEach((i) => mv(i, 0, dy * 0.38));
    [50, 51, 52, 61, 62, 63].forEach((i) => mv(i, 0, -dy * 0.08));
    // corners pull in a little when the mouth opens, out + up when smiling
    const inPull = e.open * 0.05 * m.mouthW, sx = e.smile * 0.07 * m.mouthW, sy = -e.smile * 0.03 * m.faceH;
    mv(48, inPull - sx, sy); mv(60, inPull - sx, sy);
    mv(54, -inPull + sx, sy); mv(64, -inPull + sx, sy);
    // blink: upper lids slide down to lower lids
    const lids = [[37, 41], [38, 40], [43, 47], [44, 46]];
    lids.forEach(([up, lo]) => { P[up] = add(P[up], mul(sub(m.pts[lo], m.pts[up]), e.blink * 0.92)); });
    // brows
    for (let i = 17; i <= 26; i++) mv(i, 0, -e.brow * 0.035 * m.faceH - e.blink * 0.006 * m.faceH);
    return P;
  }

  // least-squares affine transform: src points -> dst points, as [a,b,c,d,e,f] (x' = ax+by+c, y' = dx+ey+f)
  function fitAffine(src, dst) {
    let sxx = 0, sxy = 0, syy = 0, sx = 0, sy = 0, n = src.length;
    let bx = [0, 0, 0], by = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const [x, y] = src[i], [X, Y] = dst[i];
      sxx += x * x; sxy += x * y; syy += y * y; sx += x; sy += y;
      bx[0] += x * X; bx[1] += y * X; bx[2] += X;
      by[0] += x * Y; by[1] += y * Y; by[2] += Y;
    }
    const M = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, n]];
    const solve = (b) => {
      const m = M.map((r, i) => [...r, b[i]]);
      for (let c = 0; c < 3; c++) {
        let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
        [m[c], m[p]] = [m[p], m[c]];
        if (Math.abs(m[c][c]) < 1e-9) return null;
        for (let r = 0; r < 3; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k]; }
      }
      return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]];
    };
    const X = solve(bx), Y = solve(by);
    return X && Y ? [X[0], X[1], X[2], Y[0], Y[1], Y[2]] : null;
  }

  // ---------------------------------------------------------------- WebGL
  const VS = `
    attribute vec2 aPos; attribute vec2 aSrc;
    uniform mat3 uM; uniform vec2 uScreen;
    varying vec2 vSrc;
    void main() {
      vec3 p = uM * vec3(aPos, 1.0);
      gl_Position = vec4(p.x / uScreen.x * 2.0 - 1.0, 1.0 - p.y / uScreen.y * 2.0, 0.0, 1.0);
      vSrc = aSrc;
    }`;
  const FS = `
    precision mediump float;
    varying vec2 vSrc;
    uniform sampler2D uImg; uniform vec2 uTex;
    uniform int uMode; uniform vec3 uColor; uniform float uAlpha; uniform float uTint;
    uniform vec2 uC; uniform vec2 uU; uniform vec2 uV; uniform vec2 uR;
    float feather(vec2 s) {
      vec2 q = s - uC;
      float x = dot(q, uU) / uR.x, y = dot(q, uV) / uR.y;
      return 1.0 - smoothstep(0.66, 0.97, sqrt(x * x + y * y));
    }
    void main() {
      vec4 c = uMode == 0 ? texture2D(uImg, vSrc / uTex) : vec4(uTint > 0.0 ? vec3(0.0, 1.0, 0.0) : uColor, 1.0);
      gl_FragColor = vec4(mix(c.rgb, vec3(1.0, 0.0, 0.0), uTint), feather(vSrc) * uAlpha);
    }`;

  function initGL() {
    gl = canvas.getContext("webgl", { premultipliedAlpha: false, alpha: true, antialias: true });
    if (!gl) throw new Error("WebGL not available");
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    prog.loc = {};
    ["uTint", "uM", "uScreen", "uImg", "uTex", "uMode", "uColor", "uAlpha", "uC", "uU", "uV", "uR"].forEach((n) => (prog.loc[n] = gl.getUniformLocation(prog, n)));
    prog.aPos = gl.getAttribLocation(prog, "aPos");
    prog.aSrc = gl.getAttribLocation(prog, "aSrc");
    buffers.pos = gl.createBuffer(); buffers.src = gl.createBuffer(); buffers.idx = gl.createBuffer();
    buffers.cPos = gl.createBuffer(); buffers.cSrc = gl.createBuffer();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    resize();
    addEventListener("resize", resize);
  }
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
  }
  function uploadTexture(snap) {
    if (buffers.tex) gl.deleteTexture(buffers.tex);
    buffers.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, buffers.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snap);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const src = new Float32Array(model.pts.flat());
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.src); gl.bufferData(gl.ARRAY_BUFFER, src, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.pos); gl.bufferData(gl.ARRAY_BUFFER, src, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.tris, gl.STATIC_DRAW);
  }

  function drawArrays(posArr, srcArr, mode, color, alpha, primitive) {
    gl.uniform1i(prog.loc.uMode, mode);
    gl.uniform3fv(prog.loc.uColor, color || [0, 0, 0]);
    gl.uniform1f(prog.loc.uAlpha, alpha);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.cPos); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(posArr), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(prog.aPos); gl.vertexAttribPointer(prog.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.cSrc); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(srcArr), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(prog.aSrc); gl.vertexAttribPointer(prog.aSrc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(primitive, 0, posArr.length / 2);
  }

  // ---------------------------------------------------------------- render loop
  let lastT = performance.now();
  function render(now) {
    requestAnimationFrame(render);
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    updateAnim(now / 1000, dt);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (state !== "talking" || !model || !track.cur) return;

    // glide the current transform toward the latest detection (smooths jitter)
    const visible = now - track.lastSeen < 700;
    if (track.target) {
      const k = 1 - Math.exp(-dt * 14);
      for (let i = 0; i < 6; i++) track.cur[i] += (track.target[i] - track.cur[i]) * k;
    }
    track.fade += ((visible ? 1 : 0) - track.fade) * (1 - Math.exp(-dt * 8));
    if (track.fade < 0.01) return;

    const m = camToScreen(), A = track.cur;
    // snapshot coords -> camera coords (A) -> screen CSS px (m); WebGL mat3 is column-major
    const M = [
      A[0] * m.s, A[3] * m.s, 0,
      A[1] * m.s, A[4] * m.s, 0,
      A[2] * m.s + m.ox, A[5] * m.s + m.oy, 1,
    ];
    gl.useProgram(prog);
    gl.uniformMatrix3fv(prog.loc.uM, false, M);
    gl.uniform2f(prog.loc.uScreen, m.W, m.H);
    gl.uniform2f(prog.loc.uTex, model.snap.width, model.snap.height);
    gl.uniform2fv(prog.loc.uC, model.center); gl.uniform2fv(prog.loc.uU, model.u); gl.uniform2fv(prog.loc.uV, model.v);
    gl.uniform2f(prog.loc.uR, model.a, model.b);
    gl.uniform1f(prog.loc.uTint, TINT ? 0.35 : 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, buffers.tex); gl.uniform1i(prog.loc.uImg, 0);

    const P = warp(model, anim);
    const alpha = track.fade;

    // 1) the warped face itself, textured from the snapshot
    gl.uniform1i(prog.loc.uMode, 0);
    gl.uniform1f(prog.loc.uAlpha, alpha);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.pos);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(P.flat()));
    gl.enableVertexAttribArray(prog.aPos); gl.vertexAttribPointer(prog.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.src);
    gl.enableVertexAttribArray(prog.aSrc); gl.vertexAttribPointer(prog.aSrc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.idx);
    gl.drawElements(gl.TRIANGLES, model.tris.length, gl.UNSIGNED_SHORT, 0);
    // 2) inside of the mouth (painted on top, so it always shows exactly the opening) + upper teeth (only visible when open)
    if (anim.open > 0.02) {
      const mouth = INNER_MOUTH.map((i) => P[i]);
      const c = mul(mouth.reduce((s, p) => add(s, p), [0, 0]), 1 / mouth.length);
      const fan = [c[0], c[1]];
      mouth.concat([mouth[0]]).forEach((p) => fan.push(p[0], p[1]));
      drawArrays(fan, fan, 1, model.colors.cavity, alpha, gl.TRIANGLE_FAN);
      const gap = len(sub(P[66], P[62]));
      const th = Math.min(gap * 0.32, 0.022 * model.faceH);
      const upper = [60, 61, 62, 63, 64].map((i) => P[i]);
      const strip = [];
      upper.forEach((p, i) => {
        const shrink = i === 0 || i === 4 ? 0.2 : 1;
        const q = add(p, mul(model.v, th * shrink));
        strip.push(p[0], p[1], q[0], q[1]);
      });
      drawArrays(strip, strip, 1, model.colors.teeth, alpha, gl.TRIANGLE_STRIP);
    }

  }

  // ---------------------------------------------------------------- animation driver
  function updateAnim(t, dt) {
    // mouth: syllable-like wobble while speaking, boosted on each spoken word
    anim.env = Math.max(0, anim.env - dt * 2.6);
    let targetOpen = 0;
    if (anim.speaking) {
      const osc = 0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 4.2 + 1.4 * Math.sin(t * 2 * Math.PI * 1.3));
      targetOpen = (0.18 + 0.82 * osc) * (0.45 + 0.55 * Math.min(1, anim.env + anim.baseEnv));
    }
    const k = targetOpen > anim.open ? 1 - Math.exp(-dt * 28) : 1 - Math.exp(-dt * 16);
    anim.open += (targetOpen - anim.open) * k;
    // smile when not speaking
    const targetSmile = state === "talking" ? (anim.speaking ? 0.15 : 0.55) : 0;
    anim.smile += (targetSmile - anim.smile) * (1 - Math.exp(-dt * 3));
    // brows settle back down
    anim.brow = Math.max(0, anim.brow - dt * 0.9);
    // blinks every few seconds
    if (!anim.nextBlink) anim.nextBlink = t + 1.5;
    if (t > anim.nextBlink && anim.blinkT < 0) { anim.blinkT = 0; anim.nextBlink = t + 2.2 + Math.random() * 3; }
    if (anim.blinkT >= 0) {
      anim.blinkT += dt;
      const p = anim.blinkT / 0.18;
      anim.blink = p < 0.5 ? p * 2 : Math.max(0, 2 - p * 2);
      if (p >= 1) { anim.blinkT = -1; anim.blink = 0; }
    }
  }

  // ---------------------------------------------------------------- speech
  function sentences(text) {
    return (text.match(/[^.!?]+[.!?]*/g) || [text]).map((s) => s.trim()).filter(Boolean);
  }
  let speakToken = 0;
  function speak() {
    const text = ($("script").value || DEFAULT_SCRIPT).trim();
    const parts = sentences(text);
    const token = ++speakToken;
    if (synth) synth.cancel();
    const voices = synth ? synth.getVoices() : [];
    const chosen = voices.find((v) => v.name === $("voice").value) || pickDefaultVoice(voices);
    let i = 0;
    const next = () => {
      if (token !== speakToken) return;
      if (i >= parts.length) { anim.speaking = false; $("caption").hidden = true; return; }
      const line = parts[i++];
      $("caption").hidden = false; $("caption").textContent = line;
      anim.brow = /\?$/.test(line) ? 1 : 0.6;
      sayLine(line, chosen, token).then(() => setTimeout(next, 180));
    };
    next();
  }

  // speak one sentence; falls back to a silent "mime" if the phone has no voice
  function sayLine(line, voice, token) {
    return new Promise((resolve) => {
      const words = line.split(/\s+/).length;
      const est = 600 + words * 380;
      let done = false, gotBoundary = false, started = false;
      const finish = () => { if (done) return; done = true; anim.speaking = false; resolve(); };
      const mime = () => { anim.speaking = true; anim.baseEnv = 0.55; setTimeout(finish, est); };
      if (!synth || !window.SpeechSynthesisUtterance) return mime();
      const u = new SpeechSynthesisUtterance(line);
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = 0.95; u.pitch = 1.0;
      u.onstart = () => { started = true; anim.speaking = true; anim.baseEnv = 0.45; };
      u.onboundary = (e) => { if (e.name === "word" || !e.name) { gotBoundary = true; anim.env = 1; anim.baseEnv = 0.15; } };
      u.onend = finish;
      u.onerror = () => { if (!started) mime(); else finish(); };
      synth.speak(u);
      // if the voice never starts (some phones), mime it so the face still talks
      setTimeout(() => { if (!started && !done && token === speakToken) { synth.cancel(); mime(); } }, 2500);
      // safety net: never hang
      setTimeout(finish, est * 2.5 + 3000);
    });
  }

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  // ---------------------------------------------------------------- debug panel (?debug=1)
  if (DEBUG) {
    const pre = document.createElement("pre");
    pre.id = "diag"; document.body.appendChild(pre);
    let lastDet = 0;
    setInterval(() => {
      const rate = stats.det - lastDet; lastDet = stats.det;
      pre.textContent = [
        "state: " + state + "  speaking: " + anim.speaking,
        "camera: " + cam.videoWidth + "x" + cam.videoHeight + "  detections/s: " + rate + "  (" + stats.detMs.toFixed(0) + " ms)",
        "tf backend: " + (window.faceapi && faceapi.tf.getBackend ? faceapi.tf.getBackend() : "-"),
        "voices: " + (synth ? synth.getVoices().length : "none"),
        "mesh: " + (model ? model.n + " pts, " + model.tris.length / 3 + " tris" : "-"),
        "errors: " + (stats.errors.slice(-3).join(" | ") || "none"),
      ].join("\n");
    }, 1000);
  }

  // test hook (used by the automated test only)
  window.__tp = { get state() { return state; }, anim, get model() { return model; }, stats };
})();
