#!/usr/bin/env python3
"""Compile owner-approved sprite registrations into the runtime asset manifest."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CATALOG_PATH = ROOT / "assets/data/sprite-catalog.json"
STRUCTURES_PATH = ROOT / "assets/data/structural-assets.json"
ELEMENTS_PATH = ROOT / "assets/data/element-assets.json"
TOPOLOGY_PATH = ROOT / "assets/data/ecological-topology-contract.json"
OUTPUT_PATH = ROOT / "assets/data/runtime-assets.json"

STATE_REUSE = {
    "structure.waterworks": {
        "contaminated-intake": "baseline",
        "offline": "baseline",
    },
    "structure.wind-turbine": {"offline": "baseline"},
}

# The owner explicitly retired the gas-combined-cycle art family because the
# game already has enough power-plant art. Riverbend keeps its gameplay model
# while using the approved coal plant visual states.
FAMILY_SUBSTITUTIONS = {
    "structure.gas-combined-cycle": {
        "familyId": "structure.coal-steam-plant",
        "states": {
            "baseline": "baseline",
            "high-emissions-fault": "polluting",
            "offline": "offline",
            "upgraded": "active-retrofit",
        },
    },
}


def load(path: Path):
    with path.open(encoding="utf-8") as source:
        return json.load(source)


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def normalized_record(record: dict) -> dict:
    path = ROOT / record["productionPath"]
    if not path.is_file():
        raise FileNotFoundError(f"Registered runtime asset is missing: {record['productionPath']}")
    actual_digest = digest(path)
    if actual_digest != record["sha256"]:
        raise ValueError(f"Registered runtime asset digest changed: {record['productionPath']}")
    if record.get("alignmentStatus") != "approved":
        raise ValueError(f"Runtime asset lacks approved alignment: {record['productionPath']}")
    normalized = {
        key: record.get(key)
        for key in (
            "visualVariantId",
            "direction",
            "geometryVariantId",
            "cosmeticVariantId",
            "assetRole",
            "productionPath",
            "footprint",
            "offset",
            "anchor",
            "canvas",
            "sha256",
        )
    }
    if record["productionPath"].endswith("/wind-turbine/building_wind_turbine_baseline.png"):
        normalized["sourceRect"] = [0, 0, 140, 342]
        normalized["canvas"] = [140, 342]
        normalized["anchor"] = [91, 341]
    return normalized


def metadata_by_id(document: dict) -> dict:
    return {family["id"]: family for family in document.get("families", [])}


def default_state(kind: str, family_id: str, states: dict, metadata: dict) -> str:
    if kind == "structure":
        requested = metadata.get("fallbackState", "baseline")
    elif kind == "element":
        requested = metadata.get("defaultState", "baseline")
    else:
        requested = metadata.get("firstReviewCondition", "baseline")
    return requested if requested in states else next(iter(states))


def compile_manifest(runtime_enabled: bool) -> dict:
    catalog = load(CATALOG_PATH)
    structure_metadata = metadata_by_id(load(STRUCTURES_PATH))
    element_metadata = metadata_by_id(load(ELEMENTS_PATH))
    topology = load(TOPOLOGY_PATH)
    terrain_metadata = metadata_by_id(topology)
    registered = catalog["registeredAssignments"]["families"]
    families = {}

    for catalog_id in sorted(registered):
        source_family = registered[catalog_id]
        kind, family_id = catalog_id.split(".", 1)
        if kind == "structure":
            metadata = structure_metadata.get(family_id, {})
        elif kind == "element":
            metadata = element_metadata.get(family_id, {})
        elif kind == "terrain":
            metadata = terrain_metadata.get(family_id, {})
        else:
            raise ValueError(f"Unsupported runtime family kind: {kind}")

        states = {
            state: [normalized_record(record) for record in records]
            for state, records in sorted(source_family["states"].items())
        }
        aliases = dict(sorted((metadata.get("aliases") or {}).items()))
        aliases.update(STATE_REUSE.get(catalog_id, {}))
        invalid_aliases = {
            alias: target for alias, target in aliases.items() if target not in states
        }
        if invalid_aliases:
            raise ValueError(f"{catalog_id} has invalid state aliases: {invalid_aliases}")

        family = {
            "kind": kind,
            "familyId": family_id,
            "defaultState": default_state(kind, family_id, states, metadata),
            "stateAliases": dict(sorted(aliases.items())),
            "states": states,
        }
        for key in (
            "category",
            "directions",
            "drawnDirections",
            "travelDirectionMap",
            "operationalLayers",
            "topologyMode",
            "topologyRequestField",
            "topologies",
        ):
            if key in metadata:
                family[key] = metadata[key]
        families[catalog_id] = family

    for source_id, substitution in FAMILY_SUBSTITUTIONS.items():
        target = families.get(substitution["familyId"])
        if not target:
            raise ValueError(f"Family substitution target is unavailable: {substitution['familyId']}")
        missing = [state for state in substitution["states"].values() if state not in target["states"]]
        if missing:
            raise ValueError(f"Family substitution {source_id} targets unavailable states: {missing}")

    return {
        "schemaVersion": 1,
        "status": "runtime-enabled" if runtime_enabled else "runtime-cutover-pending",
        "runtimeEnabled": runtime_enabled,
        "sourceCatalog": "assets/data/sprite-catalog.json",
        "projection": catalog["projection"],
        "tileGeometry": {
            "sourceCanvas": topology["tileGeometry"]["sourceCanvas"],
            "sourceTopDiamond": topology["tileGeometry"]["sourceTopDiamond"],
            "sourceTopOffsetY": topology["tileGeometry"]["sourceTopOffsetY"],
            "sourceTopAnchor": topology["tileGeometry"]["sourceTopAnchor"],
        },
        "familySubstitutions": FAMILY_SUBSTITUTIONS,
        "families": families,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="Fail if the committed manifest differs.")
    parser.add_argument("--enable-runtime", action="store_true", help="Compile the final enabled cutover manifest.")
    args = parser.parse_args()
    rendered = json.dumps(compile_manifest(args.enable_runtime), indent=2, ensure_ascii=False) + "\n"
    if args.check:
        if not OUTPUT_PATH.is_file() or OUTPUT_PATH.read_text(encoding="utf-8") != rendered:
            raise SystemExit("assets/data/runtime-assets.json is stale; rebuild it.")
        return
    OUTPUT_PATH.write_text(rendered, encoding="utf-8")
    print(f"Wrote {OUTPUT_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
