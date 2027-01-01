import assert from 'node:assert/strict';
import test from 'node:test';
import { BONE_NAMES } from './skeletonRig';
import {
  getBoneCountByRegion,
  REAL_HUMAN_BONE_COUNT,
  REAL_HUMAN_BONES_206,
} from './humanSkeleton206';

test('catalog contains exactly 206 unique real adult human bones matching anatomical totals', () => {
  assert.equal(REAL_HUMAN_BONE_COUNT, 206);
  assert.equal(REAL_HUMAN_BONES_206.length, 206);

  const ids = new Set<string>();
  const validDrivers = new Set<string>(BONE_NAMES);

  for (const entry of REAL_HUMAN_BONES_206) {
    assert.ok(!ids.has(entry.id), `duplicate bone id: ${entry.id}`);
    ids.add(entry.id);
    assert.ok(entry.spanishName.length > 0, `missing spanishName for ${entry.id}`);
    assert.ok(entry.latinName.length > 0, `missing latinName for ${entry.id}`);
    assert.ok(validDrivers.has(entry.driverBone), `invalid driverBone ${entry.driverBone} for ${entry.id}`);
  }

  const counts = getBoneCountByRegion();
  assert.equal(counts.craneo, 8);
  assert.equal(counts.cara, 14);
  assert.equal(counts.oido, 6);
  assert.equal(counts.cuello, 1);
  assert.equal(counts.columna, 26);
  assert.equal(counts.torax, 25);
  assert.equal(counts.cintura_escapular, 4);
  assert.equal(counts.brazo, 6);
  assert.equal(counts.mano, 54);
  assert.equal(counts.pelvis, 2);
  assert.equal(counts.pierna, 8);
  assert.equal(counts.pie, 52);

  const sum = Object.values(counts).reduce((a, b) => a + b, 0);
  assert.equal(sum, 206);
});
