# Earthworks production sprites

This directory contains only the curated image files that the game may load at
runtime. The complete purchased library remains an untouched, ignored source
collection at:

`assets/giant city builder - tileset/`

Production code, manifests, tests, scenarios, review pages, and packaging must
never load a file from that licensed source-library path.

## Stable production categories

- `buildings/`
- `terrain/`
- `vegetation/`
- `vehicles/`
- `props/`
- `bridges/`
- `overlays/`
- `advisors/` for retained non-map-facing portraits

Empty category directories are intentional. They reserve stable paths for art
that has not yet been selected and integrated.

## Purchased-pack adoption workflow

1. Select a source PNG from `assets/giant city builder - tileset/`.
2. Record its vendor-relative source path, intended Earthworks
   family/state/asset-role slot, logical footprint, anchor, terrain
   compatibility, and any modifications. Roles preserve coordinated source
   sets such as terrain transitions, directional vehicles, and foreground
   layers without pretending each family/state is one PNG.
3. Copy it—never move it—from the licensed library to a clear stable path:
   `assets/sprites/<category>/<family>/<state-or-direction>.png`.
4. Preserve the selected copy at full source resolution unless an authored
   derivative is genuinely needed. Map display size is controlled by the
   canonical projected grid and renderer, not by destructive downsampling.
5. Do not bake generic grass, soil, road, water, lot lines, or alignment guides
   into object sprites. Property-owned foundations, paths, yards, fences, and
   landscaping may remain when they fit the declared lot.
6. Register the stable copy in the canonical production manifest. Runtime and
   scenario code refer only to that stable path.
7. Review the sprite on an integrated map with the exact footprint overlay.
   Record the family canvas/anchor contract in metadata; do not create
   per-instance corrective offsets.
8. If an in-game issue is found, edit the stable production copy or its family
   metadata and reload. Do not edit the purchased source library.
9. List every visual modification in the Penzilla attribution/notice required
   by the license.

The adopted world projection is the pack's 512×292 source-pixel tile. Camera
scale applies uniformly to the world; the default 1× map presentation is 12.5%
of source size, or 64×36.5 CSS pixels per tile. Approved intake remains
runtime-disabled until projection, renderer, catalog, and production copies can
switch atomically.

The game may smoothly sample a full-resolution production copy into the
canonical map footprint. This is ordinary display scaling, shared by the
catalog, not corrective scaling used to disguise incompatible geometry.

## Current registration state

- Owner-approved licensed sources are copied into the stable category roots by
  `scripts/register-earthworks-assets.py`; the untouched purchased library
  remains the provenance authority.
- Registered copies and source checksums are recorded under
  `registeredAssignments` in `assets/data/sprite-catalog.json`.
- Approved generated sprites retain durable geometry and checksum evidence in
  `assets/data/production-art-provenance.json`; disposable review candidates
  and source references are not required after promotion.
- Registration does not enable runtime loading. Each registered family remains
  `runtimeEnabled: false` until projection, placement, browser, and integrated
  map review prove the family.
- `staging/` is ignored and may retain non-production references that must not
  appear in a canonical manifest or runtime import.
- Superseded PixelLab, v1/v2 candidate, intake-example, and visual-demo assets
  have been retired and removed.
- Advisor portraits remain active and are unrelated to the map-art reset.

Use `asset-gallery/index.html` to select sources. Do not copy a
licensed file into these production roots until the owner identifies its exact
Earthworks family, state, and role. Preview exported decisions with
`scripts/integrate-licensed-pack-review.mjs`; apply mode records every selected
copy in `assets/data/licensed-source-selections.json` while keeping runtime
loading disabled pending anchor and integrated-map review.
