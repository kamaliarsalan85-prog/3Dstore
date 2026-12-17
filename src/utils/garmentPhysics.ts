import type { Garment3DSpec, Product } from '../types/domain';

export type FabricMaterialClass =
  | 'wool'
  | 'cotton'
  | 'jersey'
  | 'fleece'
  | 'knitwear'
  | 'denim'
  | 'leather'
  | 'suede'
  | 'silk_jacquard';

export type HangingGarmentCategory =
  | 'tshirt'
  | 'oversized_tshirt'
  | 'hoodie'
  | 'shirt'
  | 'polo'
  | 'knitwear'
  | 'jacket'
  | 'coat'
  | 'haori'
  | 'trousers'
  | 'cargo'
  | 'jeans';

export type DisplayPresentationType =
  | 'hanging_garment'
  | 'folded_stack'
  | 'footwear_pair'
  | 'coiled_belt'
  | 'accessory_valet';

export interface Product3DAssetEntry {
  productId: string;
  slot: Garment3DSpec['slot'];
  style: Garment3DSpec['style'];
  hangingCategory: HangingGarmentCategory;
  fabricClass: FabricMaterialClass;
  hangerType: 'walnut_bronze' | 'matte_bronze' | 'walnut_trouser_bar';
  vitrinePresentation: DisplayPresentationType;
  surfaceFoldDepthCm: number;
  drapeLengthM: number;
  swayStiffness: number;
  swayDamping: number;
}

export interface RackGarmentSwayState {
  angle: number;
  angularVelocity: number;
  twist: number;
  twistVelocity: number;
  phase: number;
}

export interface RackSwayStepInput {
  state: RackGarmentSwayState;
  dt: number;
  timeSec: number;
  stiffness: number;
  damping: number;
  impulse?: number;
  ambientBreezeAmp?: number;
}

/**
 * Classifies a catalog product into a physically calibrated textile shader profile.
 */
export function inferFabricMaterialClass(
  product?: Pick<Product, 'id' | 'categorySlug' | 'fabricFa' | 'garment3d'>,
): FabricMaterialClass {
  if (!product) return 'cotton';
  const style = product.garment3d.style;
  const fabric = product.fabricFa || '';
  const id = product.id || '';

  if (style === 'haori' || fabric.includes('ابریشم') || fabric.includes('ژاکارد')) {
    return 'silk_jacquard';
  }
  if (style === 'leather_jacket' || (style !== 'boots' && fabric.includes('چرم'))) {
    return 'leather';
  }
  if (style === 'boots' || fabric.includes('جیر')) {
    return id === 'prod-chelsea-boots' || fabric.includes('جیر') ? 'suede' : 'leather';
  }
  if (style === 'jeans' || fabric.includes('دنیم')) {
    return 'denim';
  }
  if (style === 'hoodie' || id.includes('hoodie') || fabric.includes('۵۲۰ گرم') || fabric.includes('۴۸۰ گرم')) {
    return 'fleece';
  }
  if (style === 'knit') {
    return 'knitwear';
  }
  if (style === 'overcoat' || style === 'blazer' || style === 'trousers' || fabric.includes('پشم') || fabric.includes('مرینوس')) {
    return 'wool';
  }
  if (style === 'tshirt') {
    return 'jersey';
  }
  if (style === 'polo' || style === 'shirt' || style === 'cargo') {
    return 'cotton';
  }
  return 'cotton';
}

/**
 * Maps each product style & sizing cues to a distinct multi-part 3D garment archetype.
 */
export function inferHangingCategory(product: Product): HangingGarmentCategory {
  const style = product.garment3d.style;
  if (style === 'hoodie' || product.id.includes('hoodie')) return 'hoodie';
  if (style === 'overcoat') return 'coat';
  if (style === 'blazer') return 'jacket';
  if (style === 'leather_jacket') return 'jacket';
  if (style === 'haori') return 'haori';
  if (style === 'shirt') return 'shirt';
  if (style === 'polo') return 'polo';
  if (style === 'knit') return 'knitwear';
  if (style === 'cargo') return 'cargo';
  if (style === 'jeans') return 'jeans';
  if (style === 'trousers') return 'trousers';
  if (style === 'tshirt') {
    return product.nameFa.includes('اورسایز') || product.descriptionFa.includes('باکسی')
      ? 'oversized_tshirt'
      : 'tshirt';
  }
  return 'shirt';
}

/**
 * Canonical 3D Asset Manifest mapping catalog products to physically based fabrics,
 * hanger hardware, display presentations, and pendulum cloth dynamics.
 */
