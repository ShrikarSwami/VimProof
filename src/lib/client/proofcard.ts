"use client";
// The Valon Marqs "PROOF OF WORK" check card, drawn on canvas.
// Anatomy copied from the live Receipts cards (DESIGN_LANGUAGE.md section 4). Units are a 1080x1920 frame.

export type Accent = "red" | "blue" | "green" | "white";

export const ACCENTS: Record<Accent, string> = {
  red: "#E0544C",
  blue: "#3A6BD4",
  green: "#1A6B3A",
  white: "#EDEBE0",
};

// Green is dark on card-black. Captions and small text get a lifted version so they stay readable.
export const ACCENT_TEXT: Record<Accent, string> = {
  red: "#E0544C",
  blue: "#5A86E0",
  green: "#3FA66A",
  white: "#EDEBE0",
};

export const CARD_BLACK = "#171411";
export const CREAM = "#F5F2EA";

export type CardData = {
  name: string;
  amount: string; // "$16,137"
  period: string; // "12/8 – 12/14/26"
  workLine: string; // "one week of work"
};

export type Fonts = { bebas: string; anton: string; garamond: string };

export function readFonts(): Fonts {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fb: string) => css.getPropertyValue(name).trim() || fb;
  return {
    bebas: v("--font-bebas", "'Bebas Neue', Impact, sans-serif"),
    anton: v("--font-anton", "Anton, Impact, sans-serif"),
    garamond: v("--font-garamond", "'EB Garamond', Georgia, serif"),
  };
}

export async function loadFonts(f: Fonts) {
  if (!document.fonts?.load) return;
  await Promise.all([
    document.fonts.load(`100px ${f.bebas}`),
    document.fonts.load(`100px ${f.anton}`),
    document.fonts.load(`600 40px ${f.garamond}`),
    document.fonts.load(`italic 700 40px ${f.garamond}`),
    document.fonts.load(`italic 400 40px ${f.garamond}`),
    document.fonts.load(`700 40px ${f.garamond}`),
  ]).catch(() => undefined);
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(src: string): Promise<HTMLImageElement> {
  if (!imageCache.has(src)) {
    imageCache.set(
      src,
      new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      }),
    );
  }
  return imageCache.get(src)!;
}

