# Public repository boundary

Earthworks has a large local art-development workspace and a much smaller runnable game. The public repository should preserve a maintainable production source tree without publishing contact sheets, review applications, screenshots, source masters, rejected candidates, or superseded generated packs.

## Include

- the root game shell, styles, `package.json`, `.gitignore`, and `README.md`;
- `scenarios/` production library and player;
- production runtime modules under `src/`;
- production data under `assets/data/`;
- scenario contracts and the scenario catalog under `assets/scenarios/`;
- fonts and the bundled Nunito third-party license notice;
- production sprites under `assets/sprites/`, excluding `assets/sprites/staging/`;
- all 50 direct vehicle, boat, tree, construction, and emissions sprite slots declared by `assets/data/element-assets.json` once approved;
- the approved canonical terrain pack under `assets/sprites/terrain/` after v3 integration;
- the self-contained production tests named by `scripts/verify-production-test-surface.mjs`;
- release-facing browser, deployment, accessibility, failure-recovery, gameplay-soak, and repository-boundary verifiers;
- concise maintenance documentation needed to understand the runtime contracts and release gates.

Tests and release verifiers are not browser downloads, but they are production source rather than scratch material. Keeping this small validated set makes later changes reproducible and prevents a public checkpoint that runs but cannot be safely maintained.

## Exclude

- all of `review/`;
- all of `assets/sprites/staging/` after v3 terrain integration;
- `assets/scenarios/staging/`;
- passive gameplay-design metadata while its status is `passive-not-runtime`;
- generated screenshots, contact sheets, visual exports, and browser evidence;
- source archives, high-resolution masters, rejected experiments, and superseded candidates;
- art-generation and review-builder scripts whose required source material is intentionally local;
- `.DS_Store`, caches, dependency folders, logs, and temporary output.

Until v3 terrain integration, production uses the procedural fallback and loads
no sprite-staging terrain. The unapproved v2 candidate is local-only and
ignored alongside superseded staging work; it is not part of the checkpoint
plan and will not be promoted during the reset. No public checkpoint should be
made in this transitional state.

The v3 gameplay-object metadata under `assets/data/gameplay/` is likewise
local-only while it is explicitly passive and unimported. It enters the public
checkpoint only with its maintained loader, validator, tests, and an intentional
runtime or production-authoring role; publishing the JSON alone would create an
incomplete contract.

## Tests

`npm run test:production` runs only tests that have no direct dependency on local review pages or staging assets. `npm test` remains the larger local development gate.

The production list is explicit rather than inferred from filenames. Its verifier rejects any listed test that begins depending directly on `review/`, `assets/sprites/staging/`, or `assets/scenarios/staging/`.

`scripts/verify-production-deployment.mjs` can write its exact nine-route browser-observed path closure by setting `PRODUCTION_DEPLOYMENT_REPORT`. `npm run verify:public-checkpoint-plan` then combines that closure with:

- the recursive local module closure of the root shell, scenario pages, public tests, and release verifiers;
- all production data, the scenario catalog, and all eight contract documents;
- every referenced Nunito font weight and the Nunito third-party license;
- all 128 structural states, all 50 canonical direct-element sprites, and the complete approved terrain pack after their artwork statuses are promoted;
- the recursive documentation closure rooted at the README and release-facing maintenance documents.

This union covers states reached later during real play rather than mistaking one initial/recovered browser trace for the entire dynamic asset graph. It validates every file and rejects checkpoint entries under review, scenario-staging, unapproved sprite-staging, source-master, generated-evidence, or project-license paths.

The verifier also performs a read-only Git inventory of ignored and visible untracked files. That audit is informational: it identifies which untracked files are planned dependencies and which remain local-only, but it never stages, deletes, commits, or changes Git configuration.

Release readiness requires a browser-observed report with a real `assets/sprites/terrain/` dependency, no staging files, no runtime references into excluded local-only roots, and no `package.json` command whose script target is absent from the proposed checkpoint. The checkpoint is also blocked until the canonical v3 catalog and renderer are integrated and the final map review is approved.

## Licensing

The public checkpoint will not add a project-level `LICENSE` file or claim that GitHub supplies an implicit license. The bundled Nunito font keeps its existing SIL Open Font License notice as required third-party attribution; that notice does not license Earthworks itself.

## Git checkpoint rule

Do not use a blanket `git add .` for the first checkpoint. Assemble it from the approved production and maintenance roots, inspect the staged file list, run the production test and deployment gates from the staged projection, and only then commit or push.

The planner's `checkpointPaths` value is the authoritative proposed file set. The CLI summarizes it rather than printing all paths; tests inspect the full in-memory list for required and forbidden dependencies.
