import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PRODUCTION_TEST_FILES } from "./verify-production-test-surface.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DEFAULT_REPORT = "/private/tmp/earthworks-production-runtime-root.json";

const CORE_WEB_FILES = Object.freeze([
  "index.html",
  "styles.css",
  "styles-polish.css",
  "scenarios/index.html",
  "scenarios/play/index.html",
]);

const RELEASE_VERIFIER_FILES = Object.freeze([
  "scripts/verify-gameplay-soak.mjs",
  "scripts/verify-production-browser-matrix.mjs",
  "scripts/verify-production-deployment.mjs",
  "scripts/verify-production-failure-recovery.mjs",
  "scripts/verify-production-responsive.mjs",
  "scripts/verify-production-runtime-paths-cdp.mjs",
  "scripts/verify-production-test-surface.mjs",
  "scripts/verify-public-checkpoint-plan.mjs",
  "scripts/verify-riverbend-accessibility.mjs",
]);

const CHECKPOINT_TEST_FILES = Object.freeze([
  "tests/production-repository-boundary.test.js",
  "tests/production-test-surface.test.js",
  "tests/public-checkpoint-plan.test.js",
]);

const DOCUMENTATION_SEEDS = Object.freeze([
  "README.md",
  "docs/browser-compatibility.md",
  "docs/licensed-asset-pack-adoption.md",
  "docs/public-repository-boundary.md",
  "docs/release-readiness.md",
]);

const PRODUCTION_ASSET_CATALOGS = Object.freeze([]);

const PASSIVE_LOCAL_DATA_ROOTS = Object.freeze([
  "assets/data/gameplay/",
]);

const PROJECT_LICENSE_FILES = Object.freeze([
  "LICENSE",
  "LICENSE.md",
  "LICENSE.txt",
  "COPYING",
  "COPYING.md",
  "COPYING.txt",
]);

