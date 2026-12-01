import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Box,
  Check,
  FileText,
  Lock,
  Package,
  Plus,
  Shield,
  ShoppingBag,
  Tag,
  Truck,
  Users,
} from 'lucide-react';
import { ROLE_PERMISSIONS_MAP } from '../../data/seedCatalog';
import { useStore } from '../../store/StoreContext';
import type {
  AdminRole,
  AuditLogEntry,
  DiscountCode,
  Order,
  OrderStatus,
  Product,
  Review,
  ShippingMethod,
  StoreSceneVersion,
} from '../../types/domain';
import { formatToman, toJalaliDate, toPersianDigits } from '../../utils/persian';
import { StoreEditor3D } from '../three/StoreEditor3D';

type AdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'discounts'
  | 'shipping'
  | 'reviews'
  | 'users'
  | 'audit'
  | 'editor3d';

interface DashboardPayload {
  onlineUsers: number;
  dailyVisits: number;
  monthlyVisits: number;
  totalProducts: number;
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  totalRevenueToman: number;
  activeGroupSessions: number;
  lowStockProducts: Product[];
  outOfStockProducts: Product[];
  orders: Order[];
  reviews: Review[];
  discounts: DiscountCode[];
  shippingMethods: ShippingMethod[];
  auditLogs: AuditLogEntry[];
  scenes: StoreSceneVersion[];
  adminUsers: Array<{ uid: string; email: string; fullName: string; role: AdminRole; active: boolean }>;
  customers: Array<{ uid: string; fullName: string; email: string; phone: string; restricted: boolean; ordersCount: number }>;
}

