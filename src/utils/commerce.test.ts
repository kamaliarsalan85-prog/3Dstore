import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDiscountedUnitPrice, calculateServerTotals } from './commerce';
import type { DiscountCode, Product, ShippingMethod } from '../types/domain';

const sampleProduct: Product = {
  id: 'p-1',
  sku: 'ARM-001',
  slug: 'charcoal-overcoat',
  nameFa: 'پالتو پشمی ذغالی',
  brandName: 'آرمان آتلیه',
  categorySlug: 'coats',
  categoryNameFa: 'پالتو و بارانی',
  priceToman: 10000000,
  discountPercent: 10,
  published: true,
  featured: true,
  descriptionFa: 'پالتو پشمی دوخت سفارشی',
  fabricFa: 'پشم مرینوس ۱۰۰٪',
  washingFa: 'خشکشویی تخصصی',
  images: [],
  colors: [{ id: 'charcoal', nameFa: 'ذغالی', hex: '#262629' }],
  sizes: ['L', 'XL'],
  variants: [
    { size: 'L', colorId: 'charcoal', stock: 3, skuSuffix: 'L-CH' },
    { size: 'XL', colorId: 'charcoal', stock: 0, skuSuffix: 'XL-CH' },
  ],
  stock: 3,
  ratingAvg: 4.8,
  reviewCount: 12,
  garment3d: { slot: 'outerwear', style: 'overcoat', baseColorHex: '#262629', roughness: 0.78, metalness: 0.04 },
  updatedAt: '2026-01-01T00:00:00Z',
};

const shipping: ShippingMethod = {
  id: 'express',
  nameFa: 'ارسال ویژه تهران',
  descriptionFa: 'تحویل همان روز',
  priceToman: 150000,
  freeThresholdToman: 15000000,
  estimatedDays: '۱ روز کاری',
  provider: 'manual',
  enabled: true,
};

const coupon: DiscountCode = {
  code: 'VELOUR20',
  type: 'percent',
  value: 20,
  minOrderToman: 5000000,
  maxUsage: 100,
  usedCount: 5,
  expiresAt: '2029-01-01T00:00:00Z',
  active: true,
};

test('calculateDiscountedUnitPrice computes exact integer Toman unit price', () => {
  assert.equal(calculateDiscountedUnitPrice(10000000, 10), 9000000);
  assert.equal(calculateDiscountedUnitPrice(5000000, 0), 5000000);
});

test('calculateServerTotals calculates subtotal, coupon, group discount, and shipping threshold', () => {
  const result = calculateServerTotals({
    items: [{ id: 'c1', productId: 'p-1', size: 'L', colorId: 'charcoal', quantity: 1 }],
    productsById: { 'p-1': sampleProduct },
    discount: coupon,
    shippingMethod: shipping,
    groupDiscountPercent: 5,
  });

  assert.equal(result.subtotalToman, 9000000);
  assert.equal(result.productSavingsToman, 1000000);
  assert.equal(result.couponDiscountToman, 1800000);
  assert.equal(result.groupDiscountToman, 360000); // 5% of 7,200,000
  assert.equal(result.shippingToman, 150000);
  assert.equal(result.totalToman, 6990000);
  assert.equal(result.stockErrors.length, 0);
});

test('calculateServerTotals catches out-of-stock variant overselling', () => {
  const result = calculateServerTotals({
    items: [{ id: 'c2', productId: 'p-1', size: 'XL', colorId: 'charcoal', quantity: 1 }],
    productsById: { 'p-1': sampleProduct },
  });
  assert.equal(result.stockErrors.length, 1);
});
