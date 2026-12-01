import React, { useState } from 'react';
import { PackageCheck, Search, XCircle } from 'lucide-react';
import { useStore } from '../../store/StoreContext';
import type { Order } from '../../types/domain';
import { formatToman, toJalaliDate, toPersianDigits } from '../../utils/persian';

const STATUS_LABELS: Record<Order['status'], string> = {
  pending_payment: 'در انتظار پرداخت',
  paid: 'پرداخت‌شده',
  processing: 'در حال آماده‌سازی',
  shipped: 'ارسال‌شده',
  delivered: 'تحویل‌داده‌شده',
  cancelled: 'لغوشده',
  refunded: 'مرجوع و عودت‌شده',
};

export const OrderTrackView: React.FC = () => {
  const { lastCreatedOrder, orders, refreshOrders, refreshCatalog, pushToast } = useStore();
  const [trackingInput, setTrackingInput] = useState(lastCreatedOrder?.trackingCode || '');
  const [foundOrder, setFoundOrder] = useState<Order | null>(lastCreatedOrder);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/orders/track/${encodeURIComponent(trackingInput.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        setFoundOrder(null);
        setErrorMsg(data.error || 'سفارشی یافت نشد.');
        return;
      }
      setFoundOrder(data);
    } catch {
      setErrorMsg('خطا در جستجوی سفارش');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    const res = await fetch(`/api/v1/orders/${orderId}/cancel`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setFoundOrder(data);
      await refreshOrders();
      await refreshCatalog();
      pushToast('سفارش لغو شد', 'موجودی کالاها به انبار بازگشت.', 'info');
    } else {
      pushToast('امکان لغو وجود ندارد', data.error || 'خطا', 'warning');
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">پیگیری وضعیت سفارش</h1>
        <p className="text-xs text-[#52525B]">کد رهگیری سفارش خود (مثال: ARM-...) را وارد کنید.</p>
      </div>

      <form onSubmit={handleLookup} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#71717A] absolute right-3 top-3" />
          <input
            type="text"
            dir="ltr"
            required
            aria-label="کد رهگیری سفارش"
            value={trackingInput}
            onChange={(e) => setTrackingInput(e.target.value)}
            placeholder="ARM-123456-789"
            className="w-full border border-[#141416]/20 bg-white py-2.5 pr-9 pl-3 text-sm text-left font-mono"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="bg-[#141416] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#9A7B4F]"
        >
          {loading ? 'جستجو...' : 'بررسی وضعیت'}
        </button>
      </form>

      {errorMsg && (
        <div className="border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800">{errorMsg}</div>
      )}

      {foundOrder && (
        <div className="border border-[#141416]/12 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141416]/10 pb-4">
            <div className="flex items-center gap-2.5">
              <PackageCheck className="w-6 h-6 text-[#9A7B4F]" />
              <div>
                <h2 className="text-base font-bold font-mono" dir="ltr">{foundOrder.trackingCode}</h2>
                <p className="text-xs text-[#52525B]">{toJalaliDate(foundOrder.createdAt, true)}</p>
              </div>
            </div>
            <span className="border border-[#9A7B4F]/40 bg-[#FAF8F5] px-3 py-1 text-xs font-bold text-[#141416]">
              {STATUS_LABELS[foundOrder.status]}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[#71717A] block">گیرنده</span>
              <strong>{foundOrder.customerName}</strong>
            </div>
            <div>
              <span className="text-[#71717A] block">روش ارسال</span>
              <strong>{foundOrder.shippingMethodName}</strong>
            </div>
            <div>
              <span className="text-[#71717A] block">مبلغ کل</span>
              <strong className="text-[#9A7B4F] tabular-nums">{formatToman(foundOrder.totalToman)}</strong>
            </div>
            {foundOrder.shipmentTrackingNumber && (
              <div className="col-span-2">
                <span className="text-[#71717A] block">کد رهگیری پستی / مرسوله:</span>
                <strong className="font-mono" dir="ltr">{foundOrder.shipmentTrackingNumber}</strong>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-[#141416]/10 pt-3">
            {foundOrder.items.map((it, idx) => (
              <div key={idx} className="flex items-center justify-between text-xs">
                <span>
                  {it.nameFa} · سایز {it.size} ({toPersianDigits(it.quantity)} عدد)
                </span>
                <span className="tabular-nums font-semibold">{formatToman(it.lineTotalToman)}</span>
              </div>
            ))}
          </div>

          {(foundOrder.status === 'pending_payment' || foundOrder.status === 'paid' || foundOrder.status === 'processing') && (
            <button
              type="button"
              onClick={() => handleCancelOrder(foundOrder.id)}
              className="flex items-center gap-1.5 border border-red-300 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <XCircle className="w-4 h-4" />
              <span>لغو سفارش و بازگشت موجودی</span>
            </button>
          )}
        </div>
      )}

      {orders.length > 0 && (
        <div className="space-y-3 pt-4">
          <h3 className="text-sm font-bold">سفارش‌های اخیر این نشست</h3>
          <div className="space-y-2">
            {orders.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  setTrackingInput(o.trackingCode);
                  setFoundOrder(o);
                }}
                className="flex w-full items-center justify-between border border-[#141416]/10 bg-white px-4 py-3 text-xs hover:border-[#9A7B4F]"
              >
                <span className="font-mono font-bold" dir="ltr">{o.trackingCode}</span>
                <span>{STATUS_LABELS[o.status]}</span>
                <span className="tabular-nums font-semibold">{formatToman(o.totalToman)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
