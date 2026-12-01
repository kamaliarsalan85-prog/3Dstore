import * as THREE from 'three';
import type { Product } from '../types/domain';

const textureCache = new Map<string, THREE.CanvasTexture>();
const fallbackCardCache = new Map<string, string>();

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates an sRGB procedural fabric & graphic artwork CanvasTexture
 * matching the exact design of each product for both 3D mannequins/avatars and product cards.
 */
export function getGarmentFabricTexture(
  product: Product,
  overrideColorHex?: string,
  maxAnisotropy = 1,
): THREE.CanvasTexture {
  const baseHex = overrideColorHex || product.garment3d.baseColorHex;
  const accentHex = product.garment3d.secondaryColorHex || '#B91C1C';
  const key = `${product.id}::${product.garment3d.style}::${baseHex}::${accentHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(product.id.length * 131 + baseHex.charCodeAt(1));

  // Base textile tone + subtle vertical tailoring drape shading
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const drapeShade = ctx.createLinearGradient(0, 0, 0, h);
  drapeShade.addColorStop(0, 'rgba(255,255,255,0.045)');
  drapeShade.addColorStop(0.55, 'rgba(0,0,0,0)');
  drapeShade.addColorStop(1, 'rgba(0,0,0,0.09)');
  ctx.fillStyle = drapeShade;
  ctx.fillRect(0, 0, w, h);

  // Fine woven textile micro-grain
  const style = product.garment3d.style;
  if (style === 'knit' || style === 'polo') {
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x < w; x += 12) {
      ctx.beginPath();
      for (let y = 0; y < h; y += 10) {
        ctx.moveTo(x + 2, y);
        ctx.lineTo(x + 6, y + 7);
        ctx.lineTo(x + 10, y);
      }
      ctx.stroke();
    }
  } else if (style === 'leather_jacket' || style === 'boots') {
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.075)';
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 0.9 + rand() * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'jeans') {
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let i = -h; i < w + h; i += 5) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
  } else {
    // Realistic heavyweight cotton / wool-twill diagonal micro-grain
    for (let y = 0; y < h; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.028)';
      ctx.fillRect(0, y, w, 1.5);
    }
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.025)';
      ctx.fillRect(rand() * w, rand() * h, 1.5, 1.5);
    }
  }

  // Realistic tailored seam & hem top-stitching
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, h - 18);
  ctx.lineTo(w, h - 18);
  ctx.stroke();
  ctx.setLineDash([]);

  // Signature Neo-Tokyo textile artwork prints (shared between 3D mannequins and product cards)
  if (style === 'haori') {
    // Subtle woven seigaiha silk-jacquard motif across lower body
    ctx.strokeStyle = 'rgba(212, 168, 106, 0.16)';
    ctx.lineWidth = 1.5;
    for (let row = 48; row < h; row += 44) {
      for (let col = 16; col < w; col += 52) {
        ctx.beginPath();
        ctx.arc(col, row, 22, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Muted deep-crimson silk lower hem dye wash (shibori-inspired luxury gradient)
    const waveGrad = ctx.createLinearGradient(0, h * 0.56, w, h);
    waveGrad.addColorStop(0, 'rgba(138, 22, 26, 0.78)');
    waveGrad.addColorStop(0.6, 'rgba(110, 18, 22, 0.85)');
    waveGrad.addColorStop(1, 'rgba(84, 14, 18, 0.92)');
    ctx.fillStyle = waveGrad;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.68);
    ctx.bezierCurveTo(w * 0.3, h * 0.56, w * 0.68, h * 0.76, w, h * 0.6);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Fine metallic gold & ivory sumi-e cloud embroidery lines
    ctx.strokeStyle = 'rgba(235, 224, 205, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.34, h * 0.74, 28, Math.PI * 0.15, Math.PI * 1.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.68, h * 0.78, 34, Math.PI * 0.95, Math.PI * 1.85);
    ctx.stroke();

    ctx.fillStyle = 'rgba(201, 162, 103, 0.7)';
    for (let p = 0; p < 10; p++) {
      ctx.save();
      ctx.translate(45 + rand() * (w - 90), h * 0.52 + rand() * (h * 0.42));
      ctx.rotate(rand() * Math.PI);
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (style === 'tshirt' && product.id.includes('ukiyo')) {
    // Editorial tonal sumi-ink mountain & muted vermilion sun screenprint on chest
    const cx = w * 0.5;
    const cy = h * 0.38;
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(cx, cy - 8, 42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#18191D';
    ctx.beginPath();
    ctx.moveTo(cx - 58, cy + 36);
    ctx.lineTo(cx - 16, cy - 20);
    ctx.lineTo(cx + 8, cy + 12);
    ctx.lineTo(cx + 30, cy - 10);
    ctx.lineTo(cx + 58, cy + 36);
    ctx.closePath();
    ctx.fill();

    // Subtle woven border frame & Japanese hanko chop mark
    ctx.strokeStyle = 'rgba(24, 25, 29, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 64, cy - 58, 128, 114);

    ctx.fillStyle = accentHex;
    ctx.fillRect(cx + 42, cy - 46, 10, 16);
    ctx.restore();
  } else if (style === 'hoodie') {
    // Minimal architectural tonal chest emblem with crimson bar
    const cx = w * 0.5;
    const cy = h * 0.37;
    ctx.save();
    ctx.globalAlpha = 0.84;
    ctx.strokeStyle = 'rgba(239, 236, 230, 0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 42, cy - 42, 84, 84);

    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(cx + 10, cy - 8, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(239, 236, 230, 0.86)';
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy + 30);
    ctx.lineTo(cx - 4, cy - 22);
    ctx.lineTo(cx + 18, cy + 30);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accentHex;
    ctx.fillRect(cx - 32, cy + 48, 64, 3);
    ctx.restore();
  } else if (style === 'cargo') {
    // Tailored double-needle tactical cargo seam lines
    ctx.strokeStyle = 'rgba(255,255,255,0.065)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, w - 48, h - 48);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Synchronous deterministic 2D studio placeholder matching each product's exact cut, color, and print.
 * Shown immediately while the offscreen 3D mannequin preview renders cleanly without blocking the UI.
 */
export function getFallbackGarmentCardDataUrl(product: Product, overrideColorHex?: string): string {
  const baseHex = overrideColorHex || product.garment3d.baseColorHex;
  const accentHex = product.garment3d.secondaryColorHex || '#B91C1C';
  const cacheKey = `${product.id}::${baseHex}`;
  const cached = fallbackCardCache.get(cacheKey);
  if (cached) return cached;

  const w = 320;
  const h = 240;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#F3EFEA');
  bg.addColorStop(1, '#E4DDD3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Studio floor ellipse shadow
  ctx.fillStyle = 'rgba(20, 20, 22, 0.14)';
  ctx.beginPath();
  ctx.ellipse(w / 2, h - 22, 68, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  const style = product.garment3d.style;
  ctx.fillStyle = baseHex;
  ctx.strokeStyle = '#141416';
  ctx.lineWidth = 1.5;

  if (style === 'boots') {
    // Sleek Chelsea boot silhouette
    ctx.beginPath();
    ctx.moveTo(118, 66);
    ctx.lineTo(176, 66);
    ctx.lineTo(182, 146);
    ctx.quadraticCurveTo(222, 152, 226, 174);
    ctx.lineTo(112, 174);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#201814';
    ctx.fillRect(112, 174, 114, 10);
  } else if (style === 'trousers' || style === 'jeans' || style === 'cargo') {
    // Tailored or cargo trousers
    ctx.beginPath();
    ctx.moveTo(118, 42);
    ctx.lineTo(202, 42);
    ctx.lineTo(208, 198);
    ctx.lineTo(172, 198);
    ctx.lineTo(160, 102);
    ctx.lineTo(148, 198);
    ctx.lineTo(112, 198);
    ctx.closePath();
    ctx.fill();
    if (style === 'cargo') {
      ctx.fillStyle = '#25262C';
      ctx.fillRect(108, 112, 16, 32);
      ctx.fillRect(196, 112, 16, 32);
    }
  } else {
    // Outerwear / Top silhouette with natural sloped shoulders
    ctx.beginPath();
    ctx.moveTo(136, 42);
    ctx.lineTo(184, 42);
    ctx.lineTo(224, 68);
    ctx.lineTo(234, style === 'tshirt' ? 108 : 148);
    ctx.lineTo(204, style === 'tshirt' ? 114 : 152);
    ctx.lineTo(198, 92);
    ctx.lineTo(202, style === 'overcoat' || style === 'haori' ? 196 : 168);
    ctx.lineTo(118, style === 'overcoat' || style === 'haori' ? 196 : 168);
    ctx.lineTo(122, 92);
    ctx.lineTo(116, style === 'tshirt' ? 114 : 152);
    ctx.lineTo(86, style === 'tshirt' ? 108 : 148);
    ctx.lineTo(96, 68);
    ctx.closePath();
    ctx.fill();

    if (style === 'haori') {
      ctx.fillStyle = accentHex;
      ctx.fillRect(154, 48, 12, 148);
      ctx.beginPath();
      ctx.moveTo(122, 140);
      ctx.lineTo(198, 124);
      ctx.lineTo(200, 196);
      ctx.lineTo(120, 196);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'tshirt' && product.id.includes('ukiyo')) {
      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.arc(160, 100, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#141518';
      ctx.beginPath();
      ctx.moveTo(140, 118);
      ctx.lineTo(156, 92);
      ctx.lineTo(180, 118);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'hoodie') {
      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.arc(160, 98, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const url = canvas.toDataURL('image/png');
  fallbackCardCache.set(cacheKey, url);
  return url;
}
