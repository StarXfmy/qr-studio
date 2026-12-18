import QRCodeStyling, {
  type Options as QROptions,
  type DotType as LibDotType,
  type CornerSquareType as LibCornerSquareType,
  type CornerDotType as LibCornerDotType,
} from 'qr-code-styling';
import qrcode from 'qrcode-generator';
import type { Design, Ecl, Complexity } from './design';
import { DESIGN_BASE } from './design';

const COMPLEXITY_EXTRA: Record<Complexity, number> = {
  auto: 0,
  high: 2,
  higher: 4,
  extreme: 6,
};

export const COMPLEXITY_LABEL: Record<Complexity, string> = {
  auto: '自动（按内容定）',
  high: '更密 +2',
  higher: '更密 +4',
  extreme: '极限 +6',
};

export const ECL_LABEL: Record<Ecl, string> = {
  L: '低 · 可损 7%',
  M: '标准 · 可损 15%',
  Q: '较高 · 可损 25%',
  H: '最高 · 可损 30%',
};

/** 二维码矩阵的版本号（1-40），基于内容与纠错等级自动算出 */
function baseTypeNumber(data: string, ecl: Ecl): number {
  const qr = qrcode(0, ecl);
  qr.addData(data);
  qr.make();
  return (qr.getModuleCount() - 17) / 4;
}

/**
 * 强制抬高版本号让图案更密（复杂度选项）。
 * 数据本身需要的版本加上增量，封顶 40。
 */
export function resolveTypeNumber(design: Design, data: string): number {
  const extra = COMPLEXITY_EXTRA[design.complexity] || 0;
  if (extra === 0) return 0;
  const base = baseTypeNumber(data, design.ecl);
  return Math.min(40, Math.max(1, base + extra));
}

function px(base: number, size: number): number {
  return Math.round((base / DESIGN_BASE) * size);
}

/** 预览用的基准边长（CSS 像素） */
export const PREVIEW_PX = 220;

export function buildQROptions(design: Design, data: string, size: number): QROptions {
  const gradient =
    design.colorMode === 'solid'
      ? undefined
      : {
          type: design.colorMode,
          rotation: (design.gradientRotation * Math.PI) / 180,
          colorStops: [
            { offset: 0, color: design.gradientFrom },
            { offset: 1, color: design.gradientTo },
          ],
        };

  const dotColor = design.colorMode === 'solid' ? design.dotColor : undefined;

  return {
    width: size,
    height: size,
    type: 'canvas',
    shape: 'square',
    data,
    margin: Math.round((design.margin / 100) * size),
    image: design.logo || undefined,
    qrOptions: {
      typeNumber: resolveTypeNumber(design, data) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31 | 32 | 33 | 34 | 35 | 36 | 37 | 38 | 39 | 40,
      mode: 'Byte',
      errorCorrectionLevel: design.ecl,
    },
    imageOptions: {
      hideBackgroundDots: design.hideDotsUnderLogo,
      imageSize: design.logoSize,
      margin: px(design.logoMargin, size),
      crossOrigin: 'anonymous',
      saveAsBlob: true,
    },
    dotsOptions: {
      type: design.dotType as LibDotType,
      color: dotColor,
      gradient,
    },
    cornersSquareOptions: {
      type: design.cornerSquareType as LibCornerSquareType,
      color: design.useCustomCornerColor ? design.cornerColor : dotColor,
      gradient: design.useCustomCornerColor ? undefined : gradient,
    },
    cornersDotOptions: {
      type: design.cornerDotType as LibCornerDotType,
      color: design.useCustomCornerColor ? design.cornerDotColor : dotColor,
      gradient: design.useCustomCornerColor ? undefined : gradient,
    },
    backgroundOptions: {
      color: design.cardEnabled || design.transparentBg ? 'transparent' : design.bgColor,
      round: 0,
    },
  };
}

export async function makeQRBlob(design: Design, data: string, size: number, extension: 'png' | 'svg'): Promise<Blob> {
  if (!data) throw new Error('URL 为空');
  const qr = new QRCodeStyling(buildQROptions(design, data, size));
  const raw = await qr.getRawData(extension);
  if (!raw) throw new Error('生成失败');
  if (raw instanceof Blob) return raw;
  return new Blob([raw as unknown as BlobPart], { type: extension === 'svg' ? 'image/svg+xml' : 'image/png' });
}

export interface CardLayout {
  totalWidth: number;
  totalHeight: number;
  qrX: number;
  qrY: number;
  qrSize: number;
  titleCenterY: number;
  titleSize: number;
  showTitle: boolean;
  radius: number;
  borderWidth: number;
  padding: number;
}

