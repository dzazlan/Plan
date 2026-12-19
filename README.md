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
- Parametric furniture engine (`src/furniture`): 120+ models built from reusable parts, with 2D footprints that follow each item's exact size and options. Categories: Maldivian joali & outdoor seating, sofas, chairs, tables, beds, wardrobes & storage, TVs & media, kitchen & appliances, bathroom, fittings & lighting, stairs.
- Maldivian joali: standing 1 to 7 seats (tubular steel or wood frame, rope netting in white nylon, coir or multi-colour stripe), tree or beam hanging swings with rope or chain and a sway animation, and a freestanding A-frame swing.
- Inspector: size in ft.in or cm, aspect lock, flip, wall snap, swap type in place, per-part finish and colour, category options (seats, steps and risers, screen size and state, doors and drawers, light brightness and warmth, fan spin), unit price, save to My Favorites, and grouping (Shift-click items, then Group).
- Furnish sidebar with collapsible categories, search and favourites. Import your own `.glb`, `.gltf` or `.obj` models.
- Optional clearance zones in 2D.

**Electrical and plumbing (MEP tab)**
- Draw power and lighting cables, cold and hot water, drain and vent lines on their own layers. Fixtures and points show green when connected and amber when not.
- Auto-wire every socket, switch, light and AC point from a distribution board, and auto-connect fixtures to the water main, heater and drains.
- Cable and pipe lengths (with drops and fixture tails), point counts and suggested circuits feed the estimate.

**Landscaping**
- Terrain brushes (grass, sand, paving, water, gravel and more).
- Maldivian plants: coconut palm, pandanus, breadfruit, banana, papaya, bougainvillea, hibiscus, frangipani, sea almond and coastal shrub.

**Site and map (Leaflet)**
- Satellite imagery (Esri World Imagery by default; add a Google Maps API key in Settings for Google tiles).
- Trace your plot boundary on the map, set setbacks, and anchor the plan to real coordinates. The compass and sun follow the plot's north.

**Scan and trace**
- Upload a photo, scan or sketch of a plan. Grayscale, threshold and contrast controls, calibration with a ruler line, opacity overlay, and automatic wall detection.

**Estimate (MVR)**
- Quantity takeoff (walls, finishes, openings, wiring, plumbing) priced in MVR with a USD toggle.
- Furniture and fittings priced per item, with a typical price you can override in the inspector.
- Labour by trade: workers × rate per day or hour × days. Days are estimated from the drawing and can be typed in.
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

## Guided start and island planning

Open Guide to preview a one-storey layout with one to four bedrooms, finishes, roof and optional furniture. Applying replaces the drawing after confirmation. Undo restores the previous drawing in the current session.

Solar includes the [energy and climate tools](SOLAR.md). Use the sun or moon button at the left of the header to change the editor theme independently of site lighting. On narrow screens the toolbar scrolls sideways and the open tool panel overlays the drawing. Tap the active tab again to close it.

## Selecting and decorating

Choose Box select furniture beside the arrow and drag across object centres. The inspector offers group, duplicate, rotate and delete. Drag a selected piece to move the set or Shift-click to adjust the selection. Plants use the separate Garden tools.

Furnish → Island living & decor contains 21 additional objects. Small tabletop decorations use preset elevations. Adjust Elevation in the inspector to match your actual table.

Selecting a Wi-Fi router or ceiling access point shows a 2D estimate for this unit or the strongest signal on this floor. Compare bands and try different positions. Green starts at −67 dBm, amber at −75 dBm and red indicates weaker reception. The model uses example signal levels, distance and per-material wall losses. It excludes doors, interference, floor penetration and device differences. Confirm actual coverage on site.

### Router presets and coastal furnishings

Place a Wi-Fi router from MEP or Furnish and select **Brand & model** in its inspector. Choose TP-Link Archer AX55, Deco X20, TL-WR840N, ASUS RT-AX53U, MikroTik hAP ax² or GL.iNet Beryl AX. Custom router restores manual controls. Presets provide approximate case dimensions and styling. The TL-WR840N only contributes to 2.4 GHz. Actual signal and hardware revisions vary.

Find the additional 18 coastal pieces under **Furnish → Island living & decor**. Existing gardens automatically use revised palm fronds and layered fruit-tree foliage.

### Plot ideas and signal calibration

Open Build → Templates and enter frontage and depth in feet. Eight example footprints start at 20 × 30 ft and go up to 50 × 80 ft. Choosing a card creates a rectangular plot at your entered size and replaces the current drawing. Open space may remain around a smaller layout. Setbacks, ventilation and access need local review.

The router selector includes Huawei AX2, AX3, Mesh 3, WS5200 (new) and BE3 Pro. Approximate case dimensions vary by version. The initial 1 m signal values are example scenarios for comparison, not manufacturer or lab measurements. Enter a clear-line-of-sight reading from your device for each band. Readings are saved per router instance, model and band. The room list estimates the fraction below −75 dBm on a 10 × 10 sample grid clipped to each room.
