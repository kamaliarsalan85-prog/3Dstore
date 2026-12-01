import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Heart, Share2, Shirt, ShoppingBag, Sparkles, Star } from 'lucide-react';
import { useStore } from '../../store/StoreContext';
import type { Review } from '../../types/domain';
import { calculateDiscountedUnitPrice } from '../../utils/commerce';
import { formatToman, toJalaliDate, toPersianDigits } from '../../utils/persian';
import { ProductGarmentImage } from '../common/ProductGarmentImage';

export const ProductDetailView: React.FC = () => {
  const {
    products,
    selectedProductSlug,
    navigate,
    addToCart,
    setCartDrawerOpen,
    equipOnMannequin,
    equipOnAvatar,
    favorites,
    toggleFavorite,
    markProductViewed,
    recommendProductInRoom,
    firebaseUser,
    userProfile,
    pushToast,
  } = useStore();

  const product = useMemo(
    () => products.find((p) => p.slug === selectedProductSlug || p.id === selectedProductSlug) || products[0],
    [products, selectedProductSlug],
  );

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState(product?.sizes[0] || 'L');
  const [selectedColorId, setSelectedColorId] = useState(product?.colors[0]?.id || 'default');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (!product) return;
    setActiveImageIdx(0);
    setSelectedSize(product.sizes[0] || 'L');
    setSelectedColorId(product.colors[0]?.id || 'default');
    markProductViewed(product.id);

    fetch(`/api/v1/products/${product.id}/reviews`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setReviews(data))
      .catch(() => setReviews([]));

    // Schema.org Product JSON-LD SEO injection
    const finalPrice = calculateDiscountedUnitPrice(product.priceToman, product.discountPercent);
    const ld = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.nameFa,
      sku: product.sku,
      brand: { '@type': 'Brand', name: product.brandName },
      description: product.descriptionFa,
      offers: {
        '@type': 'Offer',
        priceCurrency: 'IRR',
        price: finalPrice * 10,
        availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
    };
    const scriptId = 'product-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(ld);
    return () => {
      document.getElementById(scriptId)?.remove();
    };
  }, [product, markProductViewed]);

  if (!product) return null;

  const finalPrice = calculateDiscountedUnitPrice(product.priceToman, product.discountPercent);
  const matchedVariant = product.variants.find(
    (v) => v.size === selectedSize && v.colorId === selectedColorId,
  );
  const availableStock = matchedVariant ? matchedVariant.stock : product.stock;
  const isFav = favorites.includes(product.id);

  const relatedProducts = products
    .filter((p) => p.id !== product.id && (p.categorySlug === product.categorySlug || p.featured))
    .slice(0, 4);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const res = await fetch(`/api/v1/products/${product.id}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: firebaseUser?.uid || 'guest-reviewer',
          authorName: reviewAuthor.trim() || userProfile?.fullName || 'مشتری مهمان',
          rating: reviewRating,
          comment: reviewComment.trim(),
        }),
      });
      if (res.ok) {
        setReviewComment('');
        setReviewAuthor('');
        pushToast('دیدگاه ثبت شد', 'دیدگاه شما پس از تایید مدیر منتشر خواهد شد.', 'success');
      } else {
        const err = await res.json();
        pushToast('خطا', err.error || 'ثبت دیدگاه ناموفق بود.', 'warning');
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 space-y-12">
      <button
        type="button"
        onClick={() => navigate('shop')}
        className="flex items-center gap-1.5 text-xs font-semibold text-[#52525B] hover:text-[#141416]"
      >
        <ArrowRight className="w-4 h-4" />
        <span>بازگشت به فروشگاه کلاسیک</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Gallery */}
        <div className="lg:col-span-6 space-y-3">
          <div className="aspect-[4/3] border border-[#141416]/10 bg-[#EFEAE2] overflow-hidden">
            {activeImageIdx === 0 ? (
              <ProductGarmentImage
                product={product}
                colorHex={
                  product.colors.find((c) => c.id === selectedColorId)?.hex ||
                  product.garment3d.baseColorHex
                }
                alt={product.nameFa}
                className="h-full w-full object-contain bg-[#EFEAE2]"
              />
            ) : (
              <img
                src={product.images[activeImageIdx] || product.images[0]}
                alt={product.nameFa}
                className="h-full w-full object-cover"
              />
            )}
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-2">
              {product.images.map((img, i) => (
                <button
                  key={img + i}
                  type="button"
                  onClick={() => setActiveImageIdx(i)}
                  className={`h-20 w-24 border overflow-hidden ${
                    activeImageIdx === i ? 'border-[#9A7B4F] ring-1 ring-[#9A7B4F]' : 'border-[#141416]/15'
                  }`}
                >
                  {i === 0 ? (
                    <ProductGarmentImage
                      product={product}
                      colorHex={
                        product.colors.find((c) => c.id === selectedColorId)?.hex ||
                        product.garment3d.baseColorHex
                      }
                      className="h-full w-full object-contain bg-[#EFEAE2]"
                    />
                  ) : (
                    <img src={img} alt="" className="h-full w-full object-cover" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info & Purchase Actions */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2 border-b border-[#141416]/10 pb-4">
            <div className="flex items-center justify-between text-xs text-[#71717A]">
              <span>{product.brandName} · {product.categoryNameFa}</span>
              <span className="font-latin">SKU: {product.sku}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold">{product.nameFa}</h1>
            <div className="flex items-center gap-4 pt-1">
              <span className="text-xl font-bold text-[#9A7B4F] tabular-nums">{formatToman(finalPrice)}</span>
              {product.discountPercent > 0 && (
                <span className="text-sm text-[#71717A] line-through tabular-nums">
                  {formatToman(product.priceToman)}
                </span>
              )}
              <span className="flex items-center gap-1 text-xs text-[#52525B] tabular-nums">
                <Star className="w-3.5 h-3.5 fill-[#9A7B4F] text-[#9A7B4F]" />
                {toPersianDigits(product.ratingAvg)} ({toPersianDigits(product.reviewCount)} دیدگاه)
              </span>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#27272B]">{product.descriptionFa}</p>

          {/* Color Selector */}
          <div className="space-y-2">
            <span className="text-xs font-bold">رنگ انتخابی:</span>
            <div className="flex flex-wrap gap-2">
              {product.colors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedColorId(c.id)}
                  className={`flex items-center gap-2 border px-3 py-2 text-xs ${
                    selectedColorId === c.id ? 'border-[#141416] bg-white font-bold' : 'border-[#141416]/15'
                  }`}
                >
                  <span className="h-4 w-4 rounded-full border border-black/20" style={{ backgroundColor: c.hex }} />
                  <span>{c.nameFa}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Size Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">سایز:</span>
              <span className="text-[#52525B] tabular-nums">
                موجودی انبار: {toPersianDigits(availableStock)} عدد
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.sizes.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSelectedSize(sz)}
                  className={`min-w-[48px] border px-3.5 py-2 text-xs font-bold ${
                    selectedSize === sz ? 'bg-[#141416] text-white border-[#141416]' : 'bg-white border-[#141416]/15'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex gap-3">
              <button
                type="button"
                disabled={availableStock <= 0}
                onClick={() => {
                  addToCart(product, selectedSize, selectedColorId, 1);
                  setCartDrawerOpen(true);
                }}
                className="flex-1 flex items-center justify-center gap-2 bg-[#141416] py-3.5 text-sm font-bold text-white hover:bg-[#9A7B4F] transition-colors disabled:opacity-40"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{availableStock > 0 ? 'افزودن به سبد خرید' : 'ناموجود در این رنگ/سایز'}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleFavorite(product.id)}
                aria-label="افزودن به علاقه‌مندی‌ها"
                className="border border-[#141416]/20 bg-white px-4 hover:border-[#9A7B4F]"
              >
                <Heart className={`w-5 h-5 ${isFav ? 'fill-red-600 text-red-600' : ''}`} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const colorHex =
                  product.colors.find((c) => c.id === selectedColorId)?.hex ||
                  product.garment3d.baseColorHex;
                equipOnAvatar(product, colorHex, { navigateToStore3D: true });
              }}
              className="flex w-full items-center justify-center gap-2 bg-[#C81E24] py-3 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors"
            >
              <Shirt className="w-4 h-4" />
              <span>پوشیدن روی کاراکتر من و ورود به بوتیک سه‌بعدی</span>
            </button>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => equipOnMannequin(product)}
                className="flex items-center justify-center gap-2 border border-[#141416]/20 bg-white py-2.5 text-xs font-semibold hover:border-[#9A7B4F]"
              >
                <Sparkles className="w-4 h-4 text-[#9A7B4F]" />
                <span>نمایش روی مانکن سه‌بعدی</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  recommendProductInRoom(product);
                  pushToast('پیشنهاد ارسال شد', 'لینک این لباس در سالن بوتیک همرسانی شد.', 'success');
                }}
                className="flex items-center justify-center gap-2 border border-[#141416]/20 bg-white py-2.5 text-xs font-semibold hover:border-[#9A7B4F]"
              >
                <Share2 className="w-4 h-4 text-[#9A7B4F]" />
                <span>پیشنهاد به دوستان آنلاین</span>
              </button>
            </div>
          </div>

          {/* Fabric & Care */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#141416]/10 pt-4 text-xs">
            <div className="border border-[#141416]/10 bg-white p-3">
              <span className="font-bold block mb-1">جنس پارچه و الیاف</span>
              <p className="text-[#52525B]">{product.fabricFa}</p>
            </div>
            <div className="border border-[#141416]/10 bg-white p-3">
              <span className="font-bold block mb-1">نگهداری و شست‌وشو</span>
              <p className="text-[#52525B]">{product.washingFa}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews & Submit Review */}
      <section className="border-t border-[#141416]/10 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-lg font-bold">دیدگاه خریداران</h2>
          {reviews.length === 0 ? (
            <p className="text-xs text-[#52525B] border border-[#141416]/10 bg-white p-4">
              هنوز دیدگاهی برای این محصول ثبت نشده است.
            </p>
          ) : (
            reviews.map((rev) => (
              <div key={rev.id} className="border border-[#141416]/10 bg-white p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{rev.authorName}</span>
                    {rev.verifiedPurchase && (
                      <span className="flex items-center gap-0.5 text-emerald-700 font-medium">
                        <Check className="w-3 h-3" /> خریدار تاییدشده
                      </span>
                    )}
                  </div>
                  <span className="text-[#71717A]">{toJalaliDate(rev.createdAt)}</span>
                </div>
                <p className="text-xs leading-relaxed text-[#27272B]">{rev.comment}</p>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleReviewSubmit} className="lg:col-span-5 border border-[#141416]/10 bg-white p-5 space-y-3 h-fit">
          <h3 className="text-sm font-bold">ثبت دیدگاه جدید</h3>
          <div>
            <label htmlFor="rev-author" className="block text-xs mb-1">نام شما</label>
            <input
              id="rev-author"
              type="text"
              required
              value={reviewAuthor}
              onChange={(e) => setReviewAuthor(e.target.value)}
              placeholder="مثال: علی رضایی"
              className="w-full border border-[#141416]/15 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="rev-rating" className="block text-xs mb-1">امتیاز</label>
            <select
              id="rev-rating"
              value={reviewRating}
              onChange={(e) => setReviewRating(Number(e.target.value))}
              className="w-full border border-[#141416]/15 px-3 py-2 text-xs"
            >
              <option value={5}>۵ — عالی</option>
              <option value={4}>۴ — بسیار خوب</option>
              <option value={3}>۳ — متوسط</option>
              <option value={2}>۲ — ضعیف</option>
              <option value={1}>۱ — نامناسب</option>
            </select>
          </div>
          <div>
            <label htmlFor="rev-comment" className="block text-xs mb-1">متن دیدگاه</label>
            <textarea
              id="rev-comment"
              required
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="تجربه خود از کیفیت دوخت و تن‌خور را بنویسید..."
              className="w-full border border-[#141416]/15 px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={submittingReview}
            className="w-full bg-[#141416] py-2.5 text-xs font-bold text-white hover:bg-[#9A7B4F]"
          >
            {submittingReview ? 'در حال ثبت...' : 'ارسال دیدگاه'}
          </button>
        </form>
      </section>

      {/* Related Products */}
      <section className="border-t border-[#141416]/10 pt-8 space-y-4">
        <h2 className="text-lg font-bold">پیشنهادهای مکمل استایل</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {relatedProducts.map((rp) => (
            <button
              key={rp.id}
              type="button"
              onClick={() => navigate('product', { productSlug: rp.slug })}
              className="border border-[#141416]/10 bg-white text-right hover:border-[#9A7B4F] transition-colors"
            >
              <ProductGarmentImage
                product={rp}
                colorHex={rp.garment3d.baseColorHex}
                alt={rp.nameFa}
                className="aspect-[4/3] w-full object-contain bg-[#EFEAE2]"
              />
              <div className="p-3">
                <p className="text-xs font-bold truncate">{rp.nameFa}</p>
                <p className="text-xs text-[#9A7B4F] mt-1 tabular-nums">
                  {formatToman(calculateDiscountedUnitPrice(rp.priceToman, rp.discountPercent))}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
