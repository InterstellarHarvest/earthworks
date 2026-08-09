# Licensed Giant City Builder adoption

Status: pack projection approved; atomic production cutover pending.

## Projection finding

The purchased Penzilla terrain top is 512×292 source pixels. The compatibility
catalog inspects that world uniformly:

- 1× inspection, 12.5% camera scale: 64×36.5 CSS pixels per tile;
- 2× inspection, 25% camera scale: 128×73 CSS pixels per tile;
- 4× inspection, 50% camera scale: 256×146 CSS pixels per tile.

This is not the retired Earthworks 56×28 exact-2:1 projection. Purchased sprites
align with the purchased terrain when every tile, object, overlay, and motion
path uses the same 512×292 world projection. They cannot be mixed unchanged
with 56×28 art, and they may not be non-uniformly warped to imitate 2:1.

The owner approved the pack-native projection on 2026-07-19. The production
renderer, scenario geometry, catalog, and selected production files must still
switch atomically. Compatibility review uses the approved projection while the
working game remains on its prior renderer until that cutover is complete.

The canonical metadata authority for the cutover is
`assets/data/sprite-catalog.json`.

The local selection surface is
`asset-gallery/index.html`. It contains all 856 licensed PNGs
exactly once and compares them with the current Earthworks family needs.

Source-to-family mapping remains an owner-reviewed choice. Vendor naming is
useful search evidence, but a filename such as `Public_Townhall.png` does not
automatically decide which sprite Earthworks will use as its Town Hall.

Mappings are addressed by family, state, visual variant, and asset role. This
is necessary because one gameplay archetype may retain several pack-native
lot/color variants, while one building state may be a single `primary` source and smart
terrain, roads, layered structures, animation sheets, and vehicles can require
several coordinated source files. The local catalog suggests roles from vendor
suffixes such as `Front`, `Back`, `HalfTop`, `HalfSide`, `HalfBottom`, and
`Tile1`–`Tile9`; those suggestions remain reviewable.

For apartments, vendor `Level1`, `Level2`, and `Level3` map to the existing
lowrise, midrise, and highrise gameplay archetypes. The 1×1, 1×2, and 2×2
forms are supported geometry variants and colors are cosmetic variants.
Neither lot nor color substitutes for structural states such as neglected,
damaged, or energy-retrofit.

Deterministic source sets group related files without collapsing distinct
styles or colors. A complete set may be reviewed in one action, but its export
still lists every source and role separately so validation, provenance, and
production paths remain explicit.

The generated `review/penzilla-pack-catalog/missing-art-audit.*` separates
pre-review semantic gaps from final missing art. Supplemental generation or
derivative work is authorized only after plausible pack source sets have been
reviewed and the exact unfilled family/state/role slots are known.

Exported owner decisions are non-mutating evidence. Run
`scripts/integrate-licensed-pack-review.mjs` without flags to verify and preview
stable destinations. Apply mode additionally requires
`--acknowledge-owner-review`, refuses to overwrite a different existing file,
copies rather than moves the vendor source, records checksums and provenance
in `assets/data/licensed-source-selections.json`, and leaves every selection
runtime-disabled for anchor and integrated-map review.

## Logical footprint versus visible envelope

Lot occupancy remains exact and rectangular: 1×1, 1×2/2×1, 2×2, and any later
pack-native shapes adopted by the catalog reserve every declared grid cell.

The visible sprite envelope may extend slightly beyond the projected lot when
the overhang is intentional and visually harmless. Examples include:

- thick illustrated outlines;
- roof and upper-wall silhouettes;
- front steps, lamps, signs, pipes, and similarly small attached details.

This allowance does not expand logical occupancy and cannot excuse a wrong
projection, wrong lot size, or wrong anchor. Large ground-contact masses,
property foundations, yards, and traffic-blocking equipment still require an
explicit footprint/clearance decision. A small reviewed overhang may not create
road, water, building, or movement collisions.

## Registration is reviewed with source selection

The exhaustive catalog combines source mapping with a pack-grid registration
preview. It records the vendor-relative source path and exact Earthworks
family/state/visual-variant/asset-role choice. A deterministic derived anchor
is only a starting point: the owner can drag or nudge the unchanged PNG in
whole source pixels over the selected logical lot, then confirm the resulting
canonical anchor separately from approving the semantic mapping.

The accepted anchor becomes canonical metadata for that fixed-canvas visual
variant and its compatible structural states. It is never a per-instance
correction. Exported decisions preserve the sprite offset, resulting source
anchor, and whether positioning was explicitly confirmed. Stable source intake
may occur with blockers, but runtime promotion requires all anchor, footprint,
extraction, depth, and integrated-map gates to clear.

No source is currently selected for production. The prior three registered
examples were archived when the owner clarified that they were illustrative,
not canonical choices.
