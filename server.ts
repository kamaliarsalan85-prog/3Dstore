import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { createPaymentProvider } from './server/providers/paymentProvider.ts';
import { DevelopmentOtpProvider } from './server/providers/otpProvider.ts';
import { InMemoryRateLimiter } from './server/providers/storageAndRedis.ts';
import { storeState } from './server/storeState.ts';
import { attachSocketServer } from './server/socketManager.ts';
import { calculateServerTotals } from './src/utils/commerce.ts';
import type { OrderStatus, Product, StoreSceneVersion } from './src/types/domain.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const paymentProvider = createPaymentProvider();
const otpProvider = new DevelopmentOtpProvider();
const rateLimiter = new InMemoryRateLimiter();

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const server = http.createServer(app);
  const socketRuntime = attachSocketServer(server);

  // SEO Endpoints
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: /sitemap.xml\n');
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = `${req.protocol}://${req.get('host')}`;
    const urls = [
      `${base}/`,
      `${base}/shop`,
      ...storeState.products.filter((p) => p.published).map((p) => `${base}/product/${p.slug}`),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${u}</loc></url>`)
      .join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  });

  // REST API v1
  const api = express.Router();

  api.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      onlinePlayers: socketRuntime.getOnlineCount(),
      rateLimitAdapter: rateLimiter.mode,
      paymentProvider: paymentProvider.name,
    });
  });

  // Products & Catalog
  api.get('/categories', (_req, res) => {
    res.json(storeState.categories);
  });

  api.get('/products', (req, res) => {
    const list = storeState.searchProducts({
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      brand: typeof req.query.brand === 'string' ? req.query.brand : undefined,
      size: typeof req.query.size === 'string' ? req.query.size : undefined,
      color: typeof req.query.color === 'string' ? req.query.color : undefined,
      inStock: req.query.inStock === 'true',
      discountedOnly: req.query.discountedOnly === 'true',
      minPrice: req.query.minPrice ? Number(req.query.minPrice) : undefined,
      maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
      sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
    });
    res.json(list);
  });

  api.get('/products/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const list = storeState.searchProducts({ q });
    res.json(list);
  });

  api.get('/products/:id', (req, res) => {
    const prod = storeState.products.find(
      (p) => p.id === req.params.id || p.slug === req.params.id,
    );
    if (!prod) return res.status(404).json({ error: 'محصول مورد نظر یافت نشد.' });
    res.json(prod);
  });

  api.get('/products/:id/reviews', (req, res) => {
    const list = storeState.reviews.filter(
      (r) => r.productId === req.params.id && r.status === 'approved',
    );
    res.json(list);
  });

  api.post('/products/:id/reviews', (req, res) => {
    const schema = z.object({
      userId: z.string().min(1).max(128),
      authorName: z.string().min(2).max(80),
      rating: z.number().min(1).max(5),
      comment: z.string().min(3).max(1000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'اطلاعات دیدگاه نامعتبر است.' });
    }
    const review = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: req.params.id,
      userId: parsed.data.userId,
      authorName: parsed.data.authorName,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
      status: 'pending' as const,
      verifiedPurchase: storeState.orders.some(
        (o) => o.userId === parsed.data.userId && o.status === 'paid',
      ),
      createdAt: new Date().toISOString(),
    };
    storeState.reviews.unshift(review);
    res.status(201).json(review);
  });

  // Auth OTP (Iranian mobile)
  api.post('/auth/send-otp', async (req, res) => {
    const ipKey = `otp:${req.ip}`;
    if (!rateLimiter.allow(ipKey, 10, 60_000)) {
      return res.status(429).json({ error: 'تعداد درخواست بیش از حد مجاز است.' });
    }
    try {
      const result = await otpProvider.sendOtp(String(req.body?.phone || ''));
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'خطا در ارسال کد' });
    }
  });

  api.post('/auth/verify-otp', async (req, res) => {
    const result = await otpProvider.verifyOtp(
      String(req.body?.phone || ''),
      String(req.body?.code || ''),
    );
    if (!result.valid) {
      return res.status(400).json({ error: result.reason || 'کد تایید نامعتبر است.' });
    }
    res.json({
      verified: true,
      phone: result.phone,
      guestUid: `mobile-${result.phone}`,
    });
  });

  // Shipping & Discounts
  api.get('/shipping/methods', (_req, res) => {
    res.json(storeState.shippingMethods.filter((m) => m.enabled));
  });

  api.post('/discounts/validate', (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const subtotalToman = Number(req.body?.subtotalToman || 0);
    const isGroup = Boolean(req.body?.isGroupSession);
    const discount = storeState.discounts.find((d) => d.code.toUpperCase() === code && d.active);
    if (!discount) {
      return res.status(404).json({ error: 'کد تخفیف معتبر نیست.' });
    }
    if (new Date(discount.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ error: 'مهلت استفاده از این کد تخفیف به پایان رسیده است.' });
    }
    if (discount.usedCount >= discount.maxUsage) {
      return res.status(400).json({ error: 'سقف استفاده از این کد تخفیف تکمیل شده است.' });
    }
    if (discount.groupOnly && !isGroup) {
      return res.status(400).json({ error: 'این کد تخفیف ویژه خرید گروهی است.' });
    }
    if (subtotalToman < discount.minOrderToman) {
      return res.status(400).json({
        error: `حداقل مبلغ سفارش برای این کد ${discount.minOrderToman.toLocaleString('en-US')} تومان است.`,
      });
    }
    res.json(discount);
  });

  // Server-authoritative Cart Preview
  api.post('/cart/quote', (req, res) => {
    const schema = z.object({
      items: z.array(
        z.object({
          id: z.string(),
          productId: z.string(),
          size: z.string(),
          colorId: z.string(),
          quantity: z.number().int().min(1).max(20),
        }),
      ),
      discountCode: z.string().optional(),
      shippingMethodId: z.string().optional(),
      groupDiscountPercent: z.number().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'درخواست محاسبه سبد نامعتبر است.' });
    }
    const productsById: Record<string, Product> = {};
    for (const p of storeState.products) productsById[p.id] = p;
    const discount = parsed.data.discountCode
      ? storeState.discounts.find((d) => d.code.toUpperCase() === parsed.data.discountCode!.toUpperCase())
      : undefined;
    const shippingMethod = parsed.data.shippingMethodId
      ? storeState.shippingMethods.find((s) => s.id === parsed.data.shippingMethodId)
      : storeState.shippingMethods[0];
    const totals = calculateServerTotals({
      items: parsed.data.items,
      productsById,
      discount,
      shippingMethod,
      groupDiscountPercent: parsed.data.groupDiscountPercent,
    });
    res.json(totals);
  });

  // Orders & Checkout
  api.post('/orders', (req, res) => {
    const schema = z.object({
      userId: z.string().min(1).max(128),
      isGuest: z.boolean(),
      items: z.array(
        z.object({
          productId: z.string(),
          size: z.string(),
          colorId: z.string(),
          quantity: z.number().int().min(1).max(20),
          ownerName: z.string().optional(),
        }),
      ).min(1),
      customerName: z.string().min(2).max(120),
      customerPhone: z.string().min(8).max(20),
      customerEmail: z.string().optional(),
      shippingAddress: z.string().min(5).max(500),
      city: z.string().min(2).max(80),
      postalCode: z.string().min(4).max(20),
      shippingMethodId: z.string().min(1),
      discountCode: z.string().optional(),
      groupSessionId: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'لطفاً تمام اطلاعات ارسال را به درستی تکمیل کنید.' });
    }
    try {
      const order = storeState.createVerifiedOrder(parsed.data);
      res.status(201).json(order);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'خطا در ثبت سفارش' });
    }
  });

  api.get('/orders', (req, res) => {
    const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
    if (!userId) return res.json([]);
    res.json(storeState.orders.filter((o) => o.userId === userId));
  });

  api.get('/orders/track/:trackingCode', (req, res) => {
    const code = req.params.trackingCode.trim().toUpperCase();
    const order = storeState.orders.find((o) => o.trackingCode.toUpperCase() === code);
    if (!order) return res.status(404).json({ error: 'سفارشی با این کد رهگیری یافت نشد.' });
    res.json(order);
  });

  api.post('/orders/:id/cancel', (req, res) => {
    try {
      const order = storeState.orders.find((o) => o.id === req.params.id);
      if (!order) return res.status(404).json({ error: 'سفارش یافت نشد.' });
      if (order.status === 'shipped' || order.status === 'delivered') {
        return res.status(400).json({ error: 'سفارش ارسال‌شده قابل لغو مستقیم نیست.' });
      }
      const updated = storeState.updateOrderStatus(order.id, 'cancelled');
      res.json(updated);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'خطا در لغو سفارش' });
    }
  });

  // Payments (Simulated MockPaymentProvider with server-side verification)
  api.post('/payments/create', async (req, res) => {
    const orderId = String(req.body?.orderId || '');
    const order = storeState.orders.find((o) => o.id === orderId);
    if (!order) return res.status(404).json({ error: 'سفارش یافت نشد.' });

    const idempotencyKey = String(req.body?.idempotencyKey || `idem-${order.id}`);
    const tx = await paymentProvider.createPayment({
      orderId: order.id,
      amountToman: order.totalToman, // Server authoritative total only!
      idempotencyKey,
      callbackUrl: '/api/v1/payments/callback',
    });
    res.json(tx);
  });

  api.post('/payments/callback', async (req, res) => {
    const schema = z.object({
      authority: z.string().min(4),
      outcome: z.enum(['success', 'failed', 'cancelled']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'پارامتر بازگشت درگاه نامعتبر است.' });

    try {
      const tx = await paymentProvider.processCallback(parsed.data);
      const order = storeState.orders.find((o) => o.id === tx.orderId);
      if (order) {
        if (tx.status === 'paid') {
          order.status = 'paid';
          order.paymentRef = tx.refId;
          order.updatedAt = new Date().toISOString();
        } else if (tx.status === 'cancelled') {
          storeState.updateOrderStatus(order.id, 'cancelled');
        }
      }
      res.json({ transaction: tx, order });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'خطا در پردازش درگاه' });
    }
  });

  api.post('/payments/verify', async (req, res) => {
    try {
      const tx = await paymentProvider.verifyPayment(String(req.body?.authority || ''));
      const order = storeState.orders.find((o) => o.id === tx.orderId);
      res.json({ transaction: tx, order });
    } catch (err: unknown) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'تراکنش یافت نشد.' });
    }
  });

  // 3D Store Scenes
  api.get('/store/scene', (_req, res) => {
    res.json(storeState.getPublishedScene());
  });

  api.get('/store/scenes', (_req, res) => {
    res.json(storeState.scenes);
  });

  // Group Shopping
  api.post('/group-shopping', (req, res) => {
    const schema = z.object({
      title: z.string().min(2).max(120),
      ownerId: z.string().min(1),
      ownerName: z.string().min(1).max(80),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'عنوان جلسه نامعتبر است.' });

    const now = new Date().toISOString();
    const inviteCode = `GRP-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const session = {
      id: `grp-${Date.now()}`,
      title: parsed.data.title,
      ownerId: parsed.data.ownerId,
      ownerName: parsed.data.ownerName,
      inviteCode,
      status: 'active' as const,
      memberIds: [parsed.data.ownerId],
      memberNames: { [parsed.data.ownerId]: parsed.data.ownerName },
      selections: [],
      groupDiscountPercent: 10,
      createdAt: now,
      updatedAt: now,
    };
    storeState.groupSessions.unshift(session);
    res.status(201).json(session);
  });

  api.get('/group-shopping', (_req, res) => {
    res.json(storeState.groupSessions);
  });

  api.get('/group-shopping/:id', (req, res) => {
    const session = storeState.groupSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'جلسه خرید گروهی یافت نشد.' });
    res.json(session);
  });

  api.post('/group-shopping/join/:inviteCode', (req, res) => {
    const code = req.params.inviteCode.trim().toUpperCase();
    const session = storeState.groupSessions.find(
      (s) => s.inviteCode.toUpperCase() === code && s.status === 'active',
    );
    if (!session) return res.status(404).json({ error: 'کد دعوت معتبر نیست یا جلسه پایان یافته است.' });
    const uid = String(req.body?.uid || `guest-${Date.now()}`);
    const name = String(req.body?.name || 'دوست مدعو');
    if (!session.memberIds.includes(uid)) {
      session.memberIds.push(uid);
    }
    session.memberNames[uid] = name;
    session.updatedAt = new Date().toISOString();
    socketRuntime.io.emit('group:updated', session);
    res.json(session);
  });

  api.post('/group-shopping/:id/products', (req, res) => {
    const session = storeState.groupSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'جلسه یافت نشد.' });
    const selection = {
      id: `sel-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      productId: String(req.body?.productId || ''),
      addedByUid: String(req.body?.uid || ''),
      addedByName: String(req.body?.name || 'عضو گروه'),
      selectedSize: String(req.body?.size || 'L'),
      selectedColorId: String(req.body?.colorId || 'default'),
      votes: [String(req.body?.uid || '')],
      note: req.body?.note ? String(req.body.note).slice(0, 140) : undefined,
    };
    session.selections.push(selection);
    session.updatedAt = new Date().toISOString();
    socketRuntime.io.emit('group:updated', session);
    res.status(201).json(session);
  });

  api.post('/group-shopping/:id/votes', (req, res) => {
    const session = storeState.groupSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'جلسه یافت نشد.' });
    const sel = session.selections.find((x) => x.id === req.body?.selectionId);
    if (!sel) return res.status(404).json({ error: 'آیتم یافت نشد.' });
    const uid = String(req.body?.uid || '');
    if (sel.votes.includes(uid)) {
      sel.votes = sel.votes.filter((v) => v !== uid);
    } else {
      sel.votes.push(uid);
    }
    session.updatedAt = new Date().toISOString();
    socketRuntime.io.emit('group:updated', session);
    res.json(session);
  });

  // Admin Auth & RBAC
  api.post('/admin/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const accessKey = String(req.body?.accessKey || '').trim();
    const matched = storeState.adminUsers.find((u) => u.email.toLowerCase() === email && u.active);
    if (matched) {
      storeState.logAudit(matched.uid, matched.email, 'ورود به پنل مدیریت', 'auth', matched.uid, `نقش: ${matched.role}`);
      return res.json(matched);
    }
    if (accessKey === 'ARMAN-ADMIN-2026') {
      const requestedRole = req.body?.role && storeState.adminUsers.some(() => true) ? req.body.role : 'super_admin';
      const demoAdmin = {
        uid: 'demo-admin-session',
        email: email || 'kamaliarsalan85@gmail.com',
        fullName: 'مدیر آزمایشی آتلیه',
        role: requestedRole,
        active: true,
      };
      storeState.logAudit(demoAdmin.uid, demoAdmin.email, 'ورود آزمایشی مدیر', 'auth', demoAdmin.uid, `نقش: ${demoAdmin.role}`);
      return res.json(demoAdmin);
    }
    return res.status(401).json({ error: 'حساب شما دسترسی مدیریتی ندارد یا رمز مدیریت نامعتبر است.' });
  });

  api.get('/admin/users', (_req, res) => {
    res.json({
      admins: storeState.adminUsers,
      customers: storeState.registeredCustomers,
    });
  });

  api.post('/admin/users/roles', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.fullName || 'مدیر جدید').trim();
    const role = String(req.body?.role || 'support') as import('./src/types/domain.ts').AdminRole;
    if (!email) return res.status(400).json({ error: 'ایمیل مدیر الزامی است.' });
    const existing = storeState.adminUsers.find((u) => u.email.toLowerCase() === email);
    if (existing) {
      existing.role = role;
      existing.fullName = fullName || existing.fullName;
      storeState.logAudit('admin', email, 'تغییر نقش مدیر', 'rbac', existing.uid, `نقش جدید: ${role}`);
      return res.json(existing);
    }
    const created = {
      uid: `admin-${Date.now()}`,
      email,
      fullName,
      role,
      active: true,
    };
    storeState.adminUsers.push(created);
    storeState.logAudit('admin', email, 'افزودن مدیر جدید', 'rbac', created.uid, `نقش: ${role}`);
    res.status(201).json(created);
  });

  api.patch('/admin/customers/:uid/restrict', (req, res) => {
    const cust = storeState.registeredCustomers.find((c) => c.uid === req.params.uid);
    if (!cust) return res.status(404).json({ error: 'کاربر یافت نشد.' });
    cust.restricted = Boolean(req.body?.restricted);
    storeState.logAudit('admin', 'admin@armanatelier.ir', cust.restricted ? 'محدودسازی کاربر' : 'رفع محدودیت کاربر', 'user', cust.uid, cust.fullName);
    res.json(cust);
  });

  // Admin APIs (Real queries & mutations over storeState)
  api.get('/admin/dashboard', (_req, res) => {
    const paidOrders = storeState.orders.filter((o) =>
      ['paid', 'processing', 'shipped', 'delivered'].includes(o.status),
    );
    const totalRevenueToman = paidOrders.reduce((acc, o) => acc + o.totalToman, 0);
    const lowStockProducts = storeState.products.filter((p) => p.stock > 0 && p.stock <= 15);
    const outOfStockProducts = storeState.products.filter((p) => p.stock === 0);

    res.json({
      onlineUsers: socketRuntime.getOnlineCount(),
      dailyVisits: storeState.visitStats.daily,
      monthlyVisits: storeState.visitStats.monthly,
      totalProducts: storeState.products.length,
      totalOrders: storeState.orders.length,
      pendingOrders: storeState.orders.filter((o) => o.status === 'pending_payment' || o.status === 'processing').length,
      completedOrders: storeState.orders.filter((o) => o.status === 'delivered' || o.status === 'paid').length,
      totalRevenueToman,
      activeGroupSessions: storeState.groupSessions.filter((g) => g.status === 'active').length,
      lowStockProducts,
      outOfStockProducts,
      orders: storeState.orders,
      reviews: storeState.reviews,
      discounts: storeState.discounts,
      shippingMethods: storeState.shippingMethods,
      auditLogs: storeState.auditLogs,
      scenes: storeState.scenes,
      adminUsers: storeState.adminUsers,
      customers: storeState.registeredCustomers,
    });
  });

  api.post('/admin/products', (req, res) => {
    const p = req.body as Product;
    if (!p?.nameFa || !p?.sku) return res.status(400).json({ error: 'نام و کد محصول الزامی است.' });
    const created: Product = {
      ...p,
      id: p.id || `prod-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    storeState.products.unshift(created);
    storeState.logAudit('admin', 'admin@armanatelier.ir', 'ایجاد محصول جدید', 'product', created.id, created.nameFa);
    res.status(201).json(created);
  });

  api.patch('/admin/products/:id', (req, res) => {
    const idx = storeState.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'محصول یافت نشد.' });
    storeState.products[idx] = {
      ...storeState.products[idx],
      ...req.body,
      updatedAt: new Date().toISOString(),
    };
    storeState.logAudit('admin', 'admin@armanatelier.ir', 'ویرایش محصول', 'product', req.params.id, storeState.products[idx].nameFa);
    res.json(storeState.products[idx]);
  });

  api.delete('/admin/products/:id', (req, res) => {
    const idx = storeState.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'محصول یافت نشد.' });
    const [removed] = storeState.products.splice(idx, 1);
    storeState.logAudit('admin', 'admin@armanatelier.ir', 'حذف محصول', 'product', req.params.id, removed.nameFa);
    res.json({ deleted: true });
  });

  api.patch('/admin/orders/:id', (req, res) => {
    try {
      const updated = storeState.updateOrderStatus(
        req.params.id,
        req.body.status as OrderStatus,
        req.body.shipmentTrackingNumber,
      );
      storeState.logAudit('admin', 'admin@armanatelier.ir', 'تغییر وضعیت سفارش', 'order', updated.id, `وضعیت جدید: ${updated.status}`);
      res.json(updated);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'خطا' });
    }
  });

  api.patch('/admin/reviews/:id', (req, res) => {
    const rev = storeState.reviews.find((r) => r.id === req.params.id);
    if (!rev) return res.status(404).json({ error: 'دیدگاه یافت نشد.' });
    rev.status = req.body.status;
    storeState.logAudit('admin', 'admin@armanatelier.ir', 'مدیریت دیدگاه', 'review', rev.id, `وضعیت: ${rev.status}`);
    res.json(rev);
  });

  api.post('/admin/discounts', (req, res) => {
    const d = req.body;
    if (!d?.code) return res.status(400).json({ error: 'کد تخفیف الزامی است.' });
    storeState.discounts.unshift({
      code: String(d.code).toUpperCase(),
      type: d.type === 'fixed' ? 'fixed' : 'percent',
      value: Number(d.value || 10),
      minOrderToman: Number(d.minOrderToman || 0),
      maxUsage: Number(d.maxUsage || 100),
      usedCount: 0,
      expiresAt: d.expiresAt || '2028-12-30T23:59:59Z',
      groupOnly: Boolean(d.groupOnly),
      active: true,
    });
    storeState.logAudit('admin', 'admin@armanatelier.ir', 'ایجاد کد تخفیف', 'discount', d.code, `مقدار: ${d.value}`);
    res.status(201).json(storeState.discounts[0]);
  });

  api.patch('/admin/discounts/:code', (req, res) => {
    const disc = storeState.discounts.find((d) => d.code.toUpperCase() === req.params.code.toUpperCase());
    if (!disc) return res.status(404).json({ error: 'کد تخفیف یافت نشد.' });
    Object.assign(disc, req.body);
    storeState.logAudit('admin', 'admin@armanatelier.ir', 'تغییر وضعیت کد تخفیف', 'discount', disc.code, `فعال: ${disc.active}`);
    res.json(disc);
  });

  api.patch('/admin/shipping/:id', (req, res) => {
    const ship = storeState.shippingMethods.find((s) => s.id === req.params.id);
    if (!ship) return res.status(404).json({ error: 'روش ارسال یافت نشد.' });
    Object.assign(ship, req.body);
    storeState.logAudit('admin', 'admin@armanatelier.ir', 'به‌روزرسانی روش ارسال', 'shipping', ship.id, ship.nameFa);
    res.json(ship);
  });

  // Admin 3D Store Scene Editor (Draft / Publish / Rollback)
  api.post('/admin/store/scenes', (req, res) => {
    const body = req.body as Partial<StoreSceneVersion>;
    const maxVersion = Math.max(0, ...storeState.scenes.map((s) => s.versionNumber));
    const draft: StoreSceneVersion = {
      id: `scene-v${maxVersion + 1}-${Date.now()}`,
      versionNumber: maxVersion + 1,
      status: 'draft',
      label: body.label || `پیش‌نویس نسخه ${maxVersion + 1}`,
      lightingPreset: body.lightingPreset || 'neo_tokyo_atrium',
      bounds: body.bounds || storeState.getPublishedScene().bounds,
      entryPoint: body.entryPoint || storeState.getPublishedScene().entryPoint,
      zones: body.zones || storeState.getPublishedScene().zones,
      objects: body.objects || storeState.getPublishedScene().objects,
      artworkPanels: body.artworkPanels || storeState.getPublishedScene().artworkPanels,
      updatedAt: new Date().toISOString(),
    };
    storeState.scenes.unshift(draft);
    storeState.logAudit('admin', 'admin@armanatelier.ir', 'ذخیره پیش‌نویس صحنه سه‌بعدی', 'scene3d', draft.id, draft.label);
    res.status(201).json(draft);
  });

  api.post('/admin/store/scenes/:id/publish', (req, res) => {
    const target = storeState.scenes.find((s) => s.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'نسخه صحنه یافت نشد.' });
    for (const s of storeState.scenes) {
      if (s.status === 'published') s.status = 'archived';
    }
    target.status = 'published';
    target.updatedAt = new Date().toISOString();
    socketRuntime.io.emit('scene:updated', target);
    storeState.logAudit('admin', 'admin@armanatelier.ir', 'انتشار نسخه صحنه سه‌بعدی', 'scene3d', target.id, target.label);
    res.json(target);
  });

  api.post('/admin/store/scenes/:id/rollback', (req, res) => {
    const target = storeState.scenes.find((s) => s.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'نسخه برای بازگردانی یافت نشد.' });
    for (const s of storeState.scenes) {
      if (s.status === 'published') s.status = 'archived';
    }
    target.status = 'published';
    target.updatedAt = new Date().toISOString();
    socketRuntime.io.emit('scene:updated', target);
    storeState.logAudit('admin', 'admin@armanatelier.ir', 'بازگردانی نسخه صحنه سه‌بعدی', 'scene3d', target.id, target.label);
    res.json(target);
  });

  app.use('/api/v1', api);

  // Vite Dev Middleware or Static Production Build
  if (process.env.NODE_ENV !== 'production') {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const parsed = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (parsed.search ? '&' + parsed.search.slice(1) : '') + (parsed.hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ARMAN ATELIER 3D Store & API listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
