import * as THREE from 'three';
import type { ArtworkPresetId } from '../types/domain';

function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createTravertineTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;
  const rand = seededRandom(101);

  ctx.fillStyle = '#EAE3D7';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const y = rand() * size;
    const h = 1 + rand() * 4;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(205, 193, 174, 0.28)' : 'rgba(255, 252, 246, 0.35)';
    ctx.fillRect(0, y, size, h);
  }
  ctx.strokeStyle = 'rgba(130, 118, 102, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 360; i++) {
    bctx.fillStyle = i % 2 === 0 ? 'rgba(105,105,105,0.38)' : 'rgba(150,150,150,0.38)';
    bctx.fillRect(rand() * size, rand() * size, 4 + rand() * 18, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 8);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 8);

  return { map, bumpMap };
}

/**
 * Nero Marquina dark polished marble with ivory and champagne-gold mineral veining.
 */
export function createDarkMarbleTexture(
  maxAnisotropy: number,
  repeatCount = 6,
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rand = seededRandom(4242);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  // Deep obsidian Nero Marquina stone gradient
  const bgGrad = ctx.createLinearGradient(0, 0, size, size);
  bgGrad.addColorStop(0, '#050608');
  bgGrad.addColorStop(0.5, '#0B0C10');
  bgGrad.addColorStop(1, '#040507');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Calibrated low roughness for polished marble sheen (0.12 - 0.20)
  rctx.fillStyle = '#222222';
  rctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#828282';
  bctx.fillRect(0, 0, size, size);

  // Soft smoky stone clouds
  for (let i = 0; i < 24; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 40 + rand() * 110;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, 'rgba(38, 39, 46, 0.28)');
    g.addColorStop(1, 'rgba(14, 15, 19, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    rctx.fillStyle = 'rgba(56, 56, 56, 0.22)';
    rctx.beginPath();
    rctx.arc(cx, cy, rad * 0.6, 0, Math.PI * 2);
    rctx.fill();
  }

  // Organic branching marble veins (ivory + warm bronze-gold)
  const drawVein = (isGold: boolean, width: number, alpha: number) => {
    let x = rand() * size;
    let y = rand() < 0.5 ? 0 : rand() * size;
    let angle = (rand() * 0.9 - 0.45) + (y === 0 ? Math.PI * 0.35 : 0.25);

    ctx.beginPath();
    ctx.moveTo(x, y);
    bctx.beginPath();
    bctx.moveTo(x, y);

    const steps = 18;
    for (let s = 0; s < steps; s++) {
      angle += (rand() - 0.5) * 0.68;
      const segLen = 18 + rand() * 24;
      x += Math.cos(angle) * segLen;
      y += Math.sin(angle) * segLen;
      ctx.lineTo(x, y);
      bctx.lineTo(x, y);

      if (rand() > 0.72) {
        const bx = x + Math.cos(angle + 0.75) * 28;
        const by = y + Math.sin(angle + 0.75) * 28;
        ctx.moveTo(x, y);
        ctx.lineTo(bx, by);
        ctx.moveTo(x, y);
      }
    }
    ctx.strokeStyle = isGold
      ? `rgba(212, 168, 106, ${alpha})`
      : `rgba(236, 232, 224, ${alpha})`;
    ctx.lineWidth = width;
    ctx.stroke();

    bctx.strokeStyle = 'rgba(110, 110, 110, 0.35)';
    bctx.lineWidth = width;
    bctx.stroke();
  };

  for (let i = 0; i < 16; i++) {
    drawVein(i % 3 === 0, 0.9 + rand() * 1.6, 0.16 + rand() * 0.26);
  }
  for (let i = 0; i < 6; i++) {
    drawVein(true, 1.4 + rand() * 1.4, 0.24 + rand() * 0.2);
  }

  // Subtle architectural 2x2 slab grout seams
  ctx.strokeStyle = 'rgba(5, 5, 7, 0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  rctx.strokeStyle = '#707070';
  rctx.lineWidth = 3;
  rctx.strokeRect(1, 1, size - 2, size - 2);
  rctx.beginPath();
  rctx.moveTo(size / 2, 0);
  rctx.lineTo(size / 2, size);
  rctx.moveTo(0, size / 2);
  rctx.lineTo(size, size / 2);
  rctx.stroke();

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatCount, repeatCount);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatCount, repeatCount);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatCount, repeatCount);

  return { map, roughnessMap, bumpMap };
}

