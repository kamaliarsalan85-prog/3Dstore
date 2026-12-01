import {
  SEED_CATEGORIES,
  SEED_DISCOUNTS,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  SEED_SCENE_V1,
  SEED_SHIPPING_METHODS,
} from '../src/data/seedCatalog.ts';
import type {
  AuditLogEntry,
  Category,
  ChatMessage,
  DiscountCode,
  GroupShoppingSession,
  Order,
  OrderStatus,
  Product,
  Review,
  ShippingMethod,
  StoreSceneVersion,
} from '../src/types/domain.ts';
import { calculateDiscountedUnitPrice, calculateServerTotals } from '../src/utils/commerce.ts';
import { normalizePersianText } from '../src/utils/persian.ts';

class StoreBackendState {
  public products: Product[] = structuredClone(SEED_PRODUCTS);
  public categories: Category[] = structuredClone(SEED_CATEGORIES);
  public shippingMethods: ShippingMethod[] = structuredClone(SEED_SHIPPING_METHODS);
  public discounts: DiscountCode[] = structuredClone(SEED_DISCOUNTS);
  public reviews: Review[] = structuredClone(SEED_REVIEWS);
  public orders: Order[] = [];
  public scenes: StoreSceneVersion[] = [structuredClone(SEED_SCENE_V1)];
  public groupSessions: GroupShoppingSession[] = [];
  public chatMessages: ChatMessage[] = [
    {
      id: 'chat-welcome-1',
      roomId: 'boutique-main',
      senderId: 'system-atelier',
      senderName: 'میزبان آرمان آتلیه',
      text: 'به بوتیک سه‌بعدی آرمان استودیو خوش آمدید. برای بررسی هر لباس کلید E را بزنید یا روی آن کلیک کنید.',
      createdAt: new Date().toISOString(),
    },
  ];
  public auditLogs: AuditLogEntry[] = [];
  public visitStats = { daily: 148, monthly: 4210 };
  public adminUsers: Array<{
    uid: string;
    email: string;
    fullName: string;
    role: import('../src/types/domain.ts').AdminRole;
    active: boolean;
    restricted?: boolean;
  }> = [
    {
      uid: 'super-admin-1',
      email: 'kamaliarsalan85@gmail.com',
      fullName: 'مدیر ارشد آتلیه',
      role: 'super_admin',
      active: true,
    },
    {
      uid: 'admin-catalog-1',
      email: 'catalog@armanatelier.ir',
      fullName: 'مدیر محصولات و انبار',
      role: 'product_manager',
      active: true,
    },
    {
      uid: 'admin-orders-1',
      email: 'logistics@armanatelier.ir',
      fullName: 'مدیر سفارش و ارسال',
      role: 'order_manager',
      active: true,
    },
  ];
  public registeredCustomers: Array<{
    uid: string;
    fullName: string;
    email: string;
    phone: string;
    restricted: boolean;
    ordersCount: number;
    createdAt: string;
  }> = [
    {
      uid: 'seed-user-1',
      fullName: 'سهراب مهرآیین',
      email: 'sohrab@example.ir',
      phone: '09121112233',
      restricted: false,
      ordersCount: 2,
      createdAt: '2026-10-01T10:00:00Z',
    },
    {
      uid: 'seed-user-2',
      fullName: 'پویا شریفی',
      email: 'pouya@example.ir',
      phone: '09123334455',
      restricted: false,
      ordersCount: 1,
      createdAt: '2026-10-12T14:20:00Z',
    },
  ];

  public getPublishedScene(): StoreSceneVersion {
    return (
      this.scenes.find((s) => s.status === 'published') ||
      this.scenes[0]
    );
  }

  public searchProducts(params: {
    q?: string;
    category?: string;
    brand?: string;
    size?: string;
    color?: string;
    inStock?: boolean;
    discountedOnly?: boolean;
    minPrice?: number;
    maxPrice?: number;
    sort?: string;
  }): Product[] {
    const queryNorm = normalizePersianText(params.q || '');

    let list = this.products.filter((p) => p.published);

    if (queryNorm) {
      list = list.filter((p) => {
        const haystack = normalizePersianText(
          `${p.nameFa} ${p.brandName} ${p.categoryNameFa} ${p.sku} ${p.descriptionFa}`,
        );
        return queryNorm.split(' ').every((token) => haystack.includes(token));
      });
    }

    if (params.category && params.category !== 'all') {
      list = list.filter((p) => p.categorySlug === params.category);
    }
    if (params.brand && params.brand !== 'all') {
      list = list.filter((p) => p.brandName === params.brand);
    }
    if (params.size) {
      list = list.filter((p) => p.sizes.includes(params.size!));
    }
    if (params.color) {
      list = list.filter((p) => p.colors.some((c) => c.id === params.color));
    }
    if (params.inStock) {
      list = list.filter((p) => p.stock > 0);
    }
    if (params.discountedOnly) {
      list = list.filter((p) => p.discountPercent > 0);
    }
    if (typeof params.minPrice === 'number' && !Number.isNaN(params.minPrice)) {
      list = list.filter(
        (p) => calculateDiscountedUnitPrice(p.priceToman, p.discountPercent) >= params.minPrice!,
      );
    }
    if (typeof params.maxPrice === 'number' && !Number.isNaN(params.maxPrice)) {
      list = list.filter(
        (p) => calculateDiscountedUnitPrice(p.priceToman, p.discountPercent) <= params.maxPrice!,
      );
    }

    switch (params.sort) {
      case 'price_asc':
        list.sort(
          (a, b) =>
            calculateDiscountedUnitPrice(a.priceToman, a.discountPercent) -
            calculateDiscountedUnitPrice(b.priceToman, b.discountPercent),
        );
        break;
      case 'price_desc':
        list.sort(
          (a, b) =>
            calculateDiscountedUnitPrice(b.priceToman, b.discountPercent) -
            calculateDiscountedUnitPrice(a.priceToman, a.discountPercent),
        );
        break;
      case 'rating':
        list.sort((a, b) => b.ratingAvg - a.ratingAvg);
        break;
      default:
        list.sort((a, b) => Number(b.featured) - Number(a.featured));
        break;
    }

    return list;
  }