function runtimePathToFile(pathname) {
  assert.match(pathname, /^\//, `runtime path must begin at the deployment root: ${pathname}`);
  if (pathname === "/") return "index.html";
  const relative = pathname.slice(1);
  return relative.endsWith("/") ? `${relative}index.html` : relative;
}

function fileBytes(relativePath) {
  const path = `${ROOT}${relativePath}`;
  assert.ok(existsSync(path), `checkpoint file is missing: ${relativePath}`);
  assert.ok(statSync(path).isFile(), `checkpoint entry is not a file: ${relativePath}`);
  return statSync(path).size;
}

function filesUnder(relativeRoot) {
  const files = [];
  const visit = relativeDirectory => {
    for (const entry of readdirSync(`${ROOT}${relativeDirectory}`, { withFileTypes: true })) {
      const relativePath = `${relativeDirectory}/${entry.name}`;
      if (entry.name === ".DS_Store") continue;
      if (entry.isDirectory()) visit(relativePath);
      else if (entry.isFile()) files.push(relativePath);
      else assert.fail(`unsupported checkpoint entry: ${relativePath}`);
    }
  };
  visit(relativeRoot);
  return files.sort();
}

function htmlBaseDirectory(relativePath, source) {
  const match = source.match(/<base\s+[^>]*href=["']([^"']+)["']/i);
  if (!match) return posix.dirname(relativePath);
  assert.ok(!/^[a-z]+:/i.test(match[1]), `external HTML base is outside checkpoint scope: ${relativePath}`);
  return posix.normalize(posix.join(posix.dirname(relativePath), match[1]));
}

function resolveLocalModule(importer, specifier, source) {
  if (!specifier.startsWith(".")) return null;
  const clean = specifier.split(/[?#]/, 1)[0];
  const base = importer.endsWith(".html")
    ? htmlBaseDirectory(importer, source)
    : posix.dirname(importer);
  const resolved = posix.normalize(posix.join(base, clean));
  assert.ok(!resolved.startsWith("../"), `module import leaves repository: ${importer} -> ${specifier}`);
  return resolved;
}

function localModuleImports(relativePath) {
  if (!/\.(?:html|js|mjs)$/.test(relativePath)) return [];
  const source = readFileSync(`${ROOT}${relativePath}`, "utf8");
  const imports = [];
  const pattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["']([^"']+)["']/g;
  for (const match of source.matchAll(pattern)) {
    const resolved = resolveLocalModule(relativePath, match[1], source);
    if (resolved) imports.push(resolved);
  }
  if (relativePath.endsWith(".html")) {
    for (const match of source.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
      const specifier = match[1].startsWith(".") ? match[1] : `./${match[1]}`;
      const resolved = resolveLocalModule(relativePath, specifier, source);
      if (resolved) imports.push(resolved);
    }
  }
  return imports;
}

function localModuleClosure(seedFiles) {
  const closure = new Set(seedFiles);
  const queue = [...seedFiles];
  while (queue.length) {
    const relativePath = queue.shift();
    fileBytes(relativePath);
    for (const dependency of localModuleImports(relativePath)) {
      fileBytes(dependency);
      if (closure.has(dependency)) continue;
      closure.add(dependency);
      queue.push(dependency);
    }
  }
  return [...closure].sort();
}

function documentationClosure(seedFiles) {
  const closure = new Set(seedFiles);
  const queue = [...seedFiles];
  while (queue.length) {
    const relativePath = queue.shift();
    const source = readFileSync(`${ROOT}${relativePath}`, "utf8");
    for (const match of source.matchAll(/\b(?:README\.md|docs\/[A-Za-z0-9._/-]+\.md)\b/g)) {
      const dependency = match[0];
      if (!existsSync(`${ROOT}${dependency}`) || closure.has(dependency)) continue;
      closure.add(dependency);
      queue.push(dependency);
    }
  }
  return [...closure].sort();
}

function declaredProductionAssets(terrainMode) {
  const structuralManifestPath = "assets/data/structural-assets.json";
  const structuralManifest = JSON.parse(
    readFileSync(`${ROOT}${structuralManifestPath}`, "utf8"),
  );
  const structuralSlots = [...new Set(structuralManifest.families.flatMap(
    family => Object.values(family.assets),
  ))].sort();
  assert.equal(structuralSlots.length, 160, "production structural manifest must declare all 160 states");
  const structuralStateFiles = structuralManifest.families.flatMap(family =>
    Object.entries(family.assets)
      .filter(([state]) => family.artworkStatus?.[state] === "approved")
      .map(([, file]) => file));
  for (const file of structuralStateFiles) fileBytes(file);

  const elementManifestPath = "assets/data/element-assets.json";
  const elementManifest = JSON.parse(readFileSync(`${ROOT}${elementManifestPath}`, "utf8"));
  assert.equal(elementManifest.status, "licensed-pack-source-selection-pending");
  const elementSlots = [...new Set(elementManifest.families.flatMap(
    family => Object.values(family.assets),
  ))].sort();
  assert.equal(elementSlots.length, 44, "production element manifest must declare all 44 direct sprite slots");
  const elementStateFiles = elementManifest.families.flatMap(family =>
    Object.entries(family.assets)
      .filter(([state]) => family.artworkStatus?.[state] === "approved")
      .map(([, file]) => file));
  for (const file of elementStateFiles) fileBytes(file);

  const terrainRoot = terrainMode === "v3" ? "assets/sprites/terrain" : null;
  const terrainPackFiles = terrainRoot ? filesUnder(terrainRoot) : [];
  if (terrainRoot) {
    assert.ok(existsSync(`${ROOT}${terrainRoot}`), `declared terrain pack is missing: ${terrainRoot}`);
    assert.ok(terrainPackFiles.includes(`${terrainRoot}/catalog.json`));
  }
  return {
    structuralSlots,
    structuralStateFiles,
    elementSlots,
    elementStateFiles,
    terrainPackFiles,
    files: [...new Set([
      structuralManifestPath,
      elementManifestPath,
      ...structuralStateFiles,
      ...elementStateFiles,
      ...terrainPackFiles,
    ])].sort(),
  };
}

function forbiddenCheckpointPath(relativePath, terrainMode) {
  if (/(^|\/)review\//.test(relativePath)) return true;
  if (relativePath.startsWith("assets/scenarios/staging/")) return true;
  if (relativePath.startsWith("assets/sprites/staging/")) return true;
  if (PROJECT_LICENSE_FILES.includes(relativePath)) return true;
  if (/(^|\/)(?:screenshots?|captures?|sources?|source-masters?|source-archive|source-originals)(\/|$)/i.test(relativePath)) return true;
  return /(?:screenshot|contact[-_ ]?sheet|browser-evidence)/i.test(posix.basename(relativePath));
}

function runtimeLocalOnlyReferences(runtimeSourceFiles, terrainMode) {
  const violations = [];
  for (const relativePath of runtimeSourceFiles) {
    if (!/\.(?:css|html|js|mjs)$/.test(relativePath)) continue;
    const source = readFileSync(`${ROOT}${relativePath}`, "utf8");
    if (/review\//.test(source)) {
      violations.push(`${relativePath}:review/`);
    }
    if (/assets\/scenarios\/staging\//.test(source)) {
      violations.push(`${relativePath}:assets/scenarios/staging/`);
    }
    for (const pattern of [
      /(?:^|["'`./])(?:screenshots?|captures?|contact[-_ ]?sheets?|browser-evidence)(?:\/|\\|["'`])/gim,
      /(?:^|["'`./])(?:sources?|source-masters?|source-archive|source-originals)(?:\/|\\|["'`])/gim,
    ]) {
      for (const match of source.matchAll(pattern)) {
        violations.push(`${relativePath}:${match[0].trim()}`);
      }
    }
    for (const match of source.matchAll(/assets\/sprites\/staging\/[A-Za-z0-9._/-]*/g)) {
      violations.push(`${relativePath}:${match[0]}`);
    }
  }
  return [...new Set(violations)].sort();
}

function packageScriptTargets() {
  const packageDocument = JSON.parse(readFileSync(`${ROOT}package.json`, "utf8"));
  const targets = [];
  for (const [name, command] of Object.entries(packageDocument.scripts || {})) {
    const match = command.match(/\bnode\s+(scripts\/[A-Za-z0-9._/-]+)/);
    if (match) targets.push({ name, path: match[1] });
  }
  return targets;
}

function gitPathList(argumentsList) {
  const result = spawnSync("git", argumentsList, {
    cwd: ROOT,
    encoding: "buffer",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) return null;
  return result.stdout.toString("utf8").split("\0").filter(Boolean).sort();
}

function localMaterialCategory(relativePath) {
  if (/(^|\/)(?:sources?|source-masters?|source-archive|source-originals)(\/|$)/i.test(relativePath)) return "sourceMasters";
  if (/(?:screenshot|contact[-_ ]?sheet|browser-evidence)/i.test(relativePath)) return "generatedEvidence";
  if (/(^|\/)(?:node_modules|coverage|__pycache__)(\/|$)|\.DS_Store$|\.log$/i.test(relativePath)) return "cacheOrToolOutput";
  if (/(^|\/)review\//.test(relativePath)) return "review";
  if (relativePath.startsWith("assets/scenarios/staging/")) return "scenarioStaging";
  if (relativePath.startsWith("assets/sprites/staging/")) return "spriteStaging";
  if (PROJECT_LICENSE_FILES.includes(relativePath)) return "projectLicense";
  return "other";
}

function categoryCounts(paths) {
  const counts = {};
  for (const relativePath of paths) {
    const category = localMaterialCategory(relativePath);
    counts[category] = (counts[category] || 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

export function auditLocalCheckpointMaterial(checkpointPaths = []) {
  const ignored = gitPathList(["ls-files", "--others", "--ignored", "--exclude-standard", "-z"]);
  const untracked = gitPathList(["ls-files", "--others", "--exclude-standard", "-z"]);
  if (!ignored || !untracked) return { available: false };
  const planned = new Set(checkpointPaths);
  const plannedUntracked = untracked.filter(path => planned.has(path));
  const localOnlyUntracked = untracked.filter(path => !planned.has(path));
  return {
    available: true,
    ignoredFiles: ignored.length,
    ignoredCategories: categoryCounts(ignored),
    visibleUntrackedFiles: untracked.length,
    plannedUntrackedFiles: plannedUntracked.length,
    localOnlyVisibleFiles: localOnlyUntracked.length,
    localOnlyVisibleCategories: categoryCounts(localOnlyUntracked),
    localOnlyVisibleSample: localOnlyUntracked.slice(0, 20),
  };
}

export function buildPublicCheckpointPlan(report) {
  assert.equal(report?.schemaVersion, 1, "runtime manifest schema is unsupported");
  assert.ok(["procedural", "v3"].includes(report.terrainMode), "runtime manifest has no valid terrain mode");
  assert.ok(Array.isArray(report.paths) && report.paths.length > 0, "runtime manifest contains no paths");
  assert.equal(new Set(report.paths).size, report.paths.length, "runtime manifest paths must be unique");

  const runtimeFiles = [...new Set(report.paths.map(runtimePathToFile))].sort();
  for (const file of runtimeFiles) fileBytes(file);
  const reviewFiles = runtimeFiles.filter(file => file.startsWith("review/"));
  const stagingFiles = runtimeFiles.filter(file => file.startsWith("assets/sprites/staging/"));
  const scenarioStagingFiles = runtimeFiles.filter(file => file.startsWith("assets/scenarios/staging/"));
  assert.deepEqual(reviewFiles, [], "production runtime closure includes review files");
  assert.deepEqual(scenarioStagingFiles, [], "production runtime closure includes scenario staging files");

  assert.deepEqual(stagingFiles, [], "public checkpoint may not contain staging files");
  if (report.terrainMode === "v3") {
    assert.ok(
      runtimeFiles.some(file => file.startsWith("assets/sprites/terrain/")),
      "v3 public checkpoint did not observe the production terrain pack",
    );
  } else {
    assert.deepEqual(
      runtimeFiles.filter(file => file.startsWith("assets/sprites/terrain/")),
      [],
      "procedural checkpoint unexpectedly observed pending production terrain art",
    );
  }

  for (const relativePath of PROJECT_LICENSE_FILES) {
    assert.equal(existsSync(`${ROOT}${relativePath}`), false, `project-level ${relativePath} is outside the approved boundary`);
  }

  const documentationFiles = documentationClosure(DOCUMENTATION_SEEDS);
  const productionDataFiles = [
    ...filesUnder("assets/data").filter(file =>
      PASSIVE_LOCAL_DATA_ROOTS.every(root => !file.startsWith(root))),
    "assets/scenarios/catalog.json",
    ...filesUnder("assets/scenarios/contracts"),
  ].sort();
  const fontFiles = filesUnder("assets/fonts");
  const sourceSeeds = [
    ...CORE_WEB_FILES,
    ...RELEASE_VERIFIER_FILES,
    ...PRODUCTION_TEST_FILES,
    ...CHECKPOINT_TEST_FILES,
  ];
  const sourceClosure = localModuleClosure(sourceSeeds);
  const maintenanceFiles = [...new Set([
    ".gitignore",
    "package.json",
    ...documentationFiles,
    ...sourceClosure,
    ...productionDataFiles,
    ...fontFiles,
    ...PRODUCTION_ASSET_CATALOGS,
  ])].sort();
  for (const file of maintenanceFiles) fileBytes(file);

  const declaredAssets = declaredProductionAssets(report.terrainMode);
  const checkpointPaths = [...new Set([
    ...runtimeFiles,
    ...declaredAssets.files,
    ...maintenanceFiles,
  ])].sort();
  const forbiddenCheckpointFiles = checkpointPaths.filter(
    file => forbiddenCheckpointPath(file, report.terrainMode),
  );
  assert.deepEqual(forbiddenCheckpointFiles, [], "checkpoint plan contains local-only material");
  assert.ok(checkpointPaths.includes("assets/fonts/NUNITO-LICENSE.txt"), "Nunito license notice is missing");

  const runtimeSourceFiles = [...new Set([
    ...runtimeFiles.filter(file => /\.(?:css|html|js|mjs)$/.test(file)),
    ...sourceClosure.filter(file => CORE_WEB_FILES.includes(file) || file.startsWith("src/")),
  ])].sort();
  const localOnlyRuntimeReferences = runtimeLocalOnlyReferences(runtimeSourceFiles, report.terrainMode);
  const localOnlyPackageScriptTargets = packageScriptTargets()
    .filter(target => !checkpointPaths.includes(target.path))
    .map(target => `${target.name}:${target.path}`)
    .sort();
  const runtimeBytes = runtimeFiles.reduce((total, file) => total + fileBytes(file), 0);
  const checkpointBytes = checkpointPaths.reduce((total, file) => total + fileBytes(file), 0);

  return {
    schemaVersion: 2,
    terrainMode: report.terrainMode,
    releaseReady: report.terrainMode === "v3"
      && declaredAssets.structuralSlots.length === declaredAssets.structuralStateFiles.length
      && declaredAssets.elementSlots.length === declaredAssets.elementStateFiles.length
      && declaredAssets.terrainPackFiles.length > 0
      && stagingFiles.length === 0
      && localOnlyRuntimeReferences.length === 0
      && localOnlyPackageScriptTargets.length === 0,
    runtimeFiles: runtimeFiles.length,
    runtimeBytes,
    runtimeSourceFiles: runtimeSourceFiles.length,
    declaredAssetFiles: declaredAssets.files.length,
    structuralStateFiles: declaredAssets.structuralStateFiles.length,
    structuralSlots: declaredAssets.structuralSlots.length,
    elementStateFiles: declaredAssets.elementStateFiles.length,
    elementSlots: declaredAssets.elementSlots.length,
    terrainPackFiles: declaredAssets.terrainPackFiles.length,
    productionDataFiles: productionDataFiles.length,
    fontFiles: fontFiles.length,
    documentationFiles: documentationFiles.length,
    productionTestFiles: PRODUCTION_TEST_FILES.length,
    checkpointTestFiles: CHECKPOINT_TEST_FILES.length,
    releaseVerifierFiles: RELEASE_VERIFIER_FILES.length,
    maintenanceFiles: maintenanceFiles.length,
    checkpointFiles: checkpointPaths.length,
    checkpointBytes,
    reviewFiles: reviewFiles.length,
    spriteStagingFiles: stagingFiles.length,
    scenarioStagingFiles: scenarioStagingFiles.length,
    forbiddenCheckpointFiles: forbiddenCheckpointFiles.length,
    projectLicenseFiles: 0,
    nunitoLicenseRetained: true,
    localOnlyRuntimeReferences,
    localOnlyPackageScriptTargets,
    checkpointPaths,
  };
}

function parseArguments(argumentsList) {
  if (!argumentsList.length) return DEFAULT_REPORT;
  assert.equal(argumentsList.length, 2, "usage: verify-public-checkpoint-plan.mjs --runtime-report <path>");
  assert.equal(argumentsList[0], "--runtime-report");
  return resolve(argumentsList[1]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const reportPath = parseArguments(process.argv.slice(2));
  assert.ok(existsSync(reportPath), `runtime manifest is missing: ${reportPath}`);
  const plan = buildPublicCheckpointPlan(JSON.parse(readFileSync(reportPath, "utf8")));
  const audit = auditLocalCheckpointMaterial(plan.checkpointPaths);
  const { checkpointPaths, ...summary } = plan;
  console.log(JSON.stringify({ runtimeManifest: reportPath, ...summary, localMaterialAudit: audit }, null, 2));
  if (!plan.releaseReady) {
    const blockers = [];
    if (plan.localOnlyRuntimeReferences.length) blockers.push("resolve reported local-only runtime links");
    if (plan.localOnlyPackageScriptTargets.length) blockers.push("remove package commands whose targets are excluded");
    if (plan.terrainMode !== "v3" || plan.spriteStagingFiles.length) blockers.push("complete the approved v3 terrain cutover");
    console.log(`Checkpoint remains transitional: ${blockers.join("; ")} before publishing.`);
  }
}
