import test from "node:test";
import assert from "node:assert/strict";
import {
  bridgeLeafSceneY,
  bridgeOpenness,
  isometricSpriteFlipForVelocity,
  scheduledTraffic,
  TRAFFIC_CYCLE_MS,
  TRAFFIC_ROUTE_BOUNDS,
  travelDirectionForVelocity,
} from "../src/traffic.js";
import { movingItems } from "../src/renderer.js";

test("bridge opens for the boat while the crossing truck waits at its gate", () => {
  const traffic = scheduledTraffic(6750);
  assert.equal(bridgeOpenness(6750), 1);
  assert.ok(traffic.boatY > 8.6 && traffic.boatY < 11.4);
  assert.equal(traffic.truckX, 8.1);
  assert.ok(traffic.carY > 7 && traffic.carY < 8);
  const roadRow = 10;
  const riverColumns = [9, 10];
  const truckDepth = traffic.truckX + roadRow - 0.07;
  const farLeafDepth = riverColumns[0]
    + bridgeLeafSceneY(riverColumns[0], roadRow, riverColumns);
  const boatDepth = 9.55 + traffic.boatY;
  const nearLeafDepth = riverColumns[1]
    + bridgeLeafSceneY(riverColumns[1], roadRow, riverColumns);
  assert.ok(truckDepth < farLeafDepth, "waiting truck must remain behind the far bridge leaf");
  assert.ok(farLeafDepth < boatDepth, "channel boat must pass in front of the far bridge leaf");
  assert.ok(boatDepth < nearLeafDepth, "channel boat must pass behind the near bridge leaf");
});

test("road traffic crosses only after the bridge closes", () => {
  assert.equal(bridgeOpenness(10000), 0);
  const truckCrossing = scheduledTraffic(10000);
  assert.ok(truckCrossing.truckX > 8.1);
  assert.equal(truckCrossing.bridgeOpenness, 0);
});

test("traffic enters and exits on Riverbend's edge tiles", () => {
  assert.deepEqual(TRAFFIC_ROUTE_BOUNDS, { entry: 0.4, exit: 19.6 });
  assert.deepEqual(
    (({ truckX, carY, boatY }) => ({ truckX, carY, boatY }))(scheduledTraffic(0)),
    { truckX: 0.4, carY: 0.4, boatY: 0.4 },
  );
  for (let time = 0; time < TRAFFIC_CYCLE_MS; time += 100) {
    const traffic = scheduledTraffic(time);
    for (const coordinate of [traffic.truckX, traffic.carY, traffic.boatY]) {
      assert.ok(coordinate >= TRAFFIC_ROUTE_BOUNDS.entry);
      assert.ok(coordinate <= TRAFFIC_ROUTE_BOUNDS.exit);
    }
  }
});

test("every moving vehicle has a supported sprite-facing direction", () => {
  const traffic = scheduledTraffic(13000);
  assert.equal(travelDirectionForVelocity(traffic.velocities.truck), "east");
  assert.equal(travelDirectionForVelocity(traffic.velocities.car), "south");
  assert.equal(travelDirectionForVelocity(traffic.velocities.boat), "south");
  assert.equal(isometricSpriteFlipForVelocity(traffic.velocities.truck), false);
  assert.equal(isometricSpriteFlipForVelocity(traffic.velocities.car), true);
  assert.equal(isometricSpriteFlipForVelocity(traffic.velocities.boat), true);
  assert.equal(isometricSpriteFlipForVelocity({ dx: 0, dy: 0 }), null);
  assert.equal(travelDirectionForVelocity({ dx: -1, dy: 0 }), "west");
  assert.equal(travelDirectionForVelocity({ dx: 0, dy: -1 }), "north");
  assert.equal(travelDirectionForVelocity({ dx: 0, dy: 0 }, "east"), "east");
  assert.throws(() => travelDirectionForVelocity({ dx: 1, dy: 1 }), /cardinal grid axis/);
});

test("Riverbend movers face along their routes while moving and while waiting", () => {
  for (const time of [4500, 13000]) {
    const directions = Object.fromEntries(movingItems(time).map(item => [item.family, item.direction]));
    assert.deepEqual(directions, {
      "municipal-truck": "east",
      "passenger-car": "south",
      tractor: "east",
      "river-boat": "south",
    });
  }
});