  public createVerifiedOrder(input: {
    userId: string;
    isGuest: boolean;
    items: Array<{ productId: string; size: string; colorId: string; quantity: number; ownerName?: string }>;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    shippingAddress: string;
    city: string;
    postalCode: string;
    shippingMethodId: string;
    discountCode?: string;
    groupSessionId?: string;
  }): Order {
    if (!input.items.length) {
      throw new Error('سبد خرید خالی است.');
    }

    const productsById: Record<string, Product> = {};
    for (const p of this.products) {
      productsById[p.id] = p;
    }

    const shippingMethod = this.shippingMethods.find(
      (s) => s.id === input.shippingMethodId && s.enabled,
    );
    if (!shippingMethod) {
      throw new Error('روش ارسال انتخاب‌شده معتبر نیست.');
    }

    const discount = input.discountCode
      ? this.discounts.find(
          (d) => d.code.toUpperCase() === input.discountCode!.trim().toUpperCase(),
        )
      : undefined;

    const groupSession = input.groupSessionId
      ? this.groupSessions.find((g) => g.id === input.groupSessionId && g.status === 'active')
      : undefined;

    const totals = calculateServerTotals({
      items: input.items.map((it, idx) => ({
        id: `oi-${idx}`,
        productId: it.productId,
        size: it.size,
        colorId: it.colorId,
        quantity: it.quantity,
      })),
      productsById,
      discount,
      shippingMethod,
      groupDiscountPercent: groupSession ? groupSession.groupDiscountPercent : 0,
    });

    if (totals.stockErrors.length > 0) {
      throw new Error(totals.stockErrors[0]);
    }

    // Reserve stock atomically in memory transaction
    for (const item of input.items) {
      const product = productsById[item.productId];
      const variant = product.variants.find(
        (v) => v.size === item.size && v.colorId === item.colorId,
      );
      const qty = Math.max(1, Math.floor(item.quantity));
      if (variant) {
        variant.stock -= qty;
      }
      product.stock = Math.max(0, product.stock - qty);
    }

    if (discount && totals.couponDiscountToman > 0) {
      discount.usedCount += 1;
    }

    const now = new Date().toISOString();
    const trackingCode = `ARM-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;

    const snapshots = input.items.map((item) => {
      const p = productsById[item.productId];
      const colorObj = p.colors.find((c) => c.id === item.colorId) || p.colors[0];
      const unitPriceToman = calculateDiscountedUnitPrice(p.priceToman, p.discountPercent);
      const qty = Math.max(1, Math.floor(item.quantity));
      return {
        productId: p.id,
        sku: p.sku,
        nameFa: p.nameFa,
        size: item.size,
        colorNameFa: colorObj?.nameFa || 'استاندارد',
        colorHex: colorObj?.hex || '#141416',
        quantity: qty,
        unitPriceToman,
        lineTotalToman: unitPriceToman * qty,
        image: p.images[0] || '',
        ownerName: item.ownerName,
      };
    });

    const order: Order = {
      id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: input.userId,
      isGuest: input.isGuest,
      trackingCode,
      status: 'pending_payment',
      subtotalToman: totals.subtotalToman,
      discountToman: totals.couponDiscountToman + totals.groupDiscountToman,
      shippingToman: totals.shippingToman,
      totalToman: totals.totalToman,
      discountCode: discount?.code,
      items: snapshots,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail,
      shippingAddress: input.shippingAddress,
      city: input.city,
      postalCode: input.postalCode,
      shippingMethodId: shippingMethod.id,
      shippingMethodName: shippingMethod.nameFa,
      paymentProvider: 'mock',
      groupSessionId: input.groupSessionId,
      createdAt: now,
      updatedAt: now,
    };

    this.orders.unshift(order);
    return order;
  }

  public updateOrderStatus(orderId: string, status: OrderStatus, trackingNumber?: string): Order {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) {
      throw new Error('سفارش یافت نشد.');
    }

    const wasRestorable = order.status !== 'cancelled' && order.status !== 'refunded';
    const willRestore = status === 'cancelled' || status === 'refunded';

    if (wasRestorable && willRestore) {
      for (const item of order.items) {
        const product = this.products.find((p) => p.id === item.productId);
        if (product) {
          product.stock += item.quantity;
          const variant = product.variants.find((v) => v.size === item.size);
          if (variant) variant.stock += item.quantity;
        }
      }
    }

    order.status = status;
    if (trackingNumber) {
      order.shipmentTrackingNumber = trackingNumber;
    }
    order.updatedAt = new Date().toISOString();
    return order;
  }

  public logAudit(actorUid: string, actorEmail: string, action: string, targetType: string, targetId: string | undefined, details: string) {
    this.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorUid,
      actorEmail,
      action,
      targetType,
      targetId,
      details,
      createdAt: new Date().toISOString(),
    });
    if (this.auditLogs.length > 200) {
      this.auditLogs.length = 200;
    }
  }
}

export const storeState = new StoreBackendState();
