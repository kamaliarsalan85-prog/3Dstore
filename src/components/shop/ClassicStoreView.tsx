import React, { useMemo, useState } from 'react';
import { Box, Heart, Search, Shirt, ShoppingBag, SlidersHorizontal, Sparkles, Star } from 'lucide-react';
import { HERO_IMAGE_URL } from '../../data/seedCatalog';
import { useStore } from '../../store/StoreContext';
import { calculateDiscountedUnitPrice } from '../../utils/commerce';
import { formatToman, normalizePersianText, toPersianDigits } from '../../utils/persian';
import { ProductGarmentImage } from '../common/ProductGarmentImage';

export const ClassicStoreView: React.FC = () => {
  const {
    products,
    categories,
    navigate,
    addToCart,
    setCartDrawerOpen,
    favorites,
    toggleFavorite,
    equipOnMannequin,
    equipOnAvatar,
    recentlyViewed,
  } = useStore();

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSize, setSelectedSize] = useState('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'rating'>('featured');

  const filteredProducts = useMemo(() => {
    const qNorm = normalizePersianText(query);
    let list = products.filter((p) => p.published);

    if (qNorm) {
      list = list.filter((p) => {
        const hay = normalizePersianText(`${p.nameFa} ${p.brandName} ${p.categoryNameFa} ${p.sku} ${p.descriptionFa}`);
        return qNorm.split(' ').every((t) => hay.includes(t));
      });
    }
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.categorySlug === selectedCategory);
    }
    if (selectedSize !== 'all') {
      list = list.filter((p) => p.sizes.includes(selectedSize));
    }
    if (inStockOnly) {
      list = list.filter((p) => p.stock > 0);
    }
    if (discountedOnly) {
      list = list.filter((p) => p.discountPercent > 0);
    }

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort(
        (a, b) =>
          calculateDiscountedUnitPrice(a.priceToman, a.discountPercent) -
          calculateDiscountedUnitPrice(b.priceToman, b.discountPercent),
      );
    } else if (sortBy === 'price_desc') {
      sorted.sort(
        (a, b) =>
          calculateDiscountedUnitPrice(b.priceToman, b.discountPercent) -
          calculateDiscountedUnitPrice(a.priceToman, a.discountPercent),
      );
    } else if (sortBy === 'rating') {
      sorted.sort((a, b) => b.ratingAvg - a.ratingAvg);
    } else {
      sorted.sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    return sorted;
  }, [products, query, selectedCategory, selectedSize, inStockOnly, discountedOnly, sortBy]);

  const recentProducts = useMemo(
    () => recentlyViewed.map((id) => products.find((p) => p.id === id)).filter(Boolean),
    [recentlyViewed, products],
  );

  const allSizes = ['S', 'M', 'L', 'XL', '2XL', '30', '32', '34', '42', '48', '50', '52'];

  return (
    <div className="space-y-12 pb-16">
      {/* Editorial Menswear Hero */}
      <section className="relative bg-[#141416] text-[#FAF8F5] overflow-hidden">
        <div className="mx-auto max-w-[1440px] grid grid-cols-1 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 px-6 py-12 sm:px-10 lg:py-16 space-y-5 z-10">
            <span className="font-latin text-xs uppercase tracking-[0.26em] text-[#C7A97E]">
              AUTUMN / WINTER COLLECTION
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight">
              خیاطی معاصر با تجربه خرید سه‌بعدی
            </h1>
            <p className="text-sm sm:text-base text-[#D4D4D8] max-w-xl leading-relaxed">
              کلکسیون پاییز و زمستان آرمان استودیو؛ پالتوهای پشم مرینوس، کت‌وشلوارهای دوخت دقیق و چرم طبیعی، هم‌زمان در فروشگاه کلاسیک و بوتیک سه‌بعدی.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('store3d')}
                className="flex items-center gap-2 bg-[#9A7B4F] px-6 py-3 text-sm font-bold text-white hover:bg-[#7E633D] transition-colors"
              >
                <Box className="w-4 h-4" />
                <span>قدم‌زدن در بوتیک سه‌بعدی</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('mannequin')}
                className="flex items-center gap-2 border border-white/25 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#C7A97E]" />
                <span>پرو مجازی روی مانکن</span>
              </button>
            </div>
          </div>
          <div className="lg:col-span-6 h-72 sm:h-96 lg:h-[440px] relative">
            <img
              src={HERO_IMAGE_URL}
              alt="کلکسیون پوشاک مردانه آرمان استودیو"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="border border-[#141416]/10 bg-white p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-[#71717A] absolute right-3 top-3" />
              <input
                type="search"
                aria-label="جستجوی محصولات"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجو بر اساس نام، برند، جنس یا کد کالا..."
                className="w-full border border-[#141416]/15 bg-[#FAF8F5] py-2.5 pr-9 pl-3 text-sm focus:border-[#9A7B4F] focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <select
                aria-label="فیلتر سایز"
                value={selectedSize}
                onChange={(e) => setSelectedSize(e.target.value)}
                className="w-full border border-[#141416]/15 bg-[#FAF8F5] px-3 py-2.5 text-xs font-medium"
              >
                <option value="all">همه سایزها</option>
                {allSizes.map((s) => (
                  <option key={s} value={s}>سایز {s}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="مرتب‌سازی محصولات"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="w-full border border-[#141416]/15 bg-[#FAF8F5] px-3 py-2.5 text-xs font-medium"
              >
                <option value="featured">پیشنهاد آتلیه</option>
                <option value="price_asc">ارزان‌ترین</option>
                <option value="price_desc">گران‌ترین</option>
                <option value="rating">محبوب‌ترین</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                />
                <span>فقط موجود</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={discountedOnly}
                  onChange={(e) => setDiscountedOnly(e.target.checked)}
                />
                <span>تخفیف‌دار</span>
              </label>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-t border-[#141416]/10 pt-3">
            <SlidersHorizontal className="w-4 h-4 text-[#9A7B4F] shrink-0 ml-1" />
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 px-3 py-1.5 text-xs font-medium border ${
                selectedCategory === 'all'
                  ? 'bg-[#141416] text-white border-[#141416]'
                  : 'bg-[#FAF8F5] text-[#52525B] border-[#141416]/10 hover:text-[#141416]'
              }`}
            >
              همه دسته‌بندی‌ها
            </button>
            {categories.filter((c) => c.enabled).map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`shrink-0 px-3 py-1.5 text-xs font-medium border ${
                  selectedCategory === cat.slug
                    ? 'bg-[#141416] text-white border-[#141416]'
                    : 'bg-[#FAF8F5] text-[#52525B] border-[#141416]/10 hover:text-[#141416]'
                }`}
              >
                {cat.nameFa}
              </button>
            ))}
          </div>
        </div>

        {/* Result Count */}
        <div className="flex items-center justify-between text-xs text-[#52525B]">
          <span>نمایش {toPersianDigits(filteredProducts.length)} محصول</span>
          {(query || selectedCategory !== 'all' || selectedSize !== 'all' || inStockOnly || discountedOnly) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedCategory('all');
                setSelectedSize('all');
                setInStockOnly(false);
                setDiscountedOnly(false);
              }}
              className="text-[#9A7B4F] font-semibold hover:underline"
            >
              پاک‌کردن فیلترها
            </button>
          )}
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="border border-[#141416]/10 bg-white p-12 text-center space-y-2">
            <p className="text-base font-bold">محصولی با این مشخصات یافت نشد</p>
            <p className="text-xs text-[#52525B]">عبارت جستجو یا فیلترهای انتخاب‌شده را تغییر دهید.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredProducts.map((product) => {
              const finalPrice = calculateDiscountedUnitPrice(product.priceToman, product.discountPercent);
              const isFav = favorites.includes(product.id);

              return (
                <article
                  key={product.id}
                  className="group border border-[#141416]/10 bg-white flex flex-col justify-between transition-shadow hover:shadow-lg"
                >
                  <div>
                    <div className="relative aspect-[4/3] overflow-hidden bg-[#EFEAE2]">
                      <button
                        type="button"
                        onClick={() => navigate('product', { productSlug: product.slug })}
                        className="block h-full w-full"
                        aria-label={`مشاهده ${product.nameFa}`}
                      >
                        <ProductGarmentImage
                          product={product}
                          colorHex={product.garment3d.baseColorHex}
                          alt={product.nameFa}
                          className="h-full w-full object-contain bg-[#EFEAE2] transition-transform duration-500 group-hover:scale-105"
                        />
                      </button>

                      {product.discountPercent > 0 && (
                        <span className="absolute top-2.5 right-2.5 bg-[#9A7B4F] px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                          {toPersianDigits(product.discountPercent)}٪ تخفیف
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleFavorite(product.id)}
                        aria-label={isFav ? `حذف ${product.nameFa} از علاقه‌مندی‌ها` : `افزودن ${product.nameFa} به علاقه‌مندی‌ها`}
                        className="absolute top-2.5 left-2.5 bg-white/90 p-1.5 text-[#141416] hover:text-red-600"
                      >
                        <Heart className={`w-4 h-4 ${isFav ? 'fill-red-600 text-red-600' : ''}`} />
                      </button>
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-[#71717A]">
                        <span>{product.categoryNameFa}</span>
                        <span className="flex items-center gap-0.5 tabular-nums">
                          <Star className="w-3 h-3 fill-[#9A7B4F] text-[#9A7B4F]" />
                          {toPersianDigits(product.ratingAvg)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('product', { productSlug: product.slug })}
                        className="block text-right text-sm font-bold text-[#141416] hover:text-[#9A7B4F] line-clamp-1"
                      >
                        {product.nameFa}
                      </button>

                      <div className="flex items-center gap-1.5 pt-0.5">
                        {product.colors.map((c) => (
                          <span
                            key={c.id}
                            title={c.nameFa}
                            className="h-3 w-3 rounded-full border border-black/15"
                            style={{ backgroundColor: c.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[#141416]/10 p-4 pt-3 space-y-2.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-sm font-bold text-[#141416] tabular-nums">
                        {formatToman(finalPrice)}
                      </span>
                      {product.discountPercent > 0 && (
                        <span className="text-[11px] text-[#71717A] line-through tabular-nums">
                          {formatToman(product.priceToman)}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={product.stock === 0}
                        onClick={() => {
                          addToCart(product, product.sizes[0], product.colors[0]?.id, 1);
                          setCartDrawerOpen(true);
                        }}
                        className="flex items-center justify-center gap-1 bg-[#141416] py-2 text-xs font-semibold text-white hover:bg-[#9A7B4F] disabled:opacity-40"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{product.stock === 0 ? 'ناموجود' : 'خرید سریع'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => equipOnMannequin(product)}
                        className="flex items-center justify-center gap-1 border border-[#141416]/20 py-2 text-xs font-semibold hover:border-[#9A7B4F]"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#9A7B4F]" />
                        <span>روی مانکن</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => equipOnAvatar(product, product.garment3d.baseColorHex, { navigateToStore3D: true })}
                      className="flex w-full items-center justify-center gap-1.5 border border-[#C81E24]/35 bg-[#FAF8F5] py-1.5 text-[11px] font-semibold text-[#991B1B] hover:bg-[#C81E24] hover:text-white transition-colors"
                    >
                      <Shirt className="w-3.5 h-3.5" />
                      <span>پوشیدن روی کاراکتر در بوتیک</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Recently Viewed */}
        {recentProducts.length > 0 && (
          <div className="border-t border-[#141416]/10 pt-8 space-y-4">
            <h2 className="text-base font-bold">بازدیدهای اخیر شما</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {recentProducts.slice(0, 4).map((rp) => rp && (
                <button
                  key={rp.id}
                  type="button"
                  onClick={() => navigate('product', { productSlug: rp.slug })}
                  className="flex items-center gap-3 border border-[#141416]/10 bg-white p-2.5 text-right hover:border-[#9A7B4F]"
                >
                  <ProductGarmentImage
                    product={rp}
                    colorHex={rp.garment3d.baseColorHex}
                    alt={rp.nameFa}
                    className="h-14 w-12 object-contain bg-[#EFEAE2]"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{rp.nameFa}</p>
                    <p className="text-[11px] text-[#9A7B4F] tabular-nums mt-0.5">
                      {formatToman(calculateDiscountedUnitPrice(rp.priceToman, rp.discountPercent))}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
