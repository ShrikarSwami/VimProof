"use client";
// The Valon Marqs "PROOF OF WORK" check card, drawn on canvas.
// Anatomy copied from the live Receipts cards (DESIGN_LANGUAGE.md section 4). Units are a 1080x1920 frame.

// No red: on a money card, red reads as a loss. Green (money in) leads, then gold (a win, and close to
// the brand's petal), purple, and white. No blue: it disappears on the navy background.
export type Accent = "green" | "gold" | "purple" | "white";

export const ACCENTS: Record<Accent, string> = {
  green: "#2E9E5B",
  gold: "#C9A24A",
  purple: "#7B4FC9",
  white: "#EDEBE0",
};

// Lifted shades for the amount, captions and small text, so they stay readable on card-black.
export const ACCENT_TEXT: Record<Accent, string> = {
  green: "#3DBA6E",
  gold: "#D9B45E",
  purple: "#A07CE6",
  white: "#EDEBE0",
};

export const CARD_BLACK = "#011C3A";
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
  g.addColorStop(0.45, "rgba(1,28,58,0.55)");
  g.addColorStop(1, "rgba(1,28,58,0.35)");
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
  ctx.shadowColor = "rgba(1,28,58,0.45)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillText(d.amount, 540, 1110);
  ctx.restore();

  // Pay to the order of
  ctx.fillStyle = "rgba(245,242,234,0.75)";
  ctx.font = `italic 400 34px ${fonts.garamond}`;
  ctx.fillText("Pay to the order of:", 540, 1190);
  roundRect(ctx, 90, 1218, 900, 118, 59);
  ctx.fillStyle = "rgba(1,28,58,0.82)";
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

// ---------- edit cards (1080x1920 units) ----------

export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

const easeOut = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);

function cardBase(ctx: CanvasRenderingContext2D, accent: Accent, assets: CardAssets, showMark = true) {
  ctx.fillStyle = CARD_BLACK;
  ctx.fillRect(0, 0, 1080, 1920);
  globe(ctx, 540, 960, 470, ACCENTS[accent], 0.08);
  if (showMark) {
    const wm = assets.wordmark;
    const w = 420;
    ctx.drawImage(wm, 540 - w / 2, 110, w, (wm.height / wm.width) * w);
  }
}

/** Opener: "PROOF OF WORK", then "CONGRATS {NAME}" with the stats. t in seconds. */
export const OPENER_SEC = 3.6;
export function drawOpener(ctx: CanvasRenderingContext2D, d: CardData, accent: Accent, fonts: Fonts, assets: CardAssets, t: number) {
  const A = ACCENT_TEXT[accent];
  cardBase(ctx, accent, assets);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (t < 1.3) {
    const k = easeOut(t / 0.5);
    const out = t > 1.1 ? 1 - (t - 1.1) / 0.2 : 1;
    ctx.globalAlpha = k * out;
    ctx.fillStyle = CREAM;
    ctx.font = `260px ${fonts.bebas}`;
    ctx.fillText("PROOF OF", 540, 900 - (1 - k) * 40);
    ctx.fillText("WORK", 540, 1140 - (1 - k) * 40);
    ctx.fillStyle = A;
    ctx.fillRect(540 - 180 * k, 1200, 360 * k, 4);
  } else {
    const u = t - 1.3;
    const a1 = easeOut(u / 0.4);
    const a2 = easeOut((u - 0.35) / 0.4);
    const a3 = easeOut((u - 0.7) / 0.45);
    ctx.globalAlpha = a1;
    ctx.fillStyle = CREAM;
    ctx.font = `200px ${fonts.bebas}`;
    ctx.fillText("CONGRATS,", 540, 640 - (1 - a1) * 30);
    ctx.globalAlpha = a2;
    ctx.fillStyle = A;
    const nameUp = d.name.toUpperCase();
    fitFont(ctx, nameUp, fonts.bebas, 150, 940);
    ctx.fillText(nameUp, 540, 810 - (1 - a2) * 30);
    ctx.globalAlpha = a3;
    ctx.fillStyle = "rgba(245,242,234,0.75)";
    ctx.font = `italic 400 48px ${fonts.garamond}`;
    ctx.fillText("Just what hit the account:", 540, 960);
    ctx.fillStyle = A;
    fitFont(ctx, d.amount, fonts.anton, 280, 940);
    ctx.save();
    ctx.shadowColor = "rgba(1,28,58,0.5)";
    ctx.shadowBlur = 20;
    ctx.fillText(d.amount, 540, 1260 - (1 - a3) * 30);
    ctx.restore();
    ctx.fillStyle = CREAM;
    ctx.font = `700 50px ${fonts.garamond}`;
    ctx.fillText(`in ${d.workLine}.`, 540, 1350);
    ctx.fillStyle = "rgba(245,242,234,0.6)";
    ctx.font = `italic 400 38px ${fonts.garamond}`;
    ctx.fillText(d.period, 540, 1420);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = A;
  ctx.font = `600 40px ${fonts.garamond}`;
  spaced(ctx, "EARN YOUR SEAT.", 540, 1760, 12);
  ctx.restore();
}

/** Title card before each answer: "QUESTION 02 / 05" + the question. */
export const TITLE_SEC = 1.8;
export function drawTitleCard(ctx: CanvasRenderingContext2D, n: number, total: number, text: string, accent: Accent, fonts: Fonts, assets: CardAssets, t: number) {
  const A = ACCENT_TEXT[accent];
  cardBase(ctx, accent, assets);
  const k = easeOut(t / 0.45);
  ctx.save();
  ctx.textAlign = "center";
  ctx.globalAlpha = k;
  ctx.fillStyle = A;
  ctx.font = `600 40px ${fonts.garamond}`;
  spaced(ctx, `QUESTION ${String(n).padStart(2, "0")} / ${String(total).padStart(2, "0")}`, 540, 700, 12);
  ctx.fillRect(540 - 120, 730, 240, 3);
  ctx.fillStyle = CREAM;
  ctx.font = `128px ${fonts.bebas}`;
  let lines = wrapLines(ctx, text.toUpperCase(), 940);
  let size = 128;
  while (lines.length > 5 && size > 80) {
    size -= 12;
    ctx.font = `${size}px ${fonts.bebas}`;
    lines = wrapLines(ctx, text.toUpperCase(), 940);
  }
  const lh = size * 1.02;
  lines.forEach((l, i) => ctx.fillText(l, 540, 880 + i * lh + (1 - k) * 40));
  ctx.restore();
}
