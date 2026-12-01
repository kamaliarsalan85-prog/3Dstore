import type { Garment3DSpec, Product } from '../types/domain';

export type OutfitSlot = 'outerwear' | 'top' | 'bottom' | 'footwear';

export type OutfitSelection = Partial<Record<OutfitSlot, Product>>;

export function normalizeOutfitSlot(slot: Garment3DSpec['style'] | Garment3DSpec['slot']): OutfitSlot {
  if (slot === 'outerwear' || slot === 'top' || slot === 'bottom' || slot === 'footwear') {
    return slot;
  }
  return 'top';
}

export function equipProductInOutfit(
  current: OutfitSelection,
  product: Product,
  overrideColorHex?: string,
): OutfitSelection {
  const slot = normalizeOutfitSlot(product.garment3d.slot);
  const nextProduct: Product = overrideColorHex
    ? {
        ...product,
        garment3d: {
          ...product.garment3d,
          baseColorHex: overrideColorHex,
        },
      }
    : product;
  return {
    ...current,
    [slot]: nextProduct,
  };
}

export function clearOutfitSlot(current: OutfitSelection, slot: OutfitSlot): OutfitSelection {
  const next = { ...current };
  delete next[slot];
  return next;
}

export function serializeEquippedIds(outfit: OutfitSelection): string[] {
  const slots: OutfitSlot[] = ['outerwear', 'top', 'bottom', 'footwear'];
  const ids: string[] = [];
  for (const s of slots) {
    const prod = outfit[s];
    if (prod?.id) ids.push(prod.id);
  }
  return ids;
}

export function resolveEquippedProducts(
  productIds: string[] | undefined,
  productsById: Record<string, Product>,
): Product[] {
  if (!Array.isArray(productIds) || productIds.length === 0) return [];
  const seenSlots = new Set<OutfitSlot>();
  const resolved: Product[] = [];
  for (const id of productIds) {
    const prod = productsById[id];
    if (!prod) continue;
    const slot = normalizeOutfitSlot(prod.garment3d.slot);
    if (!seenSlots.has(slot)) {
      seenSlots.add(slot);
      resolved.push(prod);
    }
  }
  return resolved;
}

export function buildOutfitFromIds(
  productIds: string[] | undefined,
  productsById: Record<string, Product>,
): OutfitSelection {
  const outfit: OutfitSelection = {};
  for (const prod of resolveEquippedProducts(productIds, productsById)) {
    outfit[normalizeOutfitSlot(prod.garment3d.slot)] = prod;
  }
  return outfit;
}

export interface StudioCameraFraming {
  cameraPos: [number, number, number];
  targetPos: [number, number, number];
}

/**
 * Returns optimal studio camera position & look-at target for a single garment card snapshot
 * so outerwear/tops frame upper bust, bottoms frame waist-to-ankle, and footwear zooms on boots/sneakers.
 */
export function getGarmentCameraFraming(slot: Garment3DSpec['slot']): StudioCameraFraming {
  switch (slot) {
    case 'footwear':
      return { cameraPos: [0.56, 0.22, 0.64], targetPos: [0, 0.08, 0.03] };
    case 'bottom':
      return { cameraPos: [0.34, 0.56, 1.88], targetPos: [0, 0.48, 0] };
    case 'outerwear':
      return { cameraPos: [0.34, 1.05, 2.32], targetPos: [0, 0.94, 0] };
    case 'top':
    case 'accessory':
    default:
      return { cameraPos: [0.30, 1.15, 2.02], targetPos: [0, 1.10, 0] };
  }
}
