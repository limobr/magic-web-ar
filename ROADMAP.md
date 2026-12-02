# Magic Pages: Project Roadmap

**Client:** Gael J. B. Orr, *Everkind Tales*
**Goal:** Readers point a phone at a page in her books, and the illustration comes alive: the character speaks to the child and teaches a feelings skill. It runs in the browser with no app to install, and it's hosted on her own domain.
**Proposed home:** `magic.gaelorr.com` (a static site, separate from her WordPress site)

How to use this file: work through the phases in order. Don't start a phase until the previous phase's **exit check** is ticked. Tick boxes as you go (`[x]`).

---

## At a glance

| Phase | What | Output | Who signs off |
|---|---|---|---|
| 0 | Proof-of-concept demo | Working demo with an original story ("Moss") | Us |
| 1 | Pitch & agreement | Signed scope, budget, rights confirmed | Gael |
| 2 | Infrastructure | `magic.gaelorr.com` live over HTTPS | Us |
| 3 | Pilot magic page | One real Everkind page, live | Gael + test families |
| 4 | Roll out to all four books | One or more magic pages per book | Gael |
| 5 | QA & child-safety review | Device test pass, privacy check | Us + Gael (+ lawyer) |
| 6 | Launch | QR codes, bookmarks, WordPress links, announcement | Gael |
| 7 | Run & grow | Maintenance, new pages, new books | Ongoing |

---

## Phase 0: Proof-of-concept demo ✅

Shows that the technology works, using an original story and none of her IP.

- [x] Original demo story written: *Moss and the Rumbly Storm* (`story/STORY.md`)
- [x] Printable target page drawn (`site/stories/moss/page-7-print.pdf`)
- [x] 36-second "come alive" video whose first frame matches the print exactly (`moss-page7.mp4`, about 1 MB)
- [x] Image target compiled for MindAR (`target.mind`)
- [x] WebAR site: landing page, AR viewer, "just watch" fallback, printable page
- [x] Automated test: a simulated camera pointed at a tilted page → page recognised and video plays, with no console errors
- [x] Talking Photo mode (`face.html`): any photo with a face is learned on the spot and talks with the phone's voice
- [ ] **Deploy the demo** to a free host (see `README.md`) and test on a real iPhone and a real Android phone
- [ ] Record a 30-second screen capture of it working on a phone, for the pitch

**Exit check:** demo works on at least one iPhone and one Android phone, from a printed page *and* from a laptop screen.

---

## Phase 1: Pitch & agreement

- [ ] Send Gael the plan email and the demo link and screen recording
- [ ] Agree on **scope**: number of magic pages (suggestion: 1 per book plus the *Little Renee* cover = 5)
- [ ] Agree on **who makes the animation**: her illustrator, a hired animator, or a simpler motion style
- [ ] Agree on **voices**: Gael records them herself (recommended) or hires a voice actor
- [ ] Confirm **rights in writing**: Gael (or her illustrator, by contract) owns the artwork and permits it to be animated
- [ ] Agree on budget, timeline, payment milestones, and a monthly maintenance fee (if any)
- [ ] Get access to (or a contact for) her **domain DNS** settings
- [ ] Choose the pilot page (suggestion: *The Night of Samhain* bedtime page, or *The Itty-Bitty Biter Fairy*)

**Exit check:** signed agreement, rights confirmed, DNS access arranged, pilot page chosen.

---

## Phase 2: Infrastructure

**Why a subdomain:** her WordPress site stays untouched. The AR pages are plain static files, so they're fast, secure, and can't clash with her plugins or theme.

- [ ] Create a Git repository for the project (private)
- [ ] Create a free hosting project (Cloudflare Pages, Netlify or Vercel) connected to the repo
- [ ] Add the custom domain `magic.gaelorr.com` in the host's dashboard
- [ ] Add the DNS record where her domain is managed:
  `CNAME  magic  →  <project-name>.pages.dev` (or the address the host gives you)
