import React, { useState } from 'react';
import { CheckCircle2, CreditCard, ShieldCheck, Tag, Truck, XCircle } from 'lucide-react';
import { useStore } from '../../store/StoreContext';
import type { Order } from '../../types/domain';
import { formatToman, toJalaliDate, toPersianDigits } from '../../utils/persian';

export const CheckoutView: React.FC = () => {
  const {
    cart,
    shippingMethods,
    selectedShippingMethodId,
    setSelectedShippingMethodId,
    appliedDiscountCode,
    setAppliedDiscountCode,
    setAppliedDiscount,
    cartSummary,
    firebaseUser,
    userProfile,
    mobileSessionPhone,
    activeGroupSession,
    clearCart,
    refreshCatalog,
    refreshOrders,
    setLastCreatedOrder,
    navigate,
    pushToast,
  } = useStore();

  const [customerName, setCustomerName] = useState(userProfile?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(userProfile?.phone || mobileSessionPhone || '');
  const [customerEmail, setCustomerEmail] = useState(firebaseUser?.email || '');
  const [city, setCity] = useState(userProfile?.addresses[0]?.city || 'تهران');
  const [postalCode, setPostalCode] = useState(userProfile?.addresses[0]?.postalCode || '');
  const [shippingAddress, setShippingAddress] = useState(userProfile?.addresses[0]?.addressLine || '');

  const [couponInput, setCouponInput] = useState(appliedDiscountCode);
  const [couponMsg, setCouponMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Simulated MockPaymentProvider State
  const [gatewaySession, setGatewaySession] = useState<{
    order: Order;
    authority: string;
    amountRial: number;
  } | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<Order | null>(null);

  const handleApplyCoupon = async () => {
    setCouponMsg('');
    try {
      const res = await fetch('/api/v1/discounts/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: couponInput,
          subtotalToman: cartSummary.subtotalToman,
          isGroupSession: Boolean(activeGroupSession),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCouponMsg(data.error || 'کد تخفیف معتبر نیست.');
        return;
      }
      setAppliedDiscountCode(data.code);
      setAppliedDiscount(data);
      setCouponMsg(`کد تخفیف ${data.code} با موفقیت اعمال شد.`);
    } catch {
      setCouponMsg('خطا در بررسی کد تخفیف');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (cart.length === 0) {
      setErrorMsg('سبد خرید شما خالی است.');
      return;
    }
    setSubmitting(true);
    try {
      const uid = firebaseUser?.uid || (mobileSessionPhone ? `mobile-${mobileSessionPhone}` : 'guest-session');
      const orderRes = await fetch('/api/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: uid,
          isGuest: !firebaseUser && !mobileSessionPhone,
          items: cart.map((c) => ({
            productId: c.productId,
            size: c.size,
            colorId: c.colorId,
            quantity: c.quantity,
          })),
          customerName,
          customerPhone,
          customerEmail: customerEmail || undefined,
          shippingAddress,
          city,
          postalCode,
          shippingMethodId: selectedShippingMethodId,
          discountCode: appliedDiscountCode || undefined,
          groupSessionId: activeGroupSession?.id,
        }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        setErrorMsg(orderData.error || 'ثبت سفارش ناموفق بود.');
        return;
      }

      // Create simulated payment transaction on server
      const payRes = await fetch('/api/v1/payments/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: orderData.id,
          idempotencyKey: `idem-${orderData.id}`,
        }),
      });
      const tx = await payRes.json();
      if (!payRes.ok) {
        setErrorMsg(tx.error || 'اتصال به درگاه آزمایشی ناموفق بود.');
        return;
      }

      setGatewaySession({
        order: orderData,
        authority: tx.authority,
        amountRial: tx.amountRial,
      });
    } catch {
      setErrorMsg('خطا در برقراری ارتباط با سرور');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGatewayOutcome = async (outcome: 'success' | 'failed' | 'cancelled') => {
    if (!gatewaySession) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/payments/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authority: gatewaySession.authority,
          outcome,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'خطا در تایید درگاه');
        return;
      }

      await refreshCatalog();
      await refreshOrders();

      if (outcome === 'success' && data.order) {
        setCompletedReceipt(data.order);
        setLastCreatedOrder(data.order);
        setGatewaySession(null);
        clearCart();
        pushToast('پرداخت موفق', `سفارش ${data.order.trackingCode} با موفقیت ثبت شد.`, 'success');
      } else if (outcome === 'cancelled') {
        setGatewaySession(null);
        setErrorMsg('پرداخت لغو شد و موجودی انبار آزاد گردید.');
      } else {
        setGatewaySession(null);
        setErrorMsg('تراکنش در شبیه‌ساز درگاه ناموفق بود. می‌توانید مجدداً تلاش کنید.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Receipt View
  if (completedReceipt) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 space-y-6">
        <div className="border border-emerald-600/30 bg-white p-8 space-y-5 shadow-sm">
          <div className="flex items-center gap-3 text-emerald-700">
            <CheckCircle2 className="w-8 h-8" />
            <div>
              <h1 className="text-xl font-bold text-[#141416]">سفارش شما با موفقیت ثبت و پرداخت شد</h1>
              <p className="text-xs text-[#52525B]">تاریخ ثبت: {toJalaliDate(completedReceipt.createdAt, true)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 border-y border-[#141416]/10 py-4 text-xs">
            <div>
              <span className="text-[#71717A] block">کد رهگیری سفارش:</span>
              <strong data-testid="order-tracking-code" className="text-base font-mono text-[#141416]" dir="ltr">
                {completedReceipt.trackingCode}
              </strong>
            </div>
            <div>
              <span className="text-[#71717A] block">شماره ارجاع پرداخت:</span>
              <strong className="text-sm font-mono" dir="ltr">{completedReceipt.paymentRef || '—'}</strong>
            </div>
            <div>
              <span className="text-[#71717A] block">مبلغ پرداختی:</span>
              <strong className="text-sm text-[#9A7B4F] tabular-nums">{formatToman(completedReceipt.totalToman)}</strong>
            </div>
            <div>
              <span className="text-[#71717A] block">روش ارسال:</span>
              <strong>{completedReceipt.shippingMethodName}</strong>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('track')}
              className="flex-1 bg-[#141416] py-3 text-sm font-bold text-white hover:bg-[#9A7B4F]"
            >
              پیگیری لحظه‌ای سفارش
            </button>
            <button
              type="button"
              onClick={() => navigate('shop')}
              className="flex-1 border border-[#141416]/25 py-3 text-sm font-semibold"
            >
              بازگشت به فروشگاه
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Simulated Payment Gateway Screen
  if (gatewaySession) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="border-2 border-[#9A7B4F] bg-white p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex items-center justify-between border-b border-[#141416]/10 pb-4">
            <div className="flex items-center gap-2.5">
              <CreditCard className="w-6 h-6 text-[#9A7B4F]" />
              <div>
                <h1 className="text-lg font-bold">شبیه‌ساز درگاه پرداخت بانکی (Sandbox)</h1>
                <p className="text-xs text-[#52525B]">ارائه‌دهنده آزمایشی MockPaymentProvider — بدون دریافت اطلاعات کارت بانکی</p>
              </div>
            </div>
          </div>

          <div className="bg-[#FAF8F5] border border-[#141416]/10 p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span>شماره سفارش:</span>
              <strong className="font-mono" dir="ltr">{gatewaySession.order.trackingCode}</strong>
            </div>
            <div className="flex justify-between">
              <span>شناسه تراکنش (Authority):</span>
              <strong className="font-mono" dir="ltr">{gatewaySession.authority}</strong>
            </div>
            <div className="flex justify-between text-sm font-bold pt-2 border-t border-[#141416]/10">
              <span>مبلغ قابل پرداخت:</span>
              <span className="text-[#9A7B4F] tabular-nums">{formatToman(gatewaySession.order.totalToman)}</span>
            </div>
            <div className="flex justify-between text-[11px] text-[#71717A]">
              <span>معادل ریالی درگاه:</span>
              <span className="tabular-nums">{toPersianDigits(gatewaySession.amountRial.toLocaleString('en-US'))} ریال</span>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleGatewayOutcome('success')}
              className="flex w-full items-center justify-center gap-2 bg-emerald-700 py-3.5 text-sm font-bold text-white hover:bg-emerald-800"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>تایید و پرداخت موفق (شبیه‌سازی)</span>
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleGatewayOutcome('failed')}
                className="flex items-center justify-center gap-1.5 border border-amber-600/40 bg-amber-50 py-2.5 text-xs font-semibold text-amber-900"
              >
                <span>خطای ناموفق بانک</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleGatewayOutcome('cancelled')}
                className="flex items-center justify-center gap-1.5 border border-red-600/40 bg-red-50 py-2.5 text-xs font-semibold text-red-800"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>انصراف و لغو</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="border-b border-[#141416]/10 pb-4">
        <h1 className="text-2xl font-bold">تکمیل خرید و ارسال سفارش</h1>
        <p className="text-xs text-[#52525B] mt-1">
          امکان تسویه حساب به صورت مهمان یا کاربر عضو با محاسبه دقیق قیمت در سرور
        </p>
      </div>

      {errorMsg && (
        <div className="border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Address & Shipping Form */}
        <form onSubmit={handlePlaceOrder} className="lg:col-span-7 space-y-6">
          <div className="border border-[#141416]/10 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold">اطلاعات گیرنده و آدرس</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="chk-name" className="block text-xs font-medium mb-1">نام و نام خانوادگی</label>
                <input
                  id="chk-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="مثال: کیانوش تهرانی"
                  className="w-full border border-[#141416]/20 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="chk-phone" className="block text-xs font-medium mb-1">شماره تماس</label>
                <input
                  id="chk-phone"
                  type="tel"
                  dir="ltr"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="09123456789"
                  className="w-full border border-[#141416]/20 px-3 py-2.5 text-sm text-left"
                />
              </div>
              <div>
                <label htmlFor="chk-city" className="block text-xs font-medium mb-1">شهر</label>
                <input
                  id="chk-city"
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full border border-[#141416]/20 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="chk-postal" className="block text-xs font-medium mb-1">کد پستی</label>
                <input
                  id="chk-postal"
                  type="text"
                  dir="ltr"
                  required
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="1915712345"
                  className="w-full border border-[#141416]/20 px-3 py-2.5 text-sm text-left"
                />
              </div>
            </div>
            <div>
              <label htmlFor="chk-address" className="block text-xs font-medium mb-1">نشانی کامل پستی</label>
              <textarea
                id="chk-address"
                rows={2}
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="خیابان، کوچه، پلاک، واحد..."
                className="w-full border border-[#141416]/20 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="chk-email" className="block text-xs font-medium mb-1">ایمیل (اختیاری برای ارسال رسید)</label>
              <input
                id="chk-email"
                type="email"
                dir="ltr"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="w-full border border-[#141416]/20 px-3 py-2.5 text-sm text-left"
              />
            </div>
          </div>

          {/* Shipping Method Selection */}
          <div className="border border-[#141416]/10 bg-white p-6 space-y-3">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#9A7B4F]" />
              <span>روش ارسال مرسوله</span>
            </h2>
            <div className="space-y-2.5">
              {shippingMethods.map((m) => (
                <label
                  key={m.id}
                  className={`flex items-start justify-between gap-3 border p-3.5 cursor-pointer ${
                    selectedShippingMethodId === m.id ? 'border-[#9A7B4F] bg-[#FAF8F5]' : 'border-[#141416]/12'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="shippingMethod"
                      checked={selectedShippingMethodId === m.id}
                      onChange={() => setSelectedShippingMethodId(m.id)}
                      className="mt-1"
                    />
                    <div>
                      <p className="text-sm font-bold">{m.nameFa}</p>
                      <p className="text-xs text-[#52525B]">{m.descriptionFa} · زمان تحویل: {m.estimatedDays}</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold tabular-nums shrink-0">
                    {m.priceToman === 0 ? 'رایگان' : formatToman(m.priceToman)}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || cart.length === 0}
            className="w-full bg-[#141416] py-4 text-sm font-bold text-white hover:bg-[#9A7B4F] transition-colors disabled:opacity-40"
          >
            {submitting ? 'در حال ثبت و اتصال به درگاه...' : 'ثبت سفارش و انتقال به درگاه پرداخت آزمایشی'}
          </button>
        </form>

        {/* Order Summary & Coupon */}
        <div className="lg:col-span-5 space-y-4">
          <div className="border border-[#141416]/10 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold">خلاصه مالی سفارش</h2>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-[#71717A] absolute right-3 top-2.5" />
                <input
                  type="text"
                  aria-label="کد تخفیف"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="کد تخفیف (مثال: VELOUR20)"
                  dir="ltr"
                  className="w-full border border-[#141416]/20 py-2 pr-9 pl-3 text-xs text-left uppercase"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="border border-[#141416] px-4 py-2 text-xs font-bold hover:bg-[#141416] hover:text-white"
              >
                اعمال کد
              </button>
            </div>
            {couponMsg && <p className="text-xs text-[#9A7B4F]">{couponMsg}</p>}

            <div className="space-y-2 border-t border-[#141416]/10 pt-4 text-xs">
              <div className="flex justify-between">
                <span>جمع کل کالاها ({toPersianDigits(cart.reduce((a, b) => a + b.quantity, 0))} عدد)</span>
                <span className="tabular-nums">{formatToman(cartSummary.subtotalToman)}</span>
              </div>
              {cartSummary.couponDiscountToman > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>تخفیف کد ({appliedDiscountCode})</span>
                  <span className="tabular-nums">− {formatToman(cartSummary.couponDiscountToman)}</span>
                </div>
              )}
              {cartSummary.groupDiscountToman > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>تخفیف خرید گروهی</span>
                  <span className="tabular-nums">− {formatToman(cartSummary.groupDiscountToman)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>هزینه ارسال</span>
                <span className="tabular-nums">
                  {cartSummary.shippingToman === 0 ? 'رایگان' : formatToman(cartSummary.shippingToman)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold pt-3 border-t border-[#141416]/10">
                <span>مبلغ نهایی قابل پرداخت</span>
                <span className="text-[#9A7B4F] tabular-nums">{formatToman(cartSummary.totalToman)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
