# Our Bouquet

An interactive 3D WebGL botanical point cloud and light thread experience crafted as a digital floral gift for your loved ones.

Built with pure HTML, CSS, vanilla JavaScript, WebGL1 shaders, and the Web Audio API with zero external runtime dependencies.

## Features

* **Five Procedural 3D Botanical Chapters**
  1. **Lilies:** Crimson and pink speckled petals, golden nectar throats, curved stamens, bud, and gossamer light threads.
  2. **Velvet Rose:** Thirty golden angle spiraled petals with dewdrop sparkles, companion bud, and arched thorny stem.
  3. **Moon Lotus:** Three concentric tiers of glowing sapphire and pearl petals resting over moonlit water ripples.
  4. **Chamomile & Forget-Me-Nots:** Sunlit chamomile blooms paired with sky blue forget-me-nots and floating motes.
  5. **Eternal Bouquet:** All blooms gathered together beneath twin stars connected by a glowing bridge of light.
* **Interactive 3D Controls:** Drag with mouse or finger to orbit 360 degrees, scroll or pinch to zoom, and tap any bloom to send a golden stardust ripple wave through the petals.
* **Generative Music Box Audio:** Soft procedural Web Audio bell and pad harmony triggered on interaction with a one tap mute toggle.
* **Mobile & Small Screen Friendly:** Uses dynamic viewport units (`100dvh`), iOS safe area insets, adaptive WebGL point density for smooth 60fps performance, and responsive controls.

## Project Structure

```text
.
├── index.html   # Page markup, greeting card, HUD, and closing note modal
├── styles.css   # Glassmorphic dark velvet theme and responsive mobile layout
├── flowers.js   # Procedural 3D botanical point clouds, hairs, and threads
├── webgl.js     # WebGL1 shader pipeline, morph transitions, and starfield
├── app.js       # Orbit/pinch gestures, chapter navigation, and Web Audio music
└── README.md    # Project overview and deployment guide
```

## Run Locally

Open `index.html` directly in any modern browser, or serve it with a static server:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Deploy

### GitHub Pages
1. Open repository **Settings > Pages**.
2. Under **Build and deployment > Source**, select **Deploy from a branch**.
3. Choose branch `main` and folder `/ (root)`, then click **Save**.

### Render Static Site
1. Connect this repository in Render via **New + > Static Site**.
2. Leave **Build Command** empty and set **Publish Directory** to `.`.
3. Click **Create Static Site**.