- [ ] Confirm **HTTPS** works (required, because phones won't open the camera without it)
- [ ] Confirm the `_headers` file is applied (camera allowed only for this site, no third-party requests)
- [ ] Set up a staging address (e.g. a preview branch) for testing before anything goes live

*Alternative if she prefers one hosting bill:* create the subdomain in her WordPress host's control panel, pointing to a plain folder **outside** the WordPress install, and upload the `site/` folder by SFTP.

**Exit check:** the demo runs at `https://magic.gaelorr.com` on a real phone.

---

## Phase 3: Pilot magic page (one real Everkind page)

### 3a. Art & target preparation
- [ ] Get the **print-ready file** of the chosen page (PDF or high-res PNG, as printed)
- [ ] Crop to the area readers will point at: the illustration, or illustration plus text (the text helps recognition)
- [ ] Export the target at about **900–1200 px** on the long side
- [ ] Test how well the page tracks: compile it with the MindAR compiler and check the feature-point view. Busy, high-contrast art is good. Big flat areas, soft gradients and repeated patterns are bad.
- [ ] If tracking is weak, extend the target to include the text panel or neighbouring detail

### 3b. Animation script
- [ ] Write the script with Gael, in her voice: humour, no shame, one clear skill
- [ ] Keep it **20–40 seconds** and end with a takeaway the child can use ("You can use this trick any time!")
- [ ] Storyboard: the first frame must be **identical to the printed page** (the "seamless start"), and the last frame should settle into a calm pose

### 3c. Production
- [ ] Animator works at the target's exact framing and aspect ratio
- [ ] Record voices: quiet room, phone or USB mic is fine, WAV
- [ ] Add gentle music and sound effects (licensed, or made for the project)
- [ ] Burn in **captions** or speech bubbles (for deaf or hard-of-hearing readers and bedtime-with-sound-off)
- [ ] Export **MP4 (H.264 + AAC)**, 720×960 (or matching the aspect), **under 3 MB**, with `faststart`

### 3d. Build
- [ ] Add a folder `site/stories/<book-id>/` with `target.mind`, the video, the poster image and the printable page
- [ ] Add an entry in `site/assets/js/stories.js`
- [ ] Run the automated camera test (`tools/e2e.py`) against the new target
- [ ] Deploy to staging

### 3e. Pilot testing
- [ ] Gael tries it at home
- [ ] 3–5 families try it (ideally including a neurodivergent child, given the books' audience)
- [ ] 1 teacher or librarian tries it under a classroom document camera
- [ ] Collect feedback: Did it work first time? Did the child engage? Was anything confusing or scary?

**Exit check:** Gael approves the pilot, and most testers got it working without help.

---

## Phase 4: Roll out to all four books

Repeat Phase 3a–3d for each page:

| Book | Suggested magic page | Skill / message | Status |
|---|---|---|---|
| Little Renee of Sunshine and the Everkind Tales | Cover | Welcome to Everkind | [ ] |
| The Itty-Bitty Biter Fairy | Key biting moment | What to do *instead* of biting | [ ] |
| The Night of Samhain | Bedtime page | Bedtime calm, "the shadows are friendly" | [ ] |
| Noah of Giant Heart | Noah's big moment | Big energy, quiet kids, everyone belongs | [ ] |

- [ ] Each page passes the tracking check (3a) and the camera test (3d)
- [ ] Each book gets a landing page on `magic.gaelorr.com` (e.g. `/?story=biter-fairy`)
- [ ] Each video has a "just watch" fallback

**Exit check:** every page tracks reliably and Gael has approved every video.

---

## Phase 5: QA & child-safety review

### Device test matrix (test on real devices, not just emulators)
| Device | Browser | Printed book | Laptop screen | Low light | Pass |
|---|---|---|---|---|---|
| iPhone (recent) | Safari | [ ] | [ ] | [ ] | [ ] |
| iPhone (3–4 years old) | Safari | [ ] | [ ] | [ ] | [ ] |
| iPad | Safari | [ ] | [ ] | [ ] | [ ] |
| Android mid-range | Chrome | [ ] | [ ] | [ ] | [ ] |
| Android budget phone | Chrome | [ ] | [ ] | [ ] | [ ] |
| Android | Samsung Internet | [ ] | [ ] | [ ] | [ ] |

Also check:
- [ ] In-app browsers (opening the link from Facebook, Instagram or WhatsApp): if the camera is blocked there, the page offers "open in your browser" or the watch fallback
- [ ] First load on slow mobile data (throttle to 3G): acceptable wait, with the spinner shown
- [ ] Sound starts after the Start tap on iPhone; the mute button works
- [ ] Camera denied → the friendly error screen shows, with the fallback
- [ ] Leaving the page turns the camera off (the camera indicator goes out)
- [ ] Reduced-motion setting respected in the UI

### Child safety & privacy
- [ ] **No data collected:** no forms, accounts, cookies or third-party scripts and fonts on `magic.gaelorr.com`
- [ ] The camera starts only after a grown-up taps Start, and the privacy note is visible
- [ ] Nothing is uploaded: all recognition happens on the device (MindAR runs locally)
- [ ] Any analytics are cookieless and aggregate only (e.g. the host's server-side page counts), or none at all
- [ ] A short privacy note is added to her main site's privacy policy covering the AR pages
- [ ] Optional: a lawyer reviews it against **COPPA** (US children's privacy law)
- [ ] Content review: nothing frightening, especially in *The Night of Samhain*

### Accessibility
- [ ] Captions or speech bubbles in every video
- [ ] Buttons are large (48 px or more) and readable at high contrast
- [ ] Every video can be watched without AR

**Exit check:** all rows pass, or known gaps are documented with workarounds.

---

## Phase 6: Launch

- [ ] Create **QR codes**: static (not a paid "dynamic QR" service), pointing to stable addresses on her domain such as `https://magic.gaelorr.com/?story=biter-fairy`
- [ ] Test every QR code printed at its real size (at least 2 cm / 0.8 in)
- [ ] Design a printable **bookmark or insert** with the QR codes; add it to the free downloads on gaelorr.com
- [ ] Add a "✨ Bring this book to life" button to each book's page on her **WordPress** site
- [ ] Add a short **"Magic Pages" section** for teachers and librarians (classroom use with a document camera)
- [ ] Add it to the **media kit** and bookseller **sell sheets**
- [ ] Ask Gael's publisher or printer about adding a "Scan me ✨" icon and QR code in **future printings**
- [ ] Write a "Letters from Everkind" post introducing Magic Pages for parents
- [ ] Prepare a launch announcement for her mailing list and social media

**Exit check:** live, linked from every book page, and announced.

---

## Phase 7: Run & grow

- [ ] Monthly: check that every magic page still works on current iOS and Android
- [ ] Keep `assets/vendor/` pinned (self-hosted, so others' changes can't break the site); update only after testing on staging
- [ ] Back up the source art, scripts, voice recordings and project files
- [ ] Track simple success signals: page visits (aggregate), feedback emails, reviews that mention the feature
- [ ] Future ideas (only if the pilot succeeds):
  - several magic pages per book
  - interactive moments (tap the character to hear a second line)
  - Spanish or other language voice tracks
  - something similar for *Where Salamanders* (adult readers, a different tone)

---

## Asset specs (quick reference)

| Asset | Format | Size / limits |
|---|---|---|
| Target image | PNG/JPG, exactly as printed | 900–1200 px on the long side |
| Compiled target | `.mind` (MindAR compiler) | Usually under 1 MB |
| Video | MP4, H.264 + AAC, `+faststart` | Same aspect as the target, 720 px wide, under 3 MB, 20–40 s |
| Poster | JPG | 900 px wide, under 200 KB |
| Printable page | PDF | For testing without the book |

## Project structure

```
site/                      ← upload this folder to the host
  index.html               landing page (story intro, privacy note, buttons)
  ar.html                  AR viewer (?story=<id>)
  watch.html               no-camera fallback (?story=<id>)
  _headers                 security + caching headers (Netlify / Cloudflare Pages)
  assets/css/style.css
  assets/js/stories.js     ← list of magic pages (add new ones here)
  assets/js/ar.js          AR logic: start, camera, play/pause on page found/lost
  assets/vendor/           MindAR 1.2.5 + A-Frame 1.5.0 (MIT, self-hosted)
  stories/<id>/            target.mind, video, poster, printable page
story/STORY.md             demo story + magic page script
tools/                     scripts to render the demo, compile targets, and run the camera test
```

## Risks & how we handle them

| Risk | Mitigation |
|---|---|
| Some art tracks poorly | Check tracking before animating (3a); widen the target area |
| Old phones or in-app browsers can't use the camera | "Just watch" fallback on every page |
| MindAR is maintained by one developer and updates are slow | It's self-hosted and pinned, and the logic is small enough to swap for another library if needed |
| Animation costs grow | Agree on a motion style in Phase 1; pilot one page before committing to all |
| Children's privacy | Collect nothing, process everything on the device, and get an optional legal review |
| Readers don't know the feature exists | QR bookmark, book-page buttons, and a printed icon in future editions |
