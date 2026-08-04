// Motor de render: dibuja Portada (1080x500) y Miniatura (910x500) en <canvas>.
// Mismo mecanismo que el generador de La Tribuna (foto arrastrable + zoom, export a WebP),
// con el sistema visual de Cedetrabajo (paleta institucional, DM Serif Display, capasuperpuesta).

const PORTADA_W = 1080;
const PORTADA_H = 500;
const MINI_W = 910;
const MINI_H = 500;

const PALETTE = {
  rojo:           { hex: '#A40E2B', label: 'Rojo institucional' },
  azul:           { hex: '#004282', label: 'Azul institucional' },
  petroleoOscuro: { hex: '#002B3E', label: 'Azul petróleo oscuro' },
  petroleoMedio:  { hex: '#004A63', label: 'Azul petróleo medio' },
  vino:           { hex: '#631210', label: 'Rojo vino oscuro' },
  blanco:         { hex: '#FFFFFF', label: 'Blanco' },
};

const ASSETS = {
  capasuperpuesta: 'assets/img/capasuperpuesta.png',
  logoBlancoV: 'assets/img/logo-blanco-v.png',
  logoNegroV: 'assets/img/logo-negro-v.png',
  logoColorV: 'assets/img/logo-color-v.png',
};

// Escala física de la plantilla oficial (PlantillaCDT.pptm: 8640763 x 4679950 EMU = 24 x 13 cm),
// usada para respetar medidas en cm pedidas por Cedetrabajo (p.ej. el tope de tamaño del logo).
const PX_POR_CM = PORTADA_H / 13;

const imageCache = {};
function loadImage(src) {
  if (imageCache[src]) return imageCache[src];
  imageCache[src] = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
  return imageCache[src];
}

async function preloadAssets() {
  await Promise.all(Object.values(ASSETS).map(loadImage));
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
}

