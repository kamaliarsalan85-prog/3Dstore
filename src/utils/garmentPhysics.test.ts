import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_PRODUCTS } from '../data/seedCatalog.ts';
import {
  buildProductAssetManifestEntry,
  getProductVariantStock,
  inferFabricMaterialClass,
  solveRackGarmentSway,
  type RackGarmentSwayState,
} from './garmentPhysics.ts';

test('Every catalog product maps to a realistic 3D asset manifest entry and fabric class', () => {
  assert.ok(SEED_PRODUCTS.length >= 10, 'Expected full seed product catalog');
  for (const prod of SEED_PRODUCTS) {
    const entry = buildProductAssetManifestEntry(prod);
    assert.equal(entry.productId, prod.id);
    assert.ok(entry.drapeLengthM >= 0.6 && entry.drapeLengthM <= 1.0);
    assert.ok(entry.swayStiffness > 0);
    assert.ok(entry.swayDamping > 0);
    if (prod.garment3d.slot === 'bottom') {
      assert.equal(entry.hangerType, 'walnut_trouser_bar');
    }
    if (prod.garment3d.slot === 'footwear') {
      assert.equal(entry.vitrinePresentation, 'footwear_pair');
    } else if (prod.id === 'prod-belt-bronze-buckle') {
      assert.equal(entry.vitrinePresentation, 'coiled_belt');
    }
  }
});

test('inferFabricMaterialClass differentiates textiles accurately across all categories', () => {
  const byId = Object.fromEntries(SEED_PRODUCTS.map((p) => [p.id, p]));
  assert.equal(inferFabricMaterialClass(byId['prod-haori-crimson-dragon']), 'silk_jacquard');
  assert.equal(inferFabricMaterialClass(byId['prod-leather-espresso']), 'leather');
  assert.equal(inferFabricMaterialClass(byId['prod-chelsea-boots']), 'suede');
  assert.equal(inferFabricMaterialClass(byId['prod-jeans-raw-selvedge']), 'denim');
  assert.equal(inferFabricMaterialClass(byId['prod-hoodie-neo-tokyo']), 'fleece');
  assert.equal(inferFabricMaterialClass(byId['prod-cashmere-sand']), 'knitwear');
  assert.equal(inferFabricMaterialClass(byId['prod-overcoat-charcoal']), 'wool');
  assert.equal(inferFabricMaterialClass(byId['prod-tee-ukiyo-ivory']), 'jersey');
  assert.equal(inferFabricMaterialClass(byId['prod-shirt-poplin-ivory']), 'cotton');
});

test('solveRackGarmentSway reacts smoothly to proximity impulse and damps back without instability', () => {
  let state: RackGarmentSwayState = {
    angle: 0,
    angularVelocity: 0,
    twist: 0,
    twistVelocity: 0,
    phase: 0,
  };

  // Apply shopper pass-by impulse
  state = solveRackGarmentSway({
    state,
    dt: 0.016,
    timeSec: 1.0,
    stiffness: 18,
    damping: 4.4,
    impulse: 1.2,
    ambientBreezeAmp: 0,
  });
  assert.ok(state.angle > 0, 'Impulse moves hanging garment outward');
  const peakAngle = state.angle;

  // Simulate 2.5 seconds of free damped settling
  let maxObservedAngle = peakAngle;
  for (let i = 0; i < 150; i++) {
    state = solveRackGarmentSway({
      state,
      dt: 0.016,
      timeSec: 1.0 + i * 0.016,
      stiffness: 18,
      damping: 4.4,
      impulse: 0,
      ambientBreezeAmp: 0,
    });
    maxObservedAngle = Math.max(maxObservedAngle, Math.abs(state.angle));
    assert.ok(Math.abs(state.angle) <= 0.24001);
    assert.ok(Math.abs(state.twist) <= 0.14001);
  }
  assert.ok(maxObservedAngle > peakAngle, 'Momentum carries briefly past initial frame');
  assert.ok(Math.abs(state.angle) < 0.02, `Expected damped settle near 0, got ${state.angle}`);
});

test('getProductVariantStock resolves exact size and color stock', () => {
  const overcoat = SEED_PRODUCTS.find((p) => p.id === 'prod-overcoat-charcoal')!;
  const s = getProductVariantStock(overcoat, 'L', 'charcoal');
  assert.equal(s.variantStock, 8);
  assert.equal(s.totalStock, 29);
  assert.equal(s.inStock, true);

  const camelM = getProductVariantStock(overcoat, 'M', 'camel');
  assert.equal(camelM.variantStock, 4);
  assert.equal(camelM.inStock, true);
});
