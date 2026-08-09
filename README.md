# Earthworks: Municipal Matters

An isometric, browser-based environmental management game inspired by the clarity and charm of classic 1990s simulation games.

## Playable prototype

The first scenario, **Riverbend Power**, asks the player to serve as a newly hired municipal resilience consultant. The town has rising haze complaints, dying fish, farm runoff, a limited capital reserve, and a power grid that cannot tolerate careless decisions.

The prototype includes:

- A fixed-screen 20×20 isometric town with a production sprite library and animated pixel-art rendering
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
- Footprint-accurate building hit detection and selection feedback
- Static production building bases with functional smoke, steam, water, glint, wildlife, flag, wheel, and status motion isolated in same-canvas review overlays
- A motion-overlay coverage ledger, native adjustment workbench, and scenario-scale on/off proving ground spanning retained runtime effects, seventeen approved state-gated future-building overlays, and explicit game-scale rejections
- Six selectable landscape regions with continuous-shape highlighting, inspection reports, and context actions
- A locally bundled rounded Nunito interface typeface alongside the sharper pixel-art wordmark
- Condition-aware terrain sprites across every canonical surface family, with procedural fallback only for recoverable load failures
- A query-gated scenario-authoring workbench spanning Riverbend and seven additional validated scenarios
- A shared production player using one loader, contract briefing, project API, modeled effect and prerequisite summaries, keyboard-navigable maps and advisors, labeled focus-managed dialogs, reduced-motion rendering, daily advancement, deterministic recovery path, adapter boundary, renderer, advisor model, activity feed, construction telemetry, ledger, isolated saves, validated import/export, clipboard fallback, nonfatal storage-denial warnings, corrupt-save recovery, missing-sprite fallback, recoverable load errors, scenario navigation, and terminal lifecycle across all seven additional scenarios
- A shared authored-scenario player controller with pause, 1×/2× ticking, keyboard controls, autosave hooks, live metric HUD data, terminal-safe project actions, click-to-inspect buildings, and goal-aware field guidance
- A production scenario library linking Riverbend and all seven additional contracts, with independent local progress, completion, failure, and damaged-save status
- Scenario balance gates that make complete project catalogs exceed opening reserves, preserve affordable winning portfolios, enforce prerequisite sequencing, and ensure unmanaged play reaches a modeled failure before the one-year deadline
- Keyboard-navigable Riverbend map and radial actions, roving advisor tabs, focus-contained/restoring reports, screen-reader status copy, visible focus, reduced-motion rendering, and nonfatal unavailable-storage behavior

## Run locally

No dependency installation or build step is required.

```bash
npm run dev
```

Then open `http://localhost:4173`.

The production scenario library is available at `http://localhost:4173/scenarios/` and from the scenario button in Riverbend’s top utility bar. Additional contracts launch through `http://localhost:4173/scenarios/play/`.

Riverbend uses its original game shell; the production contract player runs seven additional scenarios spanning circular economy, floodplain resilience, clean transportation, coastal water security, forest-watershed resilience, heat-health resilience, agricultural-watershed recovery, 35 future-building families, and all nine ecological terrain families.

Local art and interaction review workbenches are intentionally excluded from the lean public runtime package. They remain part of the private development workspace rather than browser dependencies. Production navigation and source no longer link into that excluded tree; the scenario-authoring workbench remains available only from the full local development workspace.

Map-facing visuals use owner-approved licensed-pack selections and parallel
generated art in the shared isometric projection. The local exhaustive catalog
and alignment tool is `asset-gallery/index.html`. Canonical selections and
alignment live in `assets/data/owner-assignments.json`; durable approval,
geometry, and checksum evidence for generated sprites lives in
`assets/data/production-art-provenance.json`. Superseded v1/v2 artwork and the
completed image-generation review workspace have been removed.

The production runtime consumes `assets/data/runtime-assets.json`, compiled
deterministically from those registered approvals. Rebuild it with
`npm run build:runtime-assets` and verify it with `npm run check:runtime-assets`.

## Tests

```bash
npm test
npm run test:production
```

`npm test` runs the active local development suite. `npm run test:production`
runs the self-contained public source gate without any dependency on local
review pages, licensed source art, or staging assets. Together they cover daily
accounting, recovery and failure paths, placement, accessibility, persistence,
scenario contracts, browser compatibility, and deterministic runtime behavior.

For a deployment preflight, start the local server and run:

```bash
EARTHWORKS_URL=http://localhost:4173 node scripts/verify-production-deployment.mjs
```

This optional browser check requires Playwright to be available through the default module lookup or `PLAYWRIGHT_MODULE`. It loads Riverbend, the scenario library, and all seven authored contracts; rejects failed, external, off-base, review-only, and unexpected staging requests; and works for both domain-root and repository-subpath hosting. See `docs/release-readiness.md` and `docs/public-repository-boundary.md` for the packaging boundary.

## Structure

```text
index.html          Game shell and accessible interface structure
scenarios/          Production scenario library, contract player, and local session summaries
styles.css          Classic beveled UI and responsive layout
src/data.js         Scenario, buildings, advisors, projects, and starting state
src/simulation.js   Pure daily simulation and player actions
src/renderer.js     Exact isometric terrain, approved sprite placement, animation, and visual states
src/motion-overlays.js Approved and proof-stage overlay loading, deterministic placement, and runtime effect drawing
src/road-marking-overlays.js Isolated cardinal road-marking geometry, rasterization, and review export
src/ecological-detail-overlays.js Isolated condition-aware placement for approved environmental motion primitives
src/ecological-static-details.js Isolated repeat-breaking terrain details and approved tree-sprite placement
src/canonical-terrain-migration.js Shared all-scenario terrain-family and condition migration into the canonical v3 catalog
src/future-operational-overlays.js Structural-state gates for future operational overlay proofs
src/production-asset-runtime.js Shared approved-manifest loading and runtime sprite registry
src/scenario-authoring.js Immutable scenario editing, validation, and export
src/authored-scenario-runtime-catalog.js Shared definitions and deterministic recovery recipes for seven authored runtimes
src/authored-scenario-runtime-page.js Shared browser mounting path for production and parity rendering
src/authored-scenario-advisors.js Goal-, project-, finance-, and selection-aware department guidance
src/authored-scenario-briefing.js Contract goals plus modeled project effects and prerequisites
src/authored-scenario-keyboard.js Spatial keyboard traversal for authored-scenario structures
src/authored-scenario-player.js Shared player actions, speed, ticking, persistence, and terminal flow
src/riverbend-accessibility.js Spatial navigation, composite focus movement, and focus containment
src/authored-scenario-session.js Versioned, validated, scenario-isolated save-state serialization
src/authored-scenario-session-view.js Shared project-progress, activity, ledger, and outcome presentation model
src/main.js         Input, UI panels, radial menus, saving, and game loop
assets/sprites/     Production buildings, canonical props/vehicles/trees/effects, terrain, and advisor portraits
assets/data/element-assets.json Canonical 50-state direct-sprite library
assets/data/runtime-assets.json Compiled production runtime manifest for all approved sprite families
assets/data/production-art-provenance.json Durable approval, geometry, and checksums for generated production sprites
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
