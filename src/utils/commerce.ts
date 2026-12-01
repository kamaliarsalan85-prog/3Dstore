import type { CartItem, DiscountCode, Product, ShippingMethod } from '../types/domain';

export function calculateDiscountedUnitPrice(priceToman: number, discountPercent: number): number {
  const safePrice = Math.max(0, Math.round(priceToman));
  const safePct = Math.min(95, Math.max(0, discountPercent));
  if (safePct === 0) return safePrice;
  return Math.round(safePrice * (1 - safePct / 100));
}

export interface CartCalculationInput {
  items: CartItem[];
  productsById: Record<string, Product>;
  discount?: DiscountCode | null;
  shippingMethod?: ShippingMethod | null;
  groupDiscountPercent?: number;
}

export interface CartCalculationResult {
  subtotalToman: number;
  productSavingsToman: number;
  couponDiscountToman: number;
  groupDiscountToman: number;
  shippingToman: number;
  totalToman: number;
  stockErrors: string[];
}

export function calculateServerTotals(input: CartCalculationInput): CartCalculationResult {
  let subtotalToman = 0;
  let productSavingsToman = 0;
  const stockErrors: string[] = [];

  for (const item of input.items) {
    const product = input.productsById[item.productId];
    if (!product || !product.published) {
      stockErrors.push(`محصول ${item.productId} در دسترس نیست.`);
      continue;
    }
    const qty = Math.max(1, Math.floor(item.quantity));
    const variant = product.variants.find(
      (v) => v.size === item.size && v.colorId === item.colorId,
    );
    const available = variant ? variant.stock : product.stock;
    if (qty > available) {
      stockErrors.push(`موجودی «${product.nameFa}» (سایز ${item.size}) کافی نیست (موجود: ${available}).`);
    }

    const basePrice = Math.round(product.priceToman);
    const finalUnit = calculateDiscountedUnitPrice(basePrice, product.discountPercent);
    subtotalToman += finalUnit * qty;
    productSavingsToman += (basePrice - finalUnit) * qty;
  }

  let couponDiscountToman = 0;
  if (input.discount && input.discount.active) {
    const expired = new Date(input.discount.expiresAt).getTime() < Date.now();
    const maxedOut = input.discount.usedCount >= input.discount.maxUsage;
    if (!expired && !maxedOut && subtotalToman >= input.discount.minOrderToman) {
      if (input.discount.type === 'percent') {
        couponDiscountToman = Math.round((subtotalToman * input.discount.value) / 100);
      } else {
        couponDiscountToman = Math.min(subtotalToman, Math.round(input.discount.value));
      }
    }
  }

  const afterCoupon = Math.max(0, subtotalToman - couponDiscountToman);
  const groupPct = Math.min(30, Math.max(0, input.groupDiscountPercent ?? 0));
  const groupDiscountToman = groupPct > 0 ? Math.round((afterCoupon * groupPct) / 100) : 0;
  const afterAllDiscounts = Math.max(0, afterCoupon - groupDiscountToman);

  let shippingToman = 0;
  if (input.shippingMethod && input.items.length > 0) {
    if (
      input.shippingMethod.freeThresholdToman > 0 &&
      afterAllDiscounts >= input.shippingMethod.freeThresholdToman
    ) {
      shippingToman = 0;
    } else {
      shippingToman = Math.max(0, Math.round(input.shippingMethod.priceToman));
    }
  }

  const totalToman = afterAllDiscounts + shippingToman;

  return {
    subtotalToman,
    productSavingsToman,
    couponDiscountToman,
    groupDiscountToman,
    shippingToman,
    totalToman,
    stockErrors,
  };
}
