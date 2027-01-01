import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBroadcastCamera,
  getGraphicsTierConfig,
  getPlayerAppearanceVariant,
} from './graphicsTiers';

test('graphics quality tiers expose progressive low -> medium -> high -> ultra budgets', () => {
  const low = getGraphicsTierConfig('low');
  const med = getGraphicsTierConfig('medium');
  const high = getGraphicsTierConfig('high');
  const ultra = getGraphicsTierConfig('ultra');

  assert.equal(low.shadowsEnabled, false);
  assert.equal(med.shadowsEnabled, true);
  assert.ok(high.shadowMapSize >= med.shadowMapSize);
  assert.ok(ultra.crowdAnimatedCount > high.crowdAnimatedCount);
  assert.ok(high.crowdAnimatedCount > med.crowdAnimatedCount);
  assert.ok(ultra.maxPixelRatio >= high.maxPixelRatio);
  assert.equal(ultra.turfWearMarks, true);
  assert.equal(ultra.lightBeamsEnabled, true);
  assert.equal(ultra.netRippleEnabled, true);
  assert.equal(low.lightBeamsEnabled, false);
});

test('player appearance preserves Real Madrid #9 reference and diversifies squad hairstyles', () => {
  const mbappe = getPlayerAppearanceVariant('Kylian Mbappé', 9, 'real-madrid');
  assert.equal(mbappe.hairstyle, 'buzzcut');
  assert.equal(mbappe.bootVariant, 'hero');

  const styles = new Set<string>();
  for (let i = 1; i <= 22; i++) {
    const v = getPlayerAppearanceVariant(`Player ${i}`, i, 'arsenal');
    styles.add(v.hairstyle);
  }
  assert.ok(styles.size >= 4, `Expected at least 4 distinct hairstyles across squad, got ${styles.size}`);
});

test('broadcast TV camera zooms in smoothly near penalty box and leads toward fast ball velocity', () => {
  const mid = computeBroadcastCamera(0, 0.22, 0, 0, 0, 52.5);
  const box = computeBroadcastCamera(0, 0.22, 46, 0, 12, 52.5);

  assert.ok(box.fov < mid.fov, 'Camera FOV should tighten in penalty box');
  assert.ok(box.posY < mid.posY, 'Camera should dip slightly lower near goal box');
  assert.ok(box.posX > mid.posX, 'Camera should move closer to pitch near goal box');
  assert.ok(box.targetZ > 46, 'Target should lead ahead of fast ball motion');
});