/** Recolor a transparent PNG (the petal wordmark) to any flat color. */
export function tint(img: HTMLImageElement, color: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const x = c.getContext("2d")!;
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

export type CardAssets = { wordmark: HTMLCanvasElement; jet: HTMLImageElement | null };

export async function loadCardAssets(): Promise<CardAssets> {
  const [wm, jet] = await Promise.all([loadImage("/brand/wordmark-petal.png"), loadImage("/brand/jet-team.jpg").catch(() => null)]);
  return { wordmark: tint(wm, CREAM), jet };
}

/** Letter-spaced text. Canvas letterSpacing isn't everywhere yet, so draw glyph by glyph. */
export function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, align: "left" | "center" | "right" = "center") {
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
  const prev = ctx.textAlign;
  ctx.textAlign = "left";
  chars.forEach((c, i) => {
    ctx.fillText(c, cx, y);
    cx += widths[i] + spacing;
  });
  ctx.textAlign = prev;
  return total;
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, family: string, start: number, maxW: number, weight = "") {
  let size = start;
  ctx.font = `${weight} ${size}px ${family}`.trim();
  while (size > 20 && ctx.measureText(text).width > maxW) {
    size -= 4;
    ctx.font = `${weight} ${size}px ${family}`.trim();
  }
  return size;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function globe(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  for (let i = 0; i <= 6; i++) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, (r * i) / 6, r, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = -2; i <= 2; i++) {
    const y = cy + (r * i) / 3;
    const half = Math.sqrt(Math.max(0, r * r - (y - cy) * (y - cy)));
    ctx.beginPath();
    ctx.moveTo(cx - half, y);
    ctx.lineTo(cx + half, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function globeIcon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.ellipse(x, y, r * 0.45, r, 0, 0, Math.PI * 2);
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.stroke();
  ctx.restore();
}

function igGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.09;
  roundRect(ctx, x, y, size, size, size * 0.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size * 0.24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x + size * 0.77, y + size * 0.23, size * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Grayscale, dark photo fading up from the bottom (site .vm-photo treatment). */
function bottomPhoto(ctx: CanvasRenderingContext2D, jet: HTMLImageElement | null, top: number) {
  if (!jet) return;
  const W = 1080;
  const H = 1920 - top;
  const scale = Math.max(W / jet.naturalWidth, H / jet.naturalHeight);
  const dw = jet.naturalWidth * scale;
  const dh = jet.naturalHeight * scale;
  ctx.save();
  ctx.filter = "grayscale(1) brightness(0.55) contrast(1.05)";
  ctx.globalAlpha = 0.85;
  ctx.drawImage(jet, (W - dw) / 2, top + (H - dh) / 2, dw, dh);
  ctx.restore();
  // Safari ignores ctx.filter; a dark wash keeps it on-brand either way.
  const g = ctx.createLinearGradient(0, top, 0, 1920);
  g.addColorStop(0, CARD_BLACK);
  g.addColorStop(0.45, "rgba(23,20,17,0.55)");
  g.addColorStop(1, "rgba(23,20,17,0.35)");
  ctx.fillStyle = g;
  ctx.fillRect(0, top, W, H);
  ctx.save();
  ctx.globalCompositeOperation = "saturation";
  ctx.fillStyle = "#000";
  ctx.fillRect(0, top, W, H);
  ctx.restore();
}

/**
 * Full proof card in a 1080x1920 coordinate space. The caller scales the context for other sizes.
 * `alpha` lets the video end-card fade in.
 */
export function drawProofCard(ctx: CanvasRenderingContext2D, d: CardData, accent: Accent, fonts: Fonts, assets: CardAssets, opts: { background?: boolean } = {}) {
  const A = ACCENTS[accent];
  const AT = ACCENT_TEXT[accent];
  ctx.save();
  ctx.textBaseline = "alphabetic";
  if (opts.background !== false) {
    ctx.fillStyle = CARD_BLACK;
    ctx.fillRect(0, 0, 1080, 1920);
    bottomPhoto(ctx, assets.jet, 1180);
  }
  globe(ctx, 540, 1000, 470, A, 0.1);

  // Wordmark
  const wm = assets.wordmark;
  const wmW = 560;
  const wmH = (wm.height / wm.width) * wmW;
  ctx.drawImage(wm, 540 - wmW / 2, 92, wmW, wmH);

  // Eyebrow
  ctx.fillStyle = AT;
  ctx.font = `600 30px ${fonts.garamond}`;
  spaced(ctx, "BUILT FOR WHAT’S NEXT.", 540, 330, 9);
  ctx.fillRect(540 - 220, 346, 440, 2);

  // PROOF OF / WORK
  ctx.fillStyle = CREAM;
  ctx.textAlign = "center";
  ctx.font = `236px ${fonts.bebas}`;
  ctx.fillText("PROOF OF", 540, 560);
  ctx.fillText("WORK", 540, 770);

  // Pay period row
  ctx.font = `italic 400 34px ${fonts.garamond}`;
  ctx.fillStyle = "rgba(245,242,234,0.78)";
  globeIcon(ctx, 96, 828, 14, "rgba(245,242,234,0.78)");
  ctx.textAlign = "left";
  ctx.fillText("Pay Period:", 124, 840);
  ctx.textAlign = "right";
  ctx.fillText(d.period, 1000, 840);
  ctx.fillStyle = A;
  ctx.fillRect(80, 860, 920, 2);

  // Amount
  ctx.textAlign = "center";
  ctx.fillStyle = AT;
  fitFont(ctx, d.amount, fonts.anton, 250, 900);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillText(d.amount, 540, 1110);
  ctx.restore();

  // Pay to the order of
  ctx.fillStyle = "rgba(245,242,234,0.75)";
  ctx.font = `italic 400 34px ${fonts.garamond}`;
  ctx.fillText("Pay to the order of:", 540, 1190);
  roundRect(ctx, 90, 1218, 900, 118, 59);
  ctx.fillStyle = "rgba(23,20,17,0.82)";
  ctx.fill();
  ctx.strokeStyle = A;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = CREAM;
  fitFont(ctx, d.name, fonts.garamond, 66, 820, "italic 700");
  ctx.fillText(d.name, 540, 1300);

  // Disclaimer
  ctx.font = `700 44px ${fonts.garamond}`;
  ctx.fillText("Not projected. Not revenue.", 540, 1430);
  const lead = "Just what hit the account after ";
  const tail = `${d.workLine}.`;
  ctx.font = `400 36px ${fonts.garamond}`;
  const lw = ctx.measureText(lead).width;
  ctx.font = `700 36px ${fonts.garamond}`;
  const tw = ctx.measureText(tail).width;
  const sx = 540 - (lw + tw) / 2;
  ctx.textAlign = "left";
  ctx.font = `400 36px ${fonts.garamond}`;
  ctx.fillStyle = "rgba(245,242,234,0.85)";
  ctx.fillText(lead, sx, 1488);
  ctx.font = `700 36px ${fonts.garamond}`;
  ctx.fillStyle = CREAM;
  ctx.fillText(tail, sx + lw, 1488);

  ctx.fillStyle = A;
  ctx.fillRect(80, 1546, 920, 2);

  // Sign-off
  ctx.fillStyle = AT;
  ctx.font = `600 58px ${fonts.garamond}`;
  spaced(ctx, "EARN YOUR SEAT.", 540, 1670, 16);

  ctx.font = `600 40px ${fonts.garamond}`;
  ctx.fillStyle = CREAM;
  ctx.textAlign = "left";
  const handle = "valonmarqs";
  const hw = ctx.measureText(handle).width;
  const hx = 540 - (hw + 56) / 2;
  igGlyph(ctx, hx, 1716, 38, CREAM);
  ctx.fillText(handle, hx + 56, 1748);
  ctx.restore();
}

export async function proofCardPng(d: CardData, accent: Accent): Promise<Blob> {
  const fonts = readFonts();
  await loadFonts(fonts);
  const assets = await loadCardAssets();
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1920;
  drawProofCard(c.getContext("2d")!, d, accent, fonts, assets);
  return await new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("png failed"))), "image/png"));
}