export function buildProductAssetManifestEntry(product: Product): Product3DAssetEntry {
  const fabricClass = inferFabricMaterialClass(product);
  const hangingCategory = inferHangingCategory(product);
  const isBottom = product.garment3d.slot === 'bottom';
  const isAccessory = product.garment3d.slot === 'accessory';
  const isFootwear = product.garment3d.slot === 'footwear';

  const vitrinePresentation: DisplayPresentationType = isFootwear
    ? 'footwear_pair'
    : isAccessory && (product.id.includes('belt') || product.nameFa.includes('کمربند'))
      ? 'coiled_belt'
      : isAccessory
        ? 'accessory_valet'
        : 'folded_stack';

  const drapeLengthMap: Record<HangingGarmentCategory, number> = {
    tshirt: 0.68,
    oversized_tshirt: 0.72,
    hoodie: 0.73,
    shirt: 0.72,
    polo: 0.69,
    knitwear: 0.70,
    jacket: 0.72,
    coat: 0.96,
    haori: 0.88,
    trousers: 0.62,
    cargo: 0.64,
    jeans: 0.63,
  };

  // Heavier wool/leather garments sway slower with higher inertia than lightweight jersey/poplin
  const weightFactor =
    fabricClass === 'leather' || fabricClass === 'wool' || fabricClass === 'denim'
      ? 0.85
      : fabricClass === 'fleece' || fabricClass === 'knitwear'
        ? 0.95
        : 1.15;

  return {
    productId: product.id,
    slot: product.garment3d.slot,
    style: product.garment3d.style,
    hangingCategory,
    fabricClass,
    hangerType: isBottom
      ? 'walnut_trouser_bar'
      : fabricClass === 'wool' || fabricClass === 'leather' || fabricClass === 'silk_jacquard'
        ? 'walnut_bronze'
        : 'matte_bronze',
    vitrinePresentation,
    surfaceFoldDepthCm:
      fabricClass === 'wool' || fabricClass === 'fleece' ? 2.2 : fabricClass === 'silk_jacquard' ? 1.8 : 1.3,
    drapeLengthM: drapeLengthMap[hangingCategory],
    swayStiffness: 18.0 * weightFactor,
    swayDamping: 4.4 / weightFactor,
  };
}

/**
 * Damped harmonic spring solver for natural hanging cloth sway on clothing racks
 * (triggered when a shopper walks near the rack or brushes past an item, plus subtle air circulation).
 */
export function solveRackGarmentSway({
  state,
  dt,
  timeSec,
  stiffness,
  damping,
  impulse = 0,
  ambientBreezeAmp = 0.011,
}: RackSwayStepInput): RackGarmentSwayState {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const breezeTarget = Math.sin(timeSec * 1.15 + state.phase) * ambientBreezeAmp;

  let angVel = state.angularVelocity + impulse;
  const accel = -stiffness * (state.angle - breezeTarget) - damping * angVel;
  angVel += accel * safeDt;
  let angle = state.angle + angVel * safeDt;

  let twistVel = state.twistVelocity + impulse * 0.42;
  const twistTarget = Math.cos(timeSec * 0.88 + state.phase * 1.3) * (ambientBreezeAmp * 0.6);
  const twistAccel = -(stiffness * 0.82) * (state.twist - twistTarget) - (damping * 1.15) * twistVel;
  twistVel += twistAccel * safeDt;
  let twist = state.twist + twistVel * safeDt;

  // Physical clamp so adjacent garments never collide excessively
  const maxAngle = 0.24;
  if (angle > maxAngle) {
    angle = maxAngle;
    angVel = Math.min(0, angVel);
  } else if (angle < -maxAngle) {
    angle = -maxAngle;
    angVel = Math.max(0, angVel);
  }

  const maxTwist = 0.14;
  if (twist > maxTwist) {
    twist = maxTwist;
    twistVel = Math.min(0, twistVel);
  } else if (twist < -maxTwist) {
    twist = -maxTwist;
    twistVel = Math.max(0, twistVel);
  }

  return {
    angle,
    angularVelocity: angVel,
    twist,
    twistVelocity: twistVel,
    phase: state.phase,
  };
}

/**
 * Resolves live available stock for a selected product + size + color combination.
 */
export function getProductVariantStock(
  product: Product,
  size: string,
  colorId: string,
): { variantStock: number; totalStock: number; inStock: boolean } {
  const match =
    product.variants.find((v) => v.size === size && v.colorId === colorId) ||
    product.variants.find((v) => v.size === size) ||
    product.variants.find((v) => v.colorId === colorId);
  const variantStock = match ? match.stock : product.stock;
  return {
    variantStock,
    totalStock: product.stock,
    inStock: variantStock > 0 && product.stock > 0,
  };
}