// Dibuja una imagen (textura, logo) tipo "cover" centrada, sin recorte manual.
function drawCoverCentered(ctx, img, dx, dy, dw, dh) {
  const srcRatio = img.width / img.height;
  const dstRatio = dw / dh;
  let sw, sh, sx, sy;
  if (srcRatio > dstRatio) {
    sh = img.height; sw = sh * dstRatio; sx = (img.width - sw) / 2; sy = 0;
  } else {
    sw = img.width; sh = sw / dstRatio; sx = 0; sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

// Ajusta una imagen dentro de una caja (tipo "contain"), centrada, con acolchado opcional.
function drawContainCentered(ctx, img, x, y, w, h, paddingFrac = 0) {
  const px = w * paddingFrac, py = h * paddingFrac;
  const bx = x + px, by = y + py, bw = w - px * 2, bh = h - py * 2;
  const srcRatio = img.width / img.height;
  const boxRatio = bw / bh;
  let dw, dh;
  if (srcRatio > boxRatio) { dw = bw; dh = dw / srcRatio; }
  else { dh = bh; dw = dh * srcRatio; }
  ctx.drawImage(img, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh);
}

// Dibuja la foto del usuario tipo "cover" con foco/zoom ajustable (focalX/focalY 0..1, zoom>=1).
function drawPhotoFocal(ctx, img, dx, dy, dw, dh, focal) {
  const { zoom = 1, focalX = 0.5, focalY = 0.5 } = focal || {};
  const dstRatio = dw / dh;
  let baseW, baseH;
  if (img.width / img.height > dstRatio) { baseH = img.height; baseW = baseH * dstRatio; }
  else { baseW = img.width; baseH = baseW / dstRatio; }
  const sw = baseW / zoom, sh = baseH / zoom;
  let sx = focalX * img.width - sw / 2;
  let sy = focalY * img.height - sh / 2;
  sx = Math.max(0, Math.min(img.width - sw, sx));
  sy = Math.max(0, Math.min(img.height - sh, sy));
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function hexToRgba(hex, alpha) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

// Degradado vertical (de transparente a `color`) para legibilidad de texto sobre foto.
function drawGradient(ctx, x, y, w, h, color, fromAlpha, toAlpha, rampFraction) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (rampFraction && rampFraction > 0 && rampFraction < 1) {
    g.addColorStop(0, hexToRgba(color, fromAlpha));
    g.addColorStop(rampFraction, hexToRgba(color, toAlpha));
    g.addColorStop(1, hexToRgba(color, toAlpha));
  } else {
    g.addColorStop(0, hexToRgba(color, fromAlpha));
    g.addColorStop(1, hexToRgba(color, toAlpha));
  }
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

function wrap(ctx, text, maxW) {
  const words = (text || '').split(/\s+/).filter(Boolean);
  const lines = []; let line = '';
  for (const wd of words) {
    const test = line ? line + ' ' + wd : wd;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = wd; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

function paragraph(ctx, text, x, y, maxW, font, color, lh, align) {
  ctx.save();
  ctx.font = font; ctx.fillStyle = color;
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
  const lines = wrap(ctx, text, maxW);
  lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * lh));
  ctx.restore();
  return { lastBaseline: y + (lines.length - 1) * lh, lines: lines.length };
}

function roundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Crédito de la foto: texto en fuente, con respaldo oscuro semitransparente para
// garantizar contraste sin importar qué tan clara sea la foto de fondo.
function drawCreditText(ctx, text, x, y, opts = {}) {
  if (!text) return;
  const { size = 16, color = '#FFFFFF', font = "'DM Sans', sans-serif" } = opts;
  ctx.save();
  ctx.font = `500 ${size}px ${font}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const w = ctx.measureText(text).width;
  const padX = size * 0.6;
  const padTop = size * 0.75;
  const padBottom = size * 0.35;
  roundedRectPath(ctx, x - padX, y - padTop, w + padX * 2, padTop + padBottom, (padTop + padBottom) / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();

  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

async function drawFondo(ctx, w, h, { photo, focal }) {
  ctx.fillStyle = '#12181c';
  ctx.fillRect(0, 0, w, h);
  if (photo) drawPhotoFocal(ctx, photo, 0, 0, w, h, focal);
  const textura = await loadImage(ASSETS.capasuperpuesta);
  ctx.save();
  ctx.globalAlpha = 0.5;
  drawCoverCentered(ctx, textura, 0, 0, w, h);
  ctx.restore();
}

// =====================================================================
// Portada (1080x500): foto + capasuperpuesta + logo. Sin texto personalizado
// (el título editorial solo aparece en el banner de la miniatura).
// =====================================================================
async function dibujarPortada(canvas, { photo, focal, credito }) {
  canvas.width = PORTADA_W; canvas.height = PORTADA_H;
  const ctx = canvas.getContext('2d');
  await preloadAssets();

  await drawFondo(ctx, PORTADA_W, PORTADA_H, { photo, focal });

  // Logo: blanco encima, negro debajo 2% más grande (a modo de sombra/contorno) para que
  // no desaparezca si el recorte de foto que quede detrás es claro o blanco.
  // Tope: 2 cm reales, según la escala física de la plantilla oficial (500px = 13cm).
  const logoW_blanco = await loadImage(ASSETS.logoBlancoV);
  const logoW_negro = await loadImage(ASSETS.logoNegroV);
  const LOGO_MAX_CM = 2;
  const maxPx = LOGO_MAX_CM * PX_POR_CM;
  const aspect = logoW_blanco.width / logoW_blanco.height;
  const whiteW = aspect >= 1 ? maxPx : maxPx * aspect;
  const whiteH = aspect >= 1 ? maxPx / aspect : maxPx;
  const blackW = whiteW * 1.02, blackH = whiteH * 1.02;
  const margin = 32;
  const cx = PORTADA_W - margin - whiteW / 2;
  const cy = PORTADA_H - margin - whiteH / 2;
  ctx.drawImage(logoW_negro, cx - blackW / 2, cy - blackH / 2, blackW, blackH);
  ctx.drawImage(logoW_blanco, cx - whiteW / 2, cy - whiteH / 2, whiteW, whiteH);

  // Crédito de la foto: al lado izquierdo, a la misma altura que el logo.
  const creditoSize = 16;
  drawCreditText(ctx, credito, margin, cy + creditoSize * 0.2, { size: creditoSize });
}

// =====================================================================
// Miniatura (910x500): foto + capasuperpuesta + panel de logo + banner de color.
// Ancho fijo (proporciones de la plantilla PlantillaCDT.pptm), alto dinámico
// según el número de líneas del título.
// =====================================================================
const MINI_BANNER_LEFT_FRAC = 0.508;      // el banner ocupa desde aquí hasta el borde derecho
const MINI_WHITE_ASPECT = 1208360 / 1370692; // ancho/alto del panel blanco, tomado de la plantilla
const MINI_MIN_H_FRAC = 0.293;            // alto mínimo del banner (piso de la plantilla original)
const MINI_MAX_H_FRAC = 0.62;             // alto máximo antes de encoger la fuente
const MINI_PAD_X = 24, MINI_PAD_Y = 22;

async function dibujarMiniatura(canvas, { photo, focal, titulo, color = 'azul' }) {
  canvas.width = MINI_W; canvas.height = MINI_H;
  const ctx = canvas.getContext('2d');
  await preloadAssets();

  await drawFondo(ctx, MINI_W, MINI_H, { photo, focal });

  const bannerX = Math.round(MINI_W * MINI_BANNER_LEFT_FRAC);
  const bannerW = MINI_W - bannerX;
  const contentW = bannerW - MINI_PAD_X * 2;
  const text = titulo || 'Título de la nota';

  const minH = MINI_H * MINI_MIN_H_FRAC;
  const maxH = MINI_H * MINI_MAX_H_FRAC;

  let f = 1, size = 27, lh = size * 1.22, lines = 1, bannerH = minH;
  for (let i = 0; i < 10; i++) {
    size = 27 * f; lh = size * 1.22;
    ctx.font = `400 ${size}px 'DM Serif Display'`;
    lines = wrap(ctx, text, contentW).length;
    bannerH = Math.max(minH, lines * lh + MINI_PAD_Y * 2);
    if (bannerH <= maxH || f <= 0.55) break;
    f -= 0.06;
  }
  bannerH = Math.min(bannerH, maxH);

  const bannerY = MINI_H - bannerH;
  const whiteW = Math.max(96, Math.min(220, bannerH * MINI_WHITE_ASPECT));
  const whiteX = bannerX - whiteW;

  // Panel blanco (logo) — semitransparente, deja asomar apenas la foto detrás.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(whiteX, bannerY, whiteW, bannerH);
  const logo = await loadImage(ASSETS.logoColorV);
  drawContainCentered(ctx, logo, whiteX, bannerY, whiteW, bannerH, 0.14);

  // Banner de color con el título.
  const bannerColor = (PALETTE[color] || PALETTE.azul).hex;
  ctx.fillStyle = hexToRgba(bannerColor, 0.9);
  ctx.fillRect(bannerX, bannerY, bannerW, bannerH);

  const blockH = lines * lh;
  const firstBaseline = bannerY + (bannerH - blockH) / 2 + size * 0.85;
  paragraph(ctx, text, bannerX + MINI_PAD_X, firstBaseline, contentW,
    `400 ${size}px 'DM Serif Display'`, '#FFFFFF', lh);
}

// Exporta el canvas a WebP, bajando calidad (y si hace falta, tamaño) hasta quedar bajo maxBytes.
function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

async function exportarWebp(canvas, maxBytes = 220 * 1024) {
  let quality = 0.9;
  let blob = await canvasToBlob(canvas, 'image/webp', quality);
  while (blob.size > maxBytes && quality > 0.4) {
    quality -= 0.08;
    blob = await canvasToBlob(canvas, 'image/webp', quality);
  }
  if (blob.size <= maxBytes) return blob;

  let scale = 0.9;
  let work = canvas;
  while (blob.size > maxBytes && scale > 0.4) {
    const scaled = document.createElement('canvas');
    scaled.width = Math.round(canvas.width * scale);
    scaled.height = Math.round(canvas.height * scale);
    scaled.getContext('2d').drawImage(canvas, 0, 0, scaled.width, scaled.height);
    work = scaled;
    quality = 0.9;
    blob = await canvasToBlob(work, 'image/webp', quality);
    while (blob.size > maxBytes && quality > 0.4) {
      quality -= 0.08;
      blob = await canvasToBlob(work, 'image/webp', quality);
    }
    scale -= 0.1;
  }
  return blob;
}

function descargarBlob(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
