# Magic Pages demo: Moss and the Rumbly Storm

A working WebAR demo. Point a phone at the storybook page, and the illustration comes alive: Moss the hedgehog talks and leads a breathing exercise. It runs in the browser with no app, using MindAR + A-Frame (both MIT-licensed and free).

## Try it in 5 minutes

1. **Deploy the `site/` folder** (the camera needs HTTPS, so opening the files directly won't work):
   - **Netlify Drop (easiest):** go to app.netlify.com/drop and drag the `site` folder onto the page. You get an `https://…netlify.app` link straight away.
   - Or **Cloudflare Pages**: Create project → Direct upload → upload the `site` folder.
2. **Show the target page:** print `site/stories/moss/page-7-print.pdf`, or open `page-7-print.png` on a laptop screen.
3. **On your phone,** open the link → *Bring the page to life* → *Start* → allow the camera → point it at the page.

To test on your own computer: run `python3 -m http.server -d site 8000` and open `http://localhost:8000`. Localhost counts as secure, so the webcam works.

## Talking Photo mode (`face.html`)

Point the camera at **any photo or drawing with a face**. When the face is steady, the phone takes a snapshot ("Learning this picture…"), maps 68 face points, and animates the mouth, jaw, eyelids and eyebrows over the real photo. The edges are feathered so it blends in. The phone's built-in voice reads whatever text you type on the start screen, with captions, and the mouth moves along with it. Everything runs on the phone: no upload, no server, no account.

- Works best with a clear, front-facing face filling about a quarter of the screen, in good light.
- **Voice matching:** in *Auto* mode the face reader estimates whether the face looks like a man, a woman or a child and picks a matching voice. If the phone has no voice of that kind, it shifts the pitch instead. The estimate can be wrong (especially for drawings), so you can choose the voice yourself on the start screen. The estimate is only used to pick the voice; it isn't shown or stored.
- **Mouth shapes:** the mouth follows the letters being spoken ("ee" spreads, "oo" puckers, m/b/p close the lips), and the jaw hinges near the ears so the chin drops naturally.
- Voices come from the phone itself (Android: Google voices; iPhone: Siri voices), so they vary by device. If a phone has no voice installed, the face still "talks" silently, with captions.
- Add `?debug=1` to see what the face finder is doing.
- Only use it on pictures you have permission to animate.

## Folders

- `site/`: the website to deploy (see `ROADMAP.md` → Project structure)
- `story/STORY.md`: the demo story and the magic page script
- `tools/`: how the demo assets were made
  - `scene.py` / `render.py`: draw the page and render the animated video (Python + Pillow + ffmpeg)
  - `compile.py` + `compile.html`: compile the target image into `target.mind` in headless Chrome (or use MindAR's online compiler)
  - `e2e.py`: automated test that feeds a fake camera showing the page and checks that the video starts playing
- `ROADMAP.md`: the step-by-step plan for the real Everkind project

## Adding a new magic page

1. Compile the page image into `target.mind` with the MindAR image compiler.
2. Put `target.mind`, the video (MP4), a poster (JPG) and a printable copy in `site/stories/<id>/`.
3. Add an entry to `site/assets/js/stories.js`, including the image's aspect ratio (width ÷ height).
4. Link to `ar.html?story=<id>`.

## Notes

- Libraries are self-hosted in `site/assets/vendor/` (licences in `THIRD-PARTY-LICENSES.txt`). The site makes **no third-party requests**: no Google Fonts, no CDNs, no analytics.
- Everything runs on the phone. No camera images leave the device.
- The demo uses speech bubbles and chimes in place of recorded voices.