export function cardLayout(design: Design, size: number): CardLayout {
  const padding = design.cardEnabled ? px(design.cardPadding, size) : 0;
  const titleSize = Math.round(size * 0.07);
  const showTitle = design.cardEnabled && design.cardTitle.trim().length > 0;
  const titleBox = showTitle ? Math.round(titleSize * 1.5) : 0;
  const totalWidth = size + padding * 2;
  const totalHeight = size + padding * 2 + titleBox;
  const isTop = design.cardTitlePos === 'top';
  const qrY = padding + (isTop && showTitle ? titleBox : 0);
  const titleCenterY = isTop
    ? padding + titleBox / 2
    : padding + size + titleBox / 2;
  return {
    totalWidth,
    totalHeight,
    qrX: padding,
    qrY,
    qrSize: size,
    titleCenterY,
    titleSize,
    showTitle,
    radius: px(design.cardRadius, size),
    borderWidth: design.cardEnabled ? px(design.cardBorderWidth, size) : 0,
    padding,
  };
}

export interface RenderedResult {
  blob: Blob;
  width: number;
  height: number;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = src;
  });
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function renderCardPng(design: Design, data: string, size: number): Promise<RenderedResult> {
  const qrBlob = await makeQRBlob(design, data, size, 'png');
  if (!design.cardEnabled) {
    return { blob: qrBlob, width: size, height: size };
  }
  const qrUrl = URL.createObjectURL(qrBlob);
  try {
    const qrImg = await loadImage(qrUrl);
    const layout = cardLayout(design, size);
    const canvas = document.createElement('canvas');
    canvas.width = layout.totalWidth;
    canvas.height = layout.totalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 不可用');

    const r = layout.radius;
    roundRectPath(ctx, 0, 0, canvas.width, canvas.height, r);
    ctx.fillStyle = design.cardBg;
    ctx.fill();

    if (layout.borderWidth > 0) {
      const half = layout.borderWidth / 2;
      ctx.lineWidth = layout.borderWidth;
      ctx.strokeStyle = design.cardBorderColor;
      roundRectPath(ctx, half, half, canvas.width - layout.borderWidth, canvas.height - layout.borderWidth, Math.max(0, r - half));
      ctx.stroke();
    }

    ctx.drawImage(qrImg, layout.qrX, layout.qrY, layout.qrSize, layout.qrSize);

    if (layout.showTitle) {
      ctx.fillStyle = design.cardTitleColor;
      ctx.font = `600 ${layout.titleSize}px system-ui, -apple-system, "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(design.cardTitle, canvas.width / 2, layout.titleCenterY, canvas.width - layout.padding * 2);
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('导出 PNG 失败'))), 'image/png');
    });
    return { blob, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(qrUrl);
  }
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function renderCardSvg(design: Design, data: string, size: number): Promise<RenderedResult> {
  const qrBlob = await makeQRBlob(design, data, size, 'svg');
  if (!design.cardEnabled) {
    return { blob: qrBlob, width: size, height: size };
  }
  const qrText = await qrBlob.text();
  const layout = cardLayout(design, size);
  const W = layout.totalWidth;
  const H = layout.totalHeight;

  const startIdx = qrText.indexOf('<svg');
  const endIdx = qrText.lastIndexOf('</svg>');
  const inner = startIdx >= 0 && endIdx > startIdx ? qrText.slice(startIdx, endIdx + 6) : '';

  const border = layout.borderWidth > 0
    ? `<rect x="${layout.borderWidth / 2}" y="${layout.borderWidth / 2}" width="${W - layout.borderWidth}" height="${H - layout.borderWidth}" rx="${Math.max(0, layout.radius - layout.borderWidth / 2)}" fill="none" stroke="${escapeXml(design.cardBorderColor)}" stroke-width="${layout.borderWidth}"/>`
    : '';

  const title = layout.showTitle
    ? `<text x="${W / 2}" y="${layout.titleCenterY}" text-anchor="middle" dominant-baseline="central" font-family='system-ui, -apple-system, "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif' font-size="${layout.titleSize}" font-weight="600" fill="${escapeXml(design.cardTitleColor)}">${escapeXml(design.cardTitle)}</text>`
    : '';

  const svg =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<rect x="0" y="0" width="${W}" height="${H}" rx="${layout.radius}" fill="${escapeXml(design.cardBg)}"/>` +
    border +
    `<g transform="translate(${layout.qrX}, ${layout.qrY})">${inner}</g>` +
    title +
    `</svg>`;

  return { blob: new Blob([svg], { type: 'image/svg+xml' }), width: W, height: H };
}
