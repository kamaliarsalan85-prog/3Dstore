import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_PRODUCTS } from '../data/seedCatalog';
import {
  buildOutfitFromIds,
  clearOutfitSlot,
  equipProductInOutfit,
  getGarmentCameraFraming,
  resolveEquippedProducts,
  serializeEquippedIds,
} from './outfit';

const productsById = Object.fromEntries(SEED_PRODUCTS.map((p) => [p.id, p]));

test('equipProductInOutfit places items into their slot and applies optional color override', () => {
  const haori = SEED_PRODUCTS.find((p) => p.id === 'prod-haori-crimson-dragon')!;
  const tee = SEED_PRODUCTS.find((p) => p.id === 'prod-tee-ukiyo-ivory')!;

  let outfit = equipProductInOutfit({}, haori, '#1F2937');
  assert.equal(outfit.outerwear?.id, haori.id);
  assert.equal(outfit.outerwear?.garment3d.baseColorHex, '#1F2937');

  outfit = equipProductInOutfit(outfit, tee);
  assert.equal(outfit.top?.id, tee.id);
  assert.equal(outfit.outerwear?.id, haori.id);

  outfit = clearOutfitSlot(outfit, 'outerwear');
  assert.equal(outfit.outerwear, undefined);
  assert.equal(outfit.top?.id, tee.id);
});

test('serializeEquippedIds and resolveEquippedProducts round-trip cleanly and deduplicate slots', () => {
  const haori = SEED_PRODUCTS.find((p) => p.id === 'prod-haori-crimson-dragon')!;
  const coat = SEED_PRODUCTS.find((p) => p.id === 'prod-overcoat-charcoal')!;
  const cargo = SEED_PRODUCTS.find((p) => p.id === 'prod-cargo-tactical-black')!;

  const outfit = equipProductInOutfit(equipProductInOutfit({}, haori), cargo);
  const ids = serializeEquippedIds(outfit);
  assert.deepEqual(ids, [haori.id, cargo.id]);

  // Duplicate slot in ID list keeps first matching outerwear
  const resolved = resolveEquippedProducts([haori.id, coat.id, cargo.id, 'missing-id'], productsById);
  assert.equal(resolved.length, 2);
  assert.equal(resolved[0].id, haori.id);
  assert.equal(resolved[1].id, cargo.id);

  const rebuilt = buildOutfitFromIds(ids, productsById);
  assert.equal(rebuilt.outerwear?.id, haori.id);
  assert.equal(rebuilt.bottom?.id, cargo.id);
});

test('getGarmentCameraFraming focuses footwear close-up and tops/outerwear upper torso', () => {
  const bootCam = getGarmentCameraFraming('footwear');
  const topCam = getGarmentCameraFraming('top');
  const bottomCam = getGarmentCameraFraming('bottom');

  assert.ok(bootCam.targetPos[1] < bottomCam.targetPos[1]);
  assert.ok(bottomCam.targetPos[1] < topCam.targetPos[1]);
  assert.ok(bootCam.cameraPos[2] < topCam.cameraPos[2]);
});
