# Earthworks release readiness

Status: **approved production artwork integrated; runtime cutover enabled**.

## Verified visual baseline

As of 2026-08-09:

- all 245 required sprite states are registered from 302 approved files;
- all registered files have approved alignment and verified SHA-256 evidence;
- 11 intentionally non-sprite states remain explicit reuse or exclusion decisions;
- `assets/data/runtime-assets.json` is deterministically compiled from the registered catalog;
- 43 structure, 8 element, and 11 terrain families resolve through one runtime manifest;
- Riverbend and all seven authored scenarios consume the approved runtime assets;
- structures use their approved canvases, anchors, offsets, and footprints;
- vehicles use deterministic front/back direction selection and mirroring;
- terrain uses the exact 512×292 pack projection without corrective distortion;
- emissions, steam, wake, water, status, and other effects remain procedural overlays;
- production requests no review, staging, archive, or vendor-source paths.

The local licensed library remains untouched and ignored at
`assets/giant city builder - tileset/`. Production loads only stable files under
`assets/sprites/`.

## Runtime build

Rebuild and verify the enabled runtime manifest with:

```bash
npm run build:runtime-assets
npm run check:runtime-assets
```

The compiler verifies every file, checksum, alignment status, reuse mapping,
direction pair, and family substitution before writing the manifest.

## Required validation

```bash
npm test
npm run test:production
npm run verify:gameplay-soak
npm run verify:browser-matrix
git diff --check
```

The browser matrix covers Chromium and Firefox at desktop and phone sizes,
domain-root and repository-subpath hosting, and denied-storage operation.

## Production boundary

Production routes are Riverbend, the scenario library, and the seven authored
scenarios. They must never request:

- `review/`;
- `assets/scenarios/staging/`;
- `assets/sprites/staging/`;
- source masters, originals, screenshots, captures, contact sheets, or local
  browser evidence.

The asset gallery remains a maintenance tool for future art changes. It is not
a runtime dependency.
