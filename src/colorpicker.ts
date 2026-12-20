type Rgb = { r: number; g: number; b: number };
type Hsl = { h: number; s: number; l: number };

const PRESETS = [
  '#000000', '#1a1a1a', '#6b6156', '#ffffff',
  '#d97324', '#c0392b', '#e67e22', '#f1c40f',
  '#2f7d5b', '#16a34a', '#0ea5e9', '#1d4ed8',
  '#7c3aed', '#db2777', '#8a4b16', '#f5f7ff',
];

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function normHex(raw: string): string | null {
  const m = raw.trim().match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return '#' + h.toLowerCase();
}

function hexToRgb(hex: string): Rgb {
  const h = hex.replace('#', '');
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const p = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return '#' + p(r) + p(g) + p(b);
}

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  const d = max - min;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (sn === 0) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

function hslToHex(hsl: Hsl): string {
  return rgbToHex(hslToRgb(hsl));
}

const swatchMap = new Map<HTMLInputElement, HTMLButtonElement>();
let openBackdrop: HTMLElement | null = null;

function paintSwatch(input: HTMLInputElement, swatch: HTMLButtonElement): void {
  swatch.style.background = normHex(input.value) || '#000000';
}

function closePicker(): void {
  if (openBackdrop) {
    openBackdrop.remove();
    openBackdrop = null;
  }
}

function openPicker(input: HTMLInputElement, swatch: HTMLButtonElement): void {
  closePicker();
  const initialHex = normHex(input.value) || '#000000';
  let hsl = rgbToHsl(hexToRgb(initialHex));
  let exactHex: string | null = null;

  const backdrop = document.createElement('div');
  backdrop.className = 'cp-backdrop';
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closePicker();
  });

  const sheet = document.createElement('div');
  sheet.className = 'cp-sheet';

  const head = document.createElement('div');
  head.className = 'cp-head';
  const preview = document.createElement('span');
  preview.className = 'cp-preview';
  const hexInput = document.createElement('input');
  hexInput.type = 'text';
  hexInput.className = 'cp-hex';
  hexInput.maxLength = 7;
  hexInput.setAttribute('aria-label', '十六进制颜色');
  hexInput.setAttribute('autocapitalize', 'off');
  hexInput.setAttribute('spellcheck', 'false');
  const doneBtn = document.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'btn small primary';
  doneBtn.textContent = '完成';
  doneBtn.addEventListener('click', closePicker);
  head.append(preview, hexInput, doneBtn);

  const mkSlider = (label: string, max: number, cls: string) => {
    const row = document.createElement('div');
    row.className = 'cp-row';
    const lab = document.createElement('label');
    lab.textContent = label;
    const range = document.createElement('input');
    range.type = 'range';
    range.min = '0';
    range.max = String(max);
    range.step = '1';
    if (cls) range.className = cls;
    const val = document.createElement('span');
    val.className = 'range-val';
    row.append(lab, range, val);
    return { row, range, val };
  };
  const hS = mkSlider('色相', 360, 'cp-hue');
  const sS = mkSlider('饱和', 100, '');
  const lS = mkSlider('亮度', 100, '');

  const presets = document.createElement('div');
  presets.className = 'cp-presets';
  for (const pc of PRESETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cp-preset';
    b.style.background = pc;
    b.title = pc;
    b.addEventListener('click', () => {
      hsl = rgbToHsl(hexToRgb(pc));
      exactHex = pc;
      sync(true);
    });
    presets.append(b);
  }

  sheet.append(head, hS.row, sS.row, lS.row, presets);
  backdrop.append(sheet);
  document.body.append(backdrop);
  openBackdrop = backdrop;

  function sync(apply: boolean): void {
    const hex = exactHex ?? hslToHex(hsl);
    hS.range.value = String(hsl.h);
    sS.range.value = String(hsl.s);
    lS.range.value = String(hsl.l);
    hS.val.textContent = `${hsl.h}°`;
    sS.val.textContent = `${hsl.s}%`;
    lS.val.textContent = `${hsl.l}%`;
    preview.style.background = hex;
    hexInput.value = hex;
    if (apply) {
      input.value = hex;
      paintSwatch(input, swatch);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  hS.range.addEventListener('input', () => {
    hsl.h = Number(hS.range.value);
    exactHex = null;
    sync(true);
  });
  sS.range.addEventListener('input', () => {
    hsl.s = Number(sS.range.value);
    exactHex = null;
    sync(true);
  });
  lS.range.addEventListener('input', () => {
    hsl.l = Number(lS.range.value);
    exactHex = null;
    sync(true);
  });
  hexInput.addEventListener('input', () => {
    const hx = normHex(hexInput.value);
    if (!hx) return;
    hsl = rgbToHsl(hexToRgb(hx));
    exactHex = hx;
    const typed = hexInput.value;
    sync(true);
    hexInput.value = typed;
  });

  sync(false);
}

export function enhanceColorInputs(root: HTMLElement): void {
  root.querySelectorAll<HTMLInputElement>('input[type="color"]').forEach((input) => {
    if (swatchMap.has(input)) return;
    input.style.display = 'none';
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'color-swatch-btn';
    swatch.setAttribute('aria-label', input.getAttribute('aria-label') || '选择颜色');
    paintSwatch(input, swatch);
    swatch.addEventListener('click', () => openPicker(input, swatch));
    input.insertAdjacentElement('afterend', swatch);
    swatchMap.set(input, swatch);
  });
}

export function refreshColorSwatches(): void {
  swatchMap.forEach((swatch, input) => paintSwatch(input, swatch));
}

/** 显示/隐藏某个颜色控件（原生 input 已隐藏，需连色块按钮一起控制） */
export function setColorVisible(input: HTMLInputElement | null, visible: boolean): void {
  if (!input) return;
  const swatch = swatchMap.get(input);
  if (swatch) swatch.style.display = visible ? '' : 'none';
}
