"""Render the printable page, the AR target image, the animated video and its audio."""
import os, sys, subprocess, wave
from multiprocessing import Pool
import numpy as np
import scene

OUT = sys.argv[1]
FRAMES = os.path.join(OUT, "_frames")
FPS = 24
os.makedirs(FRAMES, exist_ok=True)
BG = scene.draw_background()


def job(i):
    scene.render_frame(BG, i / FPS).save(os.path.join(FRAMES, f"{i:05d}.png"))


def audio(path, dur=scene.DURATION, sr=44100):
    t = np.arange(int(dur * sr)) / sr
    out = np.zeros_like(t)
    rng = np.random.default_rng(1)
    # soft pad: C major-ish, slow tremolo
    for f, a in [(130.81, .05), (196.0, .035), (261.63, .03), (329.63, .02)]:
        out += a * np.sin(2 * np.pi * f * t) * (0.7 + 0.3 * np.sin(2 * np.pi * 0.2 * t))

    def chime(t0, notes):
        for k, f in enumerate(notes):
            st = t0 + k * 0.12
            m = t >= st
            tt = t[m] - st
            out[m] += 0.12 * np.sin(2 * np.pi * f * tt) * np.exp(-tt * 3) + \
                0.04 * np.sin(2 * np.pi * f * 2 * tt) * np.exp(-tt * 5)

    for t0, _, _ in scene.BUBBLES:
        chime(t0, [783.99, 987.77, 1174.66])
    # breathing: inhale = rising airy swell, exhale = falling whoosh
    noise = rng.standard_normal(len(t))
    k = 200
    smooth_noise = np.convolve(noise, np.ones(k) / k, mode="same") * 6
    for b in range(scene.BREATHS):
        t0 = scene.BREATH_START + b * scene.BREATH_LEN
        half = scene.BREATH_LEN / 2
        inh = (t >= t0) & (t < t0 + half)
        u = (t[inh] - t0) / half
        out[inh] += 0.10 * np.sin(np.pi * u) * smooth_noise[inh] + 0.05 * np.sin(np.pi * u) * np.sin(
            2 * np.pi * (440 + 220 * u) * (t[inh] - t0))
        exh = (t >= t0 + half) & (t < t0 + 2 * half)
        u = (t[exh] - t0 - half) / half
        out[exh] += 0.14 * np.sin(np.pi * u) * noise[exh] * 0.35 * (1 - u)
    end = scene.BREATH_START + scene.BREATH_LEN * scene.BREATHS
    chime(end, [523.25, 659.25, 783.99, 1046.5])
    fade = np.minimum(1, np.minimum(t / 1.0, (dur - t) / 1.5))
    out = np.clip(out * fade, -1, 1)
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((out * 32000).astype(np.int16).tobytes())


if __name__ == "__main__":
    page = scene.render_page(BG)
    page.save(os.path.join(OUT, "page-7-print.png"), dpi=(150, 150))
    page.convert("RGB").save(os.path.join(OUT, "page-7-print.pdf"), resolution=150)
    page.resize((900, 1200)).save(os.path.join(OUT, "target.png"))
    page.resize((900, 1200)).save(os.path.join(OUT, "poster.jpg"), quality=82)
    n = int(scene.DURATION * FPS)
    with Pool(2) as p:
        p.map(job, range(n), chunksize=16)
    audio(os.path.join(OUT, "_audio.wav"))
    common = ["-framerate", str(FPS), "-i", os.path.join(FRAMES, "%05d.png"), "-i", os.path.join(OUT, "_audio.wav"),
              "-vf", "scale=720:960", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
              "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-shortest"]
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error"] + common + [os.path.join(OUT, "moss-page7.mp4")], check=True)
    print("done", n, "frames")
