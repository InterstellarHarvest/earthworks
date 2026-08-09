import test from "node:test";
import assert from "node:assert/strict";
import {
  bridgeLeafSceneY,
  bridgeOpenness,
  isometricSpriteFlipForVelocity,
  scheduledTraffic,
} from "../src/traffic.js";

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

test("every moving vehicle has a supported sprite-facing direction", () => {
  const traffic = scheduledTraffic(13000);
  assert.equal(isometricSpriteFlipForVelocity(traffic.velocities.truck), true);
  assert.equal(isometricSpriteFlipForVelocity(traffic.velocities.car), false);
  assert.equal(isometricSpriteFlipForVelocity(traffic.velocities.boat), false);
  assert.equal(isometricSpriteFlipForVelocity({ dx: 0, dy: 0 }), null);
  assert.throws(
    () => isometricSpriteFlipForVelocity({ dx: -1, dy: 0 }),
    /supports only positive-x or positive-y/,
  );
});