export function createWalnutTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRandom(777);

  ctx.fillStyle = '#4B3021';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 110; i++) {
    const x = rand() * 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(26, 15, 10, 0.38)' : 'rgba(116, 76, 52, 0.28)';
    ctx.fillRect(x, 0, 1 + rand() * 3.5, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Architectural fluted vertical walnut wood slats with deep shadow reveals.
 */
export function createWalnutSlatsTexture(
  maxAnisotropy: number,
  repeatX = 4,
  repeatY = 2,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rand = seededRandom(909);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#120D0A';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#262626';
  bctx.fillRect(0, 0, size, size);

  const slatCount = 16;
  const slotW = size / slatCount;
  const woodW = slotW * 0.64;

  for (let i = 0; i < slatCount; i++) {
    const x = i * slotW + slotW * 0.18;
    const tone = i % 3 === 0 ? '#6E4730' : i % 2 === 0 ? '#5C3926' : '#7B5137';

    const g = ctx.createLinearGradient(x, 0, x + woodW, 0);
    g.addColorStop(0, '#3C2417');
    g.addColorStop(0.28, tone);
    g.addColorStop(0.75, '#68432D');
    g.addColorStop(1, '#2D1B12');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, woodW, size);

    // Fine vertical wood grain lines
    for (let j = 0; j < 6; j++) {
      ctx.fillStyle = j % 2 === 0 ? 'rgba(30,17,10,0.22)' : 'rgba(155,105,70,0.16)';
      ctx.fillRect(x + rand() * (woodW - 2), 0, 1.2, size);
    }

    bctx.fillStyle = '#DCDCDC';
    bctx.fillRect(x, 0, woodW, size);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap };
}

export function createFabricWeaveBump(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? '#8E8E8E' : '#656565';
    ctx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(165,165,165,0.45)' : 'rgba(90,90,90,0.45)';
    ctx.fillRect(x, 0, 2, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createZoneSignTexture(titleFa: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#111216';
  ctx.fillRect(0, 0, 512, 144);

  ctx.strokeStyle = accentHex || '#C9A267';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, 492, 124);

  ctx.fillStyle = '#B91C1C';
  ctx.fillRect(24, 24, 6, 96);
  ctx.fillRect(482, 24, 6, 96);

  ctx.fillStyle = '#FAF8F5';
  const fontSize = titleFa.length > 20 ? 26 : 32;
  ctx.font = `600 ${fontSize}px Vazirmatn, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleFa, 256, 74, 430);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawWashiBackground(ctx: CanvasRenderingContext2D, w: number, h: number, base = '#EFE9DD') {
  const rand = seededRandom(512);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper fibers & atmospheric ink wash clouds
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(30,28,26,0.035)' : 'rgba(255,252,246,0.14)';
    ctx.fillRect(rand() * w, rand() * h, 18 + rand() * 80, 1 + rand() * 2);
  }
}

function drawPagodaSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
  color = '#141518',
) {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;

  const tiers = 5;
  for (let t = 0; t < tiers; t++) {
    const y = -t * 52;
    const bodyW = 92 - t * 13;
    const roofW = 148 - t * 18;

    ctx.fillRect(-bodyW / 2, y - 34, bodyW, 34);

    // Sweeping curved Japanese pagoda eaves
    ctx.beginPath();
    ctx.moveTo(-roofW / 2 - 14, y - 34);
    ctx.quadraticCurveTo(0, y - 46, roofW / 2 + 14, y - 34);
    ctx.lineTo(roofW / 2 - 8, y - 50);
    ctx.quadraticCurveTo(0, y - 56, -roofW / 2 + 8, y - 50);
    ctx.closePath();
    ctx.fill();
  }

  // Spire finial (Sorin)
  ctx.fillRect(-4, -tiers * 52 - 58, 8, 56);
  ctx.beginPath();
  ctx.arc(0, -tiers * 52 - 58, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawInkBranchesAndPetals(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fromRight: boolean,
  accentHex: string,
) {
  const rand = seededRandom(fromRight ? 301 : 302);
  ctx.save();
  ctx.strokeStyle = '#141416';
  ctx.lineCap = 'round';

  const startX = fromRight ? w : 0;
  const dir = fromRight ? -1 : 1;

  for (let b = 0; b < 5; b++) {
    ctx.lineWidth = 5 - b * 0.7;
    ctx.beginPath();
    let x = startX;
    let y = h * (0.2 + b * 0.14);
    ctx.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      x += dir * (40 + rand() * 55);
      y += (rand() - 0.62) * 55;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Drifting crimson ink petals
  ctx.fillStyle = accentHex;
  for (let p = 0; p < 34; p++) {
    const px = rand() * w;
    const py = rand() * h;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rand() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4 + rand() * 6, 2 + rand() * 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Generates bespoke, non-copyrighted monochrome manga + crimson sun/sakura murals,
 * misty sumi-e pagodas, and the backlit circular gold bonsai moon backdrop.
 */
export function createArtworkPanelTexture(
  preset: ArtworkPresetId,
  titleText = 'ARMAN NEO-TOKYO',
  accentHex = '#C81E24',
  maxAnisotropy = 2,
): THREE.CanvasTexture {
  const isVertical = preset === 'pagoda_mist' || preset === 'crimson_pagoda';
  const isSquare = preset === 'moon_bonsai';
  const w = isSquare ? 512 : isVertical ? 512 : 1024;
  const h = isSquare ? 512 : isVertical ? 1024 : 512;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const crimson = accentHex || '#C81E24';

  if (preset === 'manga_male_sun') {
    drawWashiBackground(ctx, w, h, '#F2ECE0');

    // Bold crimson rising sun disk
    const sunGrad = ctx.createRadialGradient(w * 0.62, h * 0.48, 20, w * 0.62, h * 0.48, 175);
    sunGrad.addColorStop(0, '#DF262C');
    sunGrad.addColorStop(0.86, crimson);
    sunGrad.addColorStop(1, 'rgba(185, 28, 28, 0.15)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(w * 0.62, h * 0.48, 168, 0, Math.PI * 2);
    ctx.fill();

    // Misty distant pagoda silhouette on right
    drawPagodaSilhouette(ctx, w * 0.84, h * 0.88, 0.65, 'rgba(20, 20, 24, 0.45)');

    // Original stylized monochrome ink profile portrait on left (facing right toward sun)
    ctx.save();
    // Shoulders & streetwear high-collar coat
    ctx.fillStyle = '#121316';
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h);
    ctx.lineTo(w * 0.18, h * 0.68);
    ctx.lineTo(w * 0.34, h * 0.66);
    ctx.lineTo(w * 0.44, h);
    ctx.closePath();
    ctx.fill();

    // Neck & angular anime jawline profile
    ctx.fillStyle = '#EBE4D8';
    ctx.strokeStyle = '#121316';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.25, h * 0.72);
    ctx.lineTo(w * 0.28, h * 0.56);
    ctx.lineTo(w * 0.36, h * 0.56); // chin
    ctx.lineTo(w * 0.385, h * 0.49); // lips
    ctx.lineTo(w * 0.378, h * 0.44);
    ctx.lineTo(w * 0.405, h * 0.41); // nose tip
    ctx.lineTo(w * 0.375, h * 0.34); // brow
    ctx.lineTo(w * 0.36, h * 0.24);
    ctx.lineTo(w * 0.21, h * 0.25);
    ctx.lineTo(w * 0.21, h * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sharp expressive eye & crimson iris glint
    ctx.fillStyle = '#121316';
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h * 0.365);
    ctx.lineTo(w * 0.372, h * 0.36);
    ctx.lineTo(w * 0.365, h * 0.382);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = crimson;
    ctx.beginPath();
    ctx.arc(w * 0.362, h * 0.372, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Dramatic windswept ink hair spikes
    ctx.fillStyle = '#111215';
    const spikes = [
      [0.2, 0.28, 0.08, 0.18, 0.26, 0.16],
      [0.24, 0.22, 0.16, 0.06, 0.34, 0.12],
      [0.31, 0.2, 0.33, 0.04, 0.42, 0.16],
      [0.35, 0.24, 0.46, 0.16, 0.41, 0.28],
      [0.2, 0.35, 0.06, 0.33, 0.19, 0.48],
      [0.2, 0.45, 0.09, 0.52, 0.24, 0.56],
      [0.28, 0.29, 0.35, 0.31, 0.32, 0.39],
    ];
    for (const [x1, y1, x2, y2, x3, y3] of spikes) {
      ctx.beginPath();
      ctx.moveTo(w * x1, h * y1);
      ctx.quadraticCurveTo(w * x2, h * y2, w * x3, h * y3);
      ctx.lineTo(w * 0.27, h * 0.33);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    drawInkBranchesAndPetals(ctx, w, h, true, crimson);
  } else if (preset === 'manga_female_sakura') {
    drawWashiBackground(ctx, w, h, '#EFE9DD');

    // Ink wash mountain silhouette at bottom left
    ctx.fillStyle = 'rgba(20, 21, 25, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.25, h * 0.56, w * 0.52, h);
    ctx.closePath();
    ctx.fill();

    // Original stylized ink figure facing left with flowing hair & crimson ornament
    ctx.save();
    ctx.fillStyle = '#121316';
    // Flowing dark ink hair curtain
    ctx.beginPath();
    ctx.moveTo(w * 0.62, h * 0.14);
    ctx.quadraticCurveTo(w * 0.88, h * 0.26, w * 0.92, h);
    ctx.lineTo(w * 0.56, h);
    ctx.quadraticCurveTo(w * 0.58, h * 0.55, w * 0.56, h * 0.28);
    ctx.closePath();
    ctx.fill();

    // Elegant collar & profile face
    ctx.fillStyle = '#F3EDE2';
    ctx.strokeStyle = '#121316';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.66, h * 0.76);
    ctx.lineTo(w * 0.64, h * 0.56);
    ctx.lineTo(w * 0.55, h * 0.56); // chin
    ctx.lineTo(w * 0.525, h * 0.48);
    ctx.lineTo(w * 0.51, h * 0.41); // nose
    ctx.lineTo(w * 0.54, h * 0.32);
    ctx.lineTo(w * 0.57, h * 0.22);
    ctx.lineTo(w * 0.71, h * 0.24);
    ctx.lineTo(w * 0.72, h * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Expressive crimson eye & delicate bangs
    ctx.fillStyle = crimson;
    ctx.beginPath();
    ctx.ellipse(w * 0.555, h * 0.38, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#121316';
    ctx.beginPath();
    ctx.arc(w * 0.553, h * 0.38, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Crimson Camellia / Sakura hair pin blossom
    ctx.fillStyle = crimson;
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(
        w * 0.665 + Math.cos(ang) * 14,
        h * 0.31 + Math.sin(ang) * 14,
        12,
        8,
        ang,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.fillStyle = '#F3EDE2';
    ctx.beginPath();
    ctx.arc(w * 0.665, h * 0.31, 5, 0, Math.PI * 2);
    ctx.fill();

    // Hair strands
    ctx.strokeStyle = '#111215';
    ctx.lineWidth = 4;
    for (let s = 0; s < 6; s++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.62, h * 0.19);
      ctx.quadraticCurveTo(w * (0.48 + s * 0.03), h * 0.32, w * (0.45 + s * 0.045), h * (0.58 + s * 0.05));
      ctx.stroke();
    }
    ctx.restore();

    drawInkBranchesAndPetals(ctx, w, h, false, crimson);
  } else if (preset === 'pagoda_mist') {
    drawWashiBackground(ctx, w, h, '#EAE3D5');

    // Misty atmospheric ink mountain layers
    const layers = [
      { y: 0.44, col: 'rgba(28, 30, 34, 0.22)' },
      { y: 0.58, col: 'rgba(24, 25, 29, 0.42)' },
      { y: 0.76, col: 'rgba(18, 19, 22, 0.72)' },
    ];
    layers.forEach((ly, idx) => {
      ctx.fillStyle = ly.col;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * ly.y);
      ctx.quadraticCurveTo(w * 0.3, h * (ly.y - 0.12), w * 0.55, h * (ly.y + 0.05));
      ctx.quadraticCurveTo(w * 0.82, h * (ly.y - 0.09 + idx * 0.03), w, h * ly.y);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    });

    // Subtle soft sun halo behind pagoda
    ctx.fillStyle = 'rgba(255, 250, 240, 0.55)';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.44, 110, 0, Math.PI * 2);
    ctx.fill();

    drawPagodaSilhouette(ctx, w * 0.52, h * 0.88, 1.38, '#131417');
    drawInkBranchesAndPetals(ctx, w, h, false, 'rgba(185, 28, 28, 0.75)');
  } else if (preset === 'crimson_pagoda') {
    // Deep crimson evening sky wash
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#991B1B');
    grad.addColorStop(0.55, '#C81E24');
    grad.addColorStop(1, '#3D0A0E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Bright vermilion moon disk
    ctx.fillStyle = 'rgba(255, 225, 210, 0.24)';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.34, 130, 0, Math.PI * 2);
    ctx.fill();

    drawPagodaSilhouette(ctx, w * 0.5, h * 0.92, 1.45, '#0F0F12');
    drawInkBranchesAndPetals(ctx, w, h, true, '#111215');
  } else {
    // moon_bonsai: Glowing circular warm gold moon medallion with silhouette bonsai
    ctx.fillStyle = '#111216';
    ctx.fillRect(0, 0, w, h);

    const moonGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 30, w * 0.5, h * 0.5, w * 0.45);
    moonGrad.addColorStop(0, '#FFF7DE');
    moonGrad.addColorStop(0.65, '#F2CA85');
    moonGrad.addColorStop(0.92, '#C28E45');
    moonGrad.addColorStop(1, '#111216');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, w * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted silhouette bonsai inside moon
    ctx.strokeStyle = '#181412';
    ctx.fillStyle = '#181412';
    ctx.lineCap = 'round';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(w * 0.48, h * 0.84);
    ctx.bezierCurveTo(w * 0.44, h * 0.68, w * 0.58, h * 0.58, w * 0.46, h * 0.42);
    ctx.stroke();

    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.62);
    ctx.quadraticCurveTo(w * 0.62, h * 0.58, w * 0.68, h * 0.5);
    ctx.moveTo(w * 0.47, h * 0.5);
    ctx.quadraticCurveTo(w * 0.35, h * 0.46, w * 0.3, h * 0.4);
    ctx.stroke();

    const pads = [
      [0.46, 0.38, 62, 24],
      [0.66, 0.48, 52, 20],
      [0.32, 0.4, 48, 19],
      [0.54, 0.3, 44, 18],
    ];
    for (const [px, py, rx, ry] of pads) {
      ctx.beginPath();
      ctx.ellipse(w * px, h * py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle architectural stamp seal in corner
  if (preset !== 'moon_bonsai' && titleText) {
    ctx.fillStyle = 'rgba(18, 19, 22, 0.72)';
    ctx.fillRect(24, h - 54, Math.min(w - 48, 220), 30);
    ctx.fillStyle = '#F5EFE6';
    ctx.font = '600 14px Cinzel, Vazirmatn, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText.slice(0, 22), 34, h - 39);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
