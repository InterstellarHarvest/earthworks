# Earthworks: Municipal Matters

An isometric, browser-based environmental management game inspired by the clarity and charm of classic 1990s simulation games.

## Playable prototype

The first scenario, **Riverbend Power**, asks the player to serve as a newly hired municipal resilience consultant. The town has rising haze complaints, dying fish, farm runoff, a limited capital reserve, and a power grid that cannot tolerate careless decisions.

The prototype includes:

- A fixed-screen 18×18 isometric town with a production sprite library and animated pixel-art rendering
- Text radial interaction menus for every selectable building
- A deterministic day-by-day simulation with pause, 1×, and 2× speed
- Air, water, nutrient, habitat, public-health, electricity, and economic systems
- Capital costs, daily operating costs, agriculture, tourism, and electricity export revenue
- Plant operation modes, environmental testing, construction projects, and gradual recovery
- Six portrait department advisors with situation-aware guidance
- Air, water, and electricity overlays
- Scenario objectives, failure conditions, automatic saving, and keyboard controls
- Responsive desktop-first layout with a landscape fallback for smaller screens
- Three interface scales, larger modern-screen typography, and layouts tuned for 720p through 4K desktops and laptops
- Animated municipal vehicles, river traffic, farm activity, wildlife, construction, and environmental recovery states
- Terrain-aware placement rules for roads, water access, industrial pads, wetlands, and overlapping footprints
- Pixel-accurate building hit masks and sprite-outline hover/selection feedback
- Three-frame functional idle animations across nine building types, with fixed base pixels and isolated motion regions to prevent sprite jitter
- Six selectable landscape regions with continuous-shape highlighting, inspection reports, and context actions
- A locally bundled rounded Nunito interface typeface alongside the sharper pixel-art wordmark

## Run locally

No dependency installation or build step is required.

```bash
npm run dev
```

Then open `http://localhost:4173`.

## Tests

```bash
npm test
```

The tests cover daily accounting, evidence-gated projects, a successful recovery path, grid failure, placement rules, and production animation assets.

## Structure

```text
index.html          Game shell and accessible interface structure
styles.css          Classic beveled UI and responsive layout
src/data.js         Scenario, buildings, advisors, projects, and starting state
src/simulation.js   Pure daily simulation and player actions
src/renderer.js     Exact isometric terrain, sprite composition, hit masks, animation, and visual states
src/main.js         Input, UI panels, radial menus, saving, and game loop
assets/sprites/     Buildings, terrain props, vehicles, effects, and advisor portraits
styles-polish.css   Modern-screen scaling and the polished 1990s-inspired visual layer
tests/              Deterministic simulation, placement, and production-asset checks
```

The simulation, rendering, interface, and content are deliberately separated so costs, timings, scenario rules, art palettes, or UI behavior can be changed without loading one enormous source file.

## Controls

- Click a building: open its text radial menu
- Space: pause or resume
- 1: normal speed
- 2: double speed
- Escape: close a report or cancel the current selection

## Prototype note

Environmental values and prices are tuned for a short educational scenario. Before classroom release, scenario data should be reviewed against selected NGSS performance expectations and cited real-world datasets.
