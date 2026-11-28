# Plan: 2D/3D Floor Plan, Interior and Landscape Designer

A fully client-side floor plan, interior design and landscaping studio. It runs as a static site on GitHub Pages, needs no backend, and stores your work in the browser.

**Live:** https://dzazlan.github.io/Plan/

## Features

**2D drafting (Konva)**
- Straight, curved (arc) and sloping walls with snapping to endpoints, walls, grid and 15° angle locks (hold Shift; Alt disables snapping).
- Type exact lengths while drawing: `12.6` = 12′ 6″, `3.5m`, `30cm`, and `12.6@90` for a length plus angle.
- Rectangle rooms, free-form room/floor polygons, auto dimensions, area labels, manual dimensions, text notes and a measure tape.
- Doors and windows: drag from the Build panel onto a wall. Openings cut the wall in both 2D and 3D.
- Multiple levels (Ground, 1st, 2nd, Roof) with a ghosted level below, copy-level-up and stairs.

**3D view (Three.js / React Three Fiber)**
- Live-synced walls with openings, sloped tops, floors, ceilings, furniture, plants and terrain.
- Orbit camera, or a WASD walk camera with adjustable eye height.
- Sun path from time of day, month and site latitude/longitude, plus interior lights.
- 3D measure tool.

**Design**
- Procedural wall, floor and ceiling materials (no external images).
- Home and office furniture catalog with procedural models and live thumbnails. Import your own `.glb`, `.gltf` or `.obj` models.
- Size, rotation, elevation and colour editing in the floating inspector.

**Landscaping**
- Terrain brushes (grass, sand, paving, water, gravel and more).
- Maldivian plants: coconut palm, pandanus, breadfruit, banana, papaya, bougainvillea, hibiscus, frangipani, sea almond and coastal shrub.

**Site and map (Leaflet)**
- Satellite imagery (Esri World Imagery by default; add a Google Maps API key in Settings for Google tiles).
- Trace your plot boundary on the map, set setbacks, and anchor the plan to real coordinates. The compass and sun follow the plot's north.

**Scan and trace**
- Upload a photo, scan or sketch of a plan. Grayscale, threshold and contrast controls, calibration with a ruler line, opacity overlay, and automatic wall detection.

**Estimate (MVR)**
- Quantity takeoff (walls, finishes, openings, furniture, landscaping) priced in MVR with a USD toggle.
- Baseline prices benchmarked against [price.mv construction materials](https://price.mv/category/construction-materials). Every line links to price.mv, the table is editable, and price lists can be imported/exported as JSON. Prices are a guide: check current rates before you buy.

**Exports:** PNG (2D or 3D), PDF (A3 with title block, scale bar and north arrow), SVG, OBJ, GLB, and WebM/MP4 fly-through video.

**Workflow:** templates (Studio, 2BR Island Home, Modern Office, Two-storey house), undo/redo, autosave, save/load `.json` project files, dark/light theme, tooltips and a `?` shortcut sheet.

## Units

The default "ft.in + cm" mode shows lengths of 1 ft and over as feet and inches (12′ 6″) and shorter lengths in centimetres. Inputs accept `12.6` (12 ft 6 in), `12'6"`, `3.5m` or `30cm`. Switch to metric or imperial from the top bar.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| V / H | Select / pan |
| W / C | Wall / curved wall |
| R / F | Rectangle room / room polygon |
| D / T / M | Dimension / text / measure |
| 1 2 3 4 | 2D / Split / 3D / Map |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Ctrl+S | Save project file |
| Ctrl+D | Duplicate |
| Delete | Delete selection |
| Arrows, Q / E | Nudge, rotate |
| Esc | Cancel / deselect |
| ? | Shortcut sheet |

## Development

```bash
npm ci
npm run dev       # local dev server
npm run build     # type-check and production build into dist/
npm run preview   # serve the built site
```

Stack: React 18, TypeScript, Vite, Tailwind CSS, Lucide icons, Konva, Three.js with React Three Fiber and drei, Zustand, Leaflet and jsPDF.

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to GitHub Pages. In the repository, set **Settings → Pages → Source** to **GitHub Actions** once. The Vite `base` is `./`, so the build works under any Pages path.

## Data and privacy

Everything stays in your browser: the project autosaves to localStorage, imported models live in IndexedDB, and saved `.json` files embed them. Map tiles are requested from Esri (or Google, if you add a key).
