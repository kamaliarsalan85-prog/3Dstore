import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../../store/StoreContext';
import { calculateDiscountedUnitPrice } from '../../utils/commerce';
import { formatToman, toPersianDigits } from '../../utils/persian';
import { ProductGarmentImage } from '../common/ProductGarmentImage';

export const CartDrawer: React.FC = () => {
  const {
    cart,
    cartDrawerOpen,
    setCartDrawerOpen,
    products,
    updateCartQuantity,
    removeFromCart,
    cartSummary,
    navigate,
    activeGroupSession,
  } = useStore();

  if (!cartDrawerOpen) return null;

  const productsById = Object.fromEntries(products.map((p) => [p.id, p]));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" role="dialog" aria-modal="true" aria-label="سبد خرید">
      <div className="flex h-full w-full max-w-md flex-col bg-[#FAF8F5] text-[#141416] shadow-2xl border-r border-[#141416]/10">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#141416]/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#9A7B4F]" />
            <h2 className="text-base font-bold">سبد خرید شما</h2>
            <span className="text-xs text-[#52525B] tabular-nums">
              ({toPersianDigits(cart.reduce((a, b) => a + b.quantity, 0))} کالا)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            className="p-1.5 text-[#52525B] hover:text-[#141416]"
            aria-label="بستن سبد خرید"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12 space-y-4">
              <ShoppingBag className="w-12 h-12 text-[#9A7B4F]/40" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">سبد خرید شما هنوز خالی است</p>
                <p className="text-xs text-[#52525B]">
                  از بوتیک سه‌بعدی بازدید کنید یا از فروشگاه کلاسیک لباس‌های منتخب خود را بیفزایید.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('shop');
                }}
                className="bg-[#141416] px-5 py-2.5 text-xs font-medium text-[#FAF8F5] hover:bg-[#27272B]"
              >
                مشاهده محصولات فروشگاه
              </button>
            </div>
          ) : (
            cart.map((item) => {
              const product = productsById[item.productId];
              if (!product) return null;
              const unitPrice = calculateDiscountedUnitPrice(product.priceToman, product.discountPercent);
              const colorObj = product.colors.find((c) => c.id === item.colorId) || product.colors[0];

              return (
                <div
                  key={item.id}
                  className="flex gap-3 border border-[#141416]/10 bg-white p-3"
                >
                  <ProductGarmentImage
                    product={product}
                    colorHex={colorObj?.hex || product.garment3d.baseColorHex}
                    alt={product.nameFa}
                    className="h-24 w-20 object-contain bg-[#EFEAE2] shrink-0"
                  />
                  <div className="flex flex-1 flex-col justify-between min-w-0">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold leading-snug line-clamp-1">
                          {product.nameFa}
                        </h3>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          className="text-[#71717A] hover:text-red-700 p-0.5"
                          aria-label={`حذف ${product.nameFa}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-[#52525B]">
                        رنگ: {colorObj?.nameFa || 'استاندارد'} · سایز: {item.size}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center border border-[#141416]/15">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                          className="px-2 py-1 text-xs hover:bg-[#F3EFEA]"
                          aria-label={`کاهش تعداد ${product.nameFa}`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 text-xs font-semibold tabular-nums">
                          {toPersianDigits(item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                          className="px-2 py-1 text-xs hover:bg-[#F3EFEA]"
                          aria-label={`افزایش تعداد ${product.nameFa}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-[#141416]">
                        {formatToman(unitPrice * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Summary Footer */}
        {cart.length > 0 && (
          <div className="border-t border-[#141416]/10 bg-white p-5 space-y-3">
            {activeGroupSession && (
              <div className="border border-[#9A7B4F]/40 bg-[#FAF8F5] px-3 py-2 text-xs text-[#7E633D]">
                تخفیف خرید گروهی ({toPersianDigits(activeGroupSession.groupDiscountPercent)}٪) روی سبد شما لحاظ شده است.
              </div>
            )}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#52525B]">
                <span>جمع کل کالاها</span>
                <span className="tabular-nums">{formatToman(cartSummary.subtotalToman)}</span>
              </div>
              {cartSummary.couponDiscountToman + cartSummary.groupDiscountToman > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>تخفیف اعمال‌شده</span>
                  <span className="tabular-nums">
                    − {formatToman(cartSummary.couponDiscountToman + cartSummary.groupDiscountToman)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-[#141416]/10">
                <span>جمع قابل پرداخت (بدون هزینه ارسال)</span>
                <span className="tabular-nums">
                  {formatToman(
                    Math.max(0, cartSummary.subtotalToman - cartSummary.couponDiscountToman - cartSummary.groupDiscountToman),
                  )}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCartDrawerOpen(false);
                navigate('checkout');
              }}
              className="w-full bg-[#141416] py-3 text-sm font-semibold text-[#FAF8F5] hover:bg-[#9A7B4F] transition-colors"
            >
              ادامه فرآیند خرید و تسویه حساب
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
