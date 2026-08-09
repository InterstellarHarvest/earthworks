# Production browser compatibility

## Verification scope

`scripts/verify-production-browser-matrix.mjs` runs the production files from a local static server without changing application code or installing dependencies. It maps the same repository files to both `/` and `/Earthworks/` so relative URLs, module imports, and assets are exercised under domain-root and repository-subpath hosting.

For every available Playwright engine, the normal matrix covers:

- Riverbend at `/`;
- the scenario library at `/scenarios/`;
- Harbor Loop at `/scenarios/play/?scenario=harbor-loop&state=initial`;
- 1280×800 desktop and 390×844 phone viewports;
- `/` and `/Earthworks/` deployment bases;
- painted canvases, decoded images, failed requests, HTTP errors, external or off-base requests, browser console errors, and uncaught page errors;
- keyboard activation, map selection, radial menus, native and custom dialogs, Escape behavior, and focus restoration;
- `prefers-reduced-motion: reduce` at the phone viewport;
- separate phone probes in which reading `window.localStorage` throws a `SecurityError`.

Unavailable Playwright engines are recorded as `unavailable` rather than silently skipped. A missing engine does not fail the command; a product defect in an available engine does.

## Running the verifier

If Playwright is available through normal Node module lookup or an installed NVM version:

```sh
node scripts/verify-production-browser-matrix.mjs
```

To select a particular Playwright installation:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright node scripts/verify-production-browser-matrix.mjs
```

Optional environment variables:

- `BROWSER_MATRIX_OUTPUT_ROOT` changes the report and screenshot directory from `/private/tmp/earthworks-browser-matrix`.
- `BROWSER_MATRIX_SCENARIO` selects a different authored scenario.
- `BROWSER_MATRIX_TIMEOUT` changes the normal per-action timeout in milliseconds.

The machine-readable report is written to `report.json` below the output root. Failed cases also receive full-page screenshots. The command exits nonzero when any available-engine case fails.

## Results from July 17, 2026

The recorded run used Playwright 1.59.1.

| Engine | Availability | Normal production matrix | Storage-denial probes |
| --- | --- | --- | --- |
| Chromium | Available | 12/12 passed | 3/3 passed |
| Firefox | Available | 12/12 passed | 3/3 passed |
| WebKit | Unavailable | Not run | Playwright 1.59 does not support WebKit on macOS 12 |

Chromium and Firefox passed Riverbend, the scenario library, and Harbor Loop at both viewport sizes and both hosting bases. Those cases produced painted canvases, loaded images and runtime assets, completed their keyboard and dialog checks, honored reduced-motion emulation, and emitted no console errors, page errors, failed requests, HTTP errors, external requests, or subpath escapes. All three routes also completed their phone and reduced-motion checks when the `window.localStorage` property getter threw a `SecurityError`.

The report summary was:

```json
{
  "enginesAvailable": 2,
  "enginesUnavailable": 1,
  "passed": 30,
  "failed": 0
}
```

WebKit compatibility is unverified, not failed. Installing the Playwright 1.59 WebKit binary was attempted, but that release explicitly does not support WebKit on macOS 12. Its absence is therefore a host limitation rather than a skipped executable that can be installed on this machine. WebKit remains a release gate to run on a supported macOS host or CI runner after the canonical v3 terrain cutover. Standalone Safari does not make Playwright's WebKit engine available.

The matrix originally reused Chromium's `isMobile` browser-context option for every phone case. Firefox does not support that option. The verifier now uses the same 390×844 viewport, touch input, and reduced-motion emulation in Firefox while reserving `isMobile` for engines that support it.

## Resolved defects

### BC-001: Scenario library localStorage denial

Status: resolved and browser-verified on July 17, 2026.

The library previously obtained `window.localStorage` before entering its session helper's error boundary. A denied property getter therefore stopped module initialization and left the grid empty. The library now acquires storage through `src/browser-storage.js`; when acquisition is denied, all eight cards render with an unavailable-storage status and remain navigable.

Automated case: `chromium-storage-denied-scenario-library`.

### BC-002: Authored scenario localStorage denial

Status: resolved and browser-verified on July 17, 2026.

The authored player had the same unsafe acquisition before session restoration. It now enters an explicit in-memory mode, shows a persistent storage warning, opens the contract briefing, initializes project controls, and retains keyboard and dialog behavior. Copy save remains available for preserving the in-memory session.

Automated case: `chromium-storage-denied-authored-scenario`.
