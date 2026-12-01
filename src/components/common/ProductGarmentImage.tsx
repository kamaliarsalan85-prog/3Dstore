import React, { useEffect, useState } from 'react';
import type { Product } from '../../types/domain';
import { getCachedGarmentPreview, requestGarmentPreview } from '../../three/garmentPreviewRenderer';
import { getFallbackGarmentCardDataUrl } from '../../three/garmentTextures';

interface ProductGarmentImageProps {
  product: Product;
  colorHex?: string;
  alt?: string;
  className?: string;
}

export const ProductGarmentImage: React.FC<ProductGarmentImageProps> = ({
  product,
  colorHex,
  alt,
  className = 'h-full w-full object-cover bg-[#EFEAE2]',
}) => {
  const effectiveHex = colorHex || product.garment3d.baseColorHex;
  const [src, setSrc] = useState<string>(
    () => getCachedGarmentPreview(product, effectiveHex) || getFallbackGarmentCardDataUrl(product, effectiveHex),
  );

  useEffect(() => {
    const cached = getCachedGarmentPreview(product, effectiveHex);
    if (cached) {
      setSrc(cached);
      return;
    }
    setSrc(getFallbackGarmentCardDataUrl(product, effectiveHex));
    const cancel = requestGarmentPreview(product, effectiveHex, (url) => {
      setSrc(url);
    });
    return cancel;
  }, [product, effectiveHex]);

  return (
    <img
      src={src}
      alt={alt || product.nameFa}
      className={className}
      data-garment-preview="1"
    />
  );
};