export const AdminDashboardView: React.FC = () => {
  const {
    isAdminUser,
    adminSession,
    setAdminSession,
    loginWithGoogle,
    products,
    refreshCatalog,
    pushToast,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);

  // Admin Login Gate State
  const [adminEmailInput, setAdminEmailInput] = useState('kamaliarsalan85@gmail.com');
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [loginError, setLoginError] = useState('');

  // Quick Product Creation Form
  const [newProdName, setNewProdName] = useState('');
  const [newProdSku, setNewProdSku] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('6500000');
  const [newProdStock, setNewProdStock] = useState('15');

  // Quick Discount Creation Form
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponValue, setNewCouponValue] = useState('15');

  // New Admin Role Assignment Form
  const [roleEmail, setRoleEmail] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleValue, setRoleValue] = useState<AdminRole>('product_manager');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/admin/dashboard');
      if (res.ok) setDashboard(await res.json());
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    if (isAdminUser) {
      void loadDashboard();
    }
  }, [isAdminUser, loadDashboard]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const res = await fetch('/api/v1/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmailInput, accessKey: adminKeyInput }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLoginError(data.error || 'احراز هویت مدیر ناموفق بود.');
      return;
    }
    setAdminSession(data);
    pushToast('ورود به پنل مدیریت', `خوش آمدید ${data.fullName}`, 'success');
  };

  if (!isAdminUser || !adminSession) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="border border-[#141416]/15 bg-white p-6 sm:p-8 shadow-lg space-y-5">
          <div className="flex items-center gap-3 border-b border-[#141416]/10 pb-3">
            <Lock className="w-6 h-6 text-[#9A7B4F]" />
            <div>
              <h1 className="text-lg font-bold">ورود به پنل مدیریت آرمان استودیو</h1>
              <p className="text-xs text-[#52525B]">کنترل دسترسی مبتنی بر نقش (RBAC)</p>
            </div>
          </div>

          <button
            type="button"
            onClick={loginWithGoogle}
            className="flex w-full items-center justify-center gap-2 bg-[#141416] py-3 text-xs font-bold text-white hover:bg-[#9A7B4F]"
          >
            <Shield className="w-4 h-4 text-[#C7A97E]" />
            <span>ورود با حساب گوگل مدیر کل</span>
          </button>

          <form onSubmit={handleAdminLogin} className="space-y-3 border-t border-[#141416]/10 pt-4">
            {loginError && (
              <div className="border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">{loginError}</div>
            )}
            <div>
              <label htmlFor="adm-email" className="block text-xs font-medium mb-1">ایمیل مدیر مجاز</label>
              <input
                id="adm-email"
                type="email"
                dir="ltr"
                required
                value={adminEmailInput}
                onChange={(e) => setAdminEmailInput(e.target.value)}
                className="w-full border border-[#141416]/20 px-3 py-2 text-xs text-left"
              />
            </div>
            <div>
              <label htmlFor="adm-key" className="block text-xs font-medium mb-1">
                کلید دسترسی پنل (اختیاری برای ایمیل مجاز یا کلید آزمایشی)
              </label>
              <input
                id="adm-key"
                type="password"
                dir="ltr"
                value={adminKeyInput}
                onChange={(e) => setAdminKeyInput(e.target.value)}
                placeholder="ARMAN-ADMIN-2026"
                className="w-full border border-[#141416]/20 px-3 py-2 text-xs text-left"
              />
            </div>
            <button
              type="submit"
              className="w-full border border-[#141416] py-2.5 text-xs font-bold hover:bg-[#141416] hover:text-white transition-colors"
            >
              تایید و ورود به کنسول مدیریت
            </button>
          </form>
        </div>
      </div>
    );
  }

  const currentPermissions = ROLE_PERMISSIONS_MAP[adminSession.role]?.permissions || [];
  const hasPerm = (perm: typeof currentPermissions[number]) => currentPermissions.includes(perm);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const base = products[0];
    const res = await fetch('/api/v1/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...base,
        id: undefined,
        nameFa: newProdName,
        sku: newProdSku.toUpperCase(),
        slug: `${newProdSku.toLowerCase()}-${Date.now()}`,
        priceToman: Number(newProdPrice),
        stock: Number(newProdStock),
        discountPercent: 0,
      }),
    });
    if (res.ok) {
      setNewProdName('');
      setNewProdSku('');
      await refreshCatalog();
      await loadDashboard();
      pushToast('محصول اضافه شد', 'کاتالوگ فروشگاه به‌روزرسانی شد.', 'success');
    }
  };

  const handleStockAdjust = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta);
    await fetch(`/api/v1/admin/products/${product.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stock: nextStock }),
    });
    await refreshCatalog();
    await loadDashboard();
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    const tracking = status === 'shipped' ? `IR-POST-${Date.now().toString().slice(-6)}` : undefined;
    await fetch(`/api/v1/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, shipmentTrackingNumber: tracking }),
    });
    await refreshCatalog();
    await loadDashboard();
    pushToast('وضعیت سفارش تغییر یافت', `وضعیت جدید: ${status}`, 'success');
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'نمای کلی و KPI', icon: <Activity className="w-4 h-4" /> },
    { id: 'products', label: 'محصولات و موجودی', icon: <Package className="w-4 h-4" /> },
    { id: 'orders', label: 'سفارش‌ها و مرجوعی', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'editor3d', label: 'ویرایشگر سه‌بعدی فروشگاه', icon: <Box className="w-4 h-4" /> },
    { id: 'discounts', label: 'تخفیف‌ها', icon: <Tag className="w-4 h-4" /> },
    { id: 'shipping', label: 'حمل‌ونقل', icon: <Truck className="w-4 h-4" /> },
    { id: 'reviews', label: 'دیدگاه‌ها', icon: <Check className="w-4 h-4" /> },
    { id: 'users', label: 'کاربران و نقش‌های RBAC', icon: <Users className="w-4 h-4" /> },
    { id: 'audit', label: 'گزارش تغییرات (Audit)', icon: <FileText className="w-4 h-4" /> },
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141416]/10 pb-4">
        <div>
          <h1 className="text-2xl font-bold">پنل مدیریت یکپارچه آرمان استودیو</h1>
          <p className="text-xs text-[#52525B] mt-1">
            مدیر فعال: <strong>{adminSession.fullName}</strong> ({ROLE_PERMISSIONS_MAP[adminSession.role]?.labelFa})
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAdminSession(null)}
          className="border border-[#141416]/20 px-3 py-1.5 text-xs font-semibold hover:bg-red-50"
        >
          خروج از نشست مدیریت
        </button>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#141416]/10 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#141416] text-white border-[#141416]'
                : 'bg-white text-[#141416] border-[#141416]/15 hover:border-[#9A7B4F]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Overview KPIs */}
      {tab === 'overview' && dashboard && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="border border-[#141416]/10 bg-white p-5">
              <span className="text-xs text-[#71717A]">کاربران آنلاین در بوتیک</span>
              <p className="text-2xl font-bold mt-1 tabular-nums">{toPersianDigits(dashboard.onlineUsers)}</p>
              <span className="text-[11px] text-[#52525B] tabular-nums">
                بازدید امروز: {toPersianDigits(dashboard.dailyVisits)}
              </span>
            </div>
            <div className="border border-[#141416]/10 bg-white p-5">
              <span className="text-xs text-[#71717A]">فروش تاییدشده</span>
              <p className="text-xl font-bold mt-1 text-[#9A7B4F] tabular-nums">
                {formatToman(dashboard.totalRevenueToman)}
              </p>
              <span className="text-[11px] text-[#52525B] tabular-nums">
                کل سفارش‌ها: {toPersianDigits(dashboard.totalOrders)}
              </span>
            </div>
            <div className="border border-[#141416]/10 bg-white p-5">
              <span className="text-xs text-[#71717A]">کالاهای فعال کاتالوگ</span>
              <p className="text-2xl font-bold mt-1 tabular-nums">{toPersianDigits(dashboard.totalProducts)}</p>
              <span className="text-[11px] text-amber-700 tabular-nums">
                موجودی کم: {toPersianDigits(dashboard.lowStockProducts.length)} مورد
              </span>
            </div>
            <div className="border border-[#141416]/10 bg-white p-5">
              <span className="text-xs text-[#71717A]">خریدهای گروهی فعال</span>
              <p className="text-2xl font-bold mt-1 tabular-nums">{toPersianDigits(dashboard.activeGroupSessions)}</p>
              <span className="text-[11px] text-[#52525B] tabular-nums">
                سفارش‌های در انتظار: {toPersianDigits(dashboard.pendingOrders)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Products & Inventory Tab */}
      {tab === 'products' && (
        <div className="space-y-6">
          {hasPerm('products:write') && (
            <form onSubmit={handleCreateProduct} className="border border-[#141416]/10 bg-white p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
              <div className="sm:col-span-2">
                <label className="block text-xs mb-1">نام محصول جدید</label>
                <input
                  type="text"
                  required
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  placeholder="مثال: کت اسپرت لنین"
                  className="w-full border border-[#141416]/20 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs mb-1">کد SKU</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={newProdSku}
                  onChange={(e) => setNewProdSku(e.target.value)}
                  placeholder="ARM-LN-99"
                  className="w-full border border-[#141416]/20 px-3 py-2 text-xs text-left"
                />
              </div>
              <div>
                <label className="block text-xs mb-1">قیمت (تومان)</label>
                <input
                  type="number"
                  required
                  dir="ltr"
                  value={newProdPrice}
                  onChange={(e) => setNewProdPrice(e.target.value)}
                  className="w-full border border-[#141416]/20 px-3 py-2 text-xs text-left"
                />
              </div>
              <div>
                <label className="block text-xs mb-1">موجودی اولیه</label>
                <input
                  type="number"
                  required
                  min="0"
                  dir="ltr"
                  value={newProdStock}
                  onChange={(e) => setNewProdStock(e.target.value)}
                  className="w-full border border-[#141416]/20 px-3 py-2 text-xs text-left"
                />
              </div>
              <button type="submit" className="bg-[#141416] py-2 text-xs font-bold text-white hover:bg-[#9A7B4F]">
                + افزودن محصول
              </button>
            </form>
          )}

          <div className="overflow-x-auto border border-[#141416]/10 bg-white">
            <table className="w-full text-xs text-right">
              <thead className="bg-[#FAF8F5] border-b border-[#141416]/10">
                <tr>
                  <th className="p-3">SKU</th>
                  <th className="p-3">نام محصول</th>
                  <th className="p-3">دسته‌بندی</th>
                  <th className="p-3">قیمت</th>
                  <th className="p-3">موجودی کل</th>
                  <th className="p-3">تغییر موجودی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141416]/10">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="p-3 font-mono" dir="ltr">{p.sku}</td>
                    <td className="p-3 font-semibold">{p.nameFa}</td>
                    <td className="p-3">{p.categoryNameFa}</td>
                    <td className="p-3 tabular-nums">{formatToman(p.priceToman)}</td>
                    <td className="p-3 tabular-nums font-bold">{toPersianDigits(p.stock)}</td>
                    <td className="p-3 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStockAdjust(p, 5)}
                        className="border border-[#141416]/20 px-2 py-1 hover:bg-[#FAF8F5]"
                      >
                        +۵
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStockAdjust(p, -1)}
                        className="border border-[#141416]/20 px-2 py-1 hover:bg-red-50"
                      >
                        −۱
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Orders Tab */}
      {tab === 'orders' && dashboard && (
        <div className="border border-[#141416]/10 bg-white overflow-x-auto">
          {dashboard.orders.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#52525B]">هنوز سفارشی ثبت نشده است.</p>
          ) : (
            <table className="w-full text-xs text-right">
              <thead className="bg-[#FAF8F5] border-b border-[#141416]/10">
                <tr>
                  <th className="p-3">کد رهگیری</th>
                  <th className="p-3">مشتری</th>
                  <th className="p-3">مبلغ</th>
                  <th className="p-3">وضعیت</th>
                  <th className="p-3">تغییر وضعیت / ارسال</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141416]/10">
                {dashboard.orders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="p-3 font-mono" dir="ltr">{ord.trackingCode}</td>
                    <td className="p-3">{ord.customerName}</td>
                    <td className="p-3 tabular-nums font-bold">{formatToman(ord.totalToman)}</td>
                    <td className="p-3">{ord.status}</td>
                    <td className="p-3">
                      <select
                        aria-label={`تغییر وضعیت سفارش ${ord.trackingCode}`}
                        value={ord.status}
                        onChange={(e) => handleOrderStatus(ord.id, e.target.value as OrderStatus)}
                        className="border border-[#141416]/20 px-2 py-1 text-xs"
                      >
                        <option value="pending_payment">در انتظار پرداخت</option>
                        <option value="paid">پرداخت‌شده</option>
                        <option value="processing">آماده‌سازی</option>
                        <option value="shipped">ارسال‌شده</option>
                        <option value="delivered">تحویل‌داده‌شده</option>
                        <option value="cancelled">لغوشده</option>
                        <option value="refunded">عودت مبلغ (Refund)</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 3D Store Scene Editor */}
      {tab === 'editor3d' && dashboard && (
        <StoreEditor3D scenes={dashboard.scenes} onRefreshDashboard={loadDashboard} />
      )}

      {/* Discounts Tab */}
      {tab === 'discounts' && dashboard && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await fetch('/api/v1/admin/discounts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: newCouponCode, type: 'percent', value: Number(newCouponValue) }),
              });
              setNewCouponCode('');
              await loadDashboard();
            }}
            className="flex flex-wrap gap-2 border border-[#141416]/10 bg-white p-4"
          >
            <input
              type="text"
              required
              dir="ltr"
              placeholder="کد جدید (مثال: SPRING25)"
              value={newCouponCode}
              onChange={(e) => setNewCouponCode(e.target.value)}
              className="border border-[#141416]/20 px-3 py-2 text-xs text-left uppercase"
            />
            <input
              type="number"
              required
              dir="ltr"
              value={newCouponValue}
              onChange={(e) => setNewCouponValue(e.target.value)}
              className="w-24 border border-[#141416]/20 px-3 py-2 text-xs text-left"
            />
            <button type="submit" className="bg-[#141416] px-4 py-2 text-xs font-bold text-white">
              + ایجاد کد تخفیف درصدی
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {dashboard.discounts.map((d) => (
              <div key={d.code} className="border border-[#141416]/10 bg-white p-4 flex items-center justify-between">
                <div>
                  <strong className="font-mono text-sm" dir="ltr">{d.code}</strong>
                  <p className="text-xs text-[#52525B] mt-0.5">
                    {d.type === 'percent' ? `${toPersianDigits(d.value)}٪` : formatToman(d.value)} · استفاده:{' '}
                    {toPersianDigits(d.usedCount)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/v1/admin/discounts/${d.code}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ active: !d.active }),
                    });
                    await loadDashboard();
                  }}
                  className={`border px-2.5 py-1 text-xs ${d.active ? 'border-emerald-600 text-emerald-700' : 'border-red-400 text-red-700'}`}
                >
                  {d.active ? 'فعال' : 'غیرفعال'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Shipping Tab */}
      {tab === 'shipping' && dashboard && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {dashboard.shippingMethods.map((sm) => (
            <div key={sm.id} className="border border-[#141416]/10 bg-white p-5 space-y-2">
              <div className="flex items-center justify-between">
                <strong className="text-sm">{sm.nameFa}</strong>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/v1/admin/shipping/${sm.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ enabled: !sm.enabled }),
                    });
                    await refreshCatalog();
                    await loadDashboard();
                  }}
                  className="border px-2 py-0.5 text-xs"
                >
                  {sm.enabled ? 'فعال' : 'غیرفعال'}
                </button>
              </div>
              <p className="text-xs text-[#52525B]">{sm.descriptionFa}</p>
              <p className="text-xs font-bold text-[#9A7B4F] tabular-nums">{formatToman(sm.priceToman)}</p>
            </div>
          ))}
        </div>
      )}

      {/* Reviews Moderation Tab */}
      {tab === 'reviews' && dashboard && (
        <div className="space-y-3">
          {dashboard.reviews.map((rev) => (
            <div key={rev.id} className="border border-[#141416]/10 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold">{rev.authorName} · وضعیت: {rev.status}</p>
                <p className="text-xs text-[#27272B] mt-1">{rev.comment}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/v1/admin/reviews/${rev.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ status: 'approved' }),
                    });
                    await loadDashboard();
                  }}
                  className="border border-emerald-600 px-3 py-1 text-xs text-emerald-700"
                >
                  تایید
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/v1/admin/reviews/${rev.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ status: 'rejected' }),
                    });
                    await loadDashboard();
                  }}
                  className="border border-red-400 px-3 py-1 text-xs text-red-700"
                >
                  رد کردن
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Users & RBAC Roles Tab */}
      {tab === 'users' && dashboard && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-[#141416]/10 bg-white p-5 space-y-4">
            <h2 className="text-base font-bold">مدیران و نقش‌های دسترسی (۹ نقش استاندارد)</h2>
            {hasPerm('roles:manage') && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await fetch('/api/v1/admin/users/roles', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: roleEmail, fullName: roleName, role: roleValue }),
                  });
                  setRoleEmail('');
                  setRoleName('');
                  await loadDashboard();
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 border-b border-[#141416]/10 pb-3"
              >
                <input
                  type="email"
                  required
                  dir="ltr"
                  placeholder="admin@domain.ir"
                  value={roleEmail}
                  onChange={(e) => setRoleEmail(e.target.value)}
                  className="border border-[#141416]/20 px-2 py-1.5 text-xs text-left"
                />
                <select
                  value={roleValue}
                  onChange={(e) => setRoleValue(e.target.value as AdminRole)}
                  className="border border-[#141416]/20 px-2 py-1.5 text-xs"
                >
                  {Object.entries(ROLE_PERMISSIONS_MAP).map(([rk, rv]) => (
                    <option key={rk} value={rk}>{rv.labelFa}</option>
                  ))}
                </select>
                <button type="submit" className="bg-[#141416] text-white text-xs font-bold py-1.5">
                  <Plus className="w-3 h-3 inline ml-1" /> ثبت / تغییر نقش
                </button>
              </form>
            )}
            <div className="space-y-2">
              {dashboard.adminUsers.map((au) => (
                <div key={au.uid} className="flex items-center justify-between border border-[#141416]/10 p-2.5 text-xs">
                  <div>
                    <strong className="block">{au.fullName}</strong>
                    <span className="font-mono text-[#71717A]" dir="ltr">{au.email}</span>
                  </div>
                  <span className="font-semibold text-[#9A7B4F]">
                    {ROLE_PERMISSIONS_MAP[au.role]?.labelFa}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#141416]/10 bg-white p-5 space-y-4">
            <h2 className="text-base font-bold">مشتریان ثبت‌شده</h2>
            <div className="space-y-2">
              {dashboard.customers.map((cu) => (
                <div key={cu.uid} className="flex items-center justify-between border border-[#141416]/10 p-2.5 text-xs">
                  <div>
                    <strong className="block">{cu.fullName}</strong>
                    <span className="text-[#71717A]">{cu.phone} · سفارش‌ها: {toPersianDigits(cu.ordersCount)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/v1/admin/customers/${cu.uid}/restrict`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ restricted: !cu.restricted }),
                      });
                      await loadDashboard();
                    }}
                    className={`border px-2.5 py-1 text-xs ${cu.restricted ? 'border-red-500 text-red-700' : 'border-[#141416]/20'}`}
                  >
                    {cu.restricted ? 'رفع محدودیت' : 'محدودسازی'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Audit Logs Tab */}
      {tab === 'audit' && dashboard && (
        <div className="border border-[#141416]/10 bg-white p-4 space-y-2">
          {dashboard.auditLogs.length === 0 ? (
            <p className="text-xs text-[#52525B]">هنوز رویداد مدیریتی ثبت نشده است.</p>
          ) : (
            dashboard.auditLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between border-b border-[#141416]/10 py-2 text-xs">
                <span>
                  <strong>{log.action}</strong> — {log.details} ({log.actorEmail})
                </span>
                <span className="text-[#71717A]">{toJalaliDate(log.createdAt, true)}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
