# Post0 logo intro (seagull to hat)

The D1 seagull, wearing a white sailor cap, flaps once. Its wing ink swirls into an S under the cap, and the cap fills black and becomes the two-shape hat logo. Black on transparent, 1344x768 viewBox.

## Files to use

Served by the web app from `apps/frontend/public/post0/brand/intro/`:

| File | Use |
| --- | --- |
| `post0-intro-2x.svg` | Animated SVG, plays once (2.8 s, 136 frames at 48 fps, SMIL `d` swap) |
| `post0-intro-2x-loop.svg` | Same, looping |
| `post0-intro-2x.json` | Lottie (one shape layer per frame, even-odd fill) |
| `post0-intro-2x-white.mp4` | 1920x1080 on white, for videos |
| `post0-intro-2x-alpha.webm` | 1920x1080 VP9 with alpha, for videos on any background |

Kept here in `docs/brand/logo-intro/`:

- `post0-intro-2x-alpha.mov`: ProRes 4444 with alpha, for video editors.
- `post0-intro.svg` / `post0-intro.json`: the same animation at the original speed (5.7 s, 24 fps). Real use is the 2x version.

The 2x version is the one used in the iPhone demo and the launch videos (inverted to white on the dark announcement video).

## How it was made

1. `start.png` (D1 gull with a white cap) and `end.png` (hat logo) went to Higgsfield MiniMax H3 Max as start and end frames (5 s, 768p, job 8379f0b4). The result is `source-d61.mp4`. The prompt was: "...The outlined seagull wearing a white sailor cap flaps its wings; on the downstroke both wings swirl down and their black wing tips turn into liquid black ink that flows inward to the middle, joining under the cap into one smooth S-shaped ink stream, while its outlines unravel and retract like ink lines pulling into the cap. The bird disappears, and the cap fills with solid black ink and morphs into a minimal two-shape black hat logo... One continuous fluid motion, no slow motion..."
2. `final.py` traces every frame to vector paths: grayscale, a temporal blend across neighbouring frames, blur and threshold, OpenCV contours, smoothing, then Catmull-Rom curves. The first and last frames are swapped for exact traces of the gull and the logo.
3. `export.py` writes the SVG and Lottie files at 1x. `export2x.py` writes them at 2x.
4. `render-frames.js` (Playwright) rasterizes the 2x SVG to transparent PNGs. ffmpeg then encodes the MP4, the WebM and the MOV.
5. `sting.py` splices the intro into a finished video before its end card. It cuts at an exact frame, plays the intro, then flies the hat into the end card's logo spot, and inserts the same gap into the voice track. `demo-videos/mix.sh` re-adds the music afterwards.

The scripts use the working paths of the session that made them, so change the paths before running them again.
