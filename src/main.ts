import './style.css';
import {
  DEFAULT_DESIGN,
  DESIGN_BASE,
  cloneDesign,
  mergeDesign,
  PRESET_TEMPLATES,
  type Design,
  type Template,
  type HistoryItem,
  type Complexity,
  type Ecl,
  type DotType,
  type CornerSquareType,
  type CornerDotType,
  type ColorMode,
  type TitlePos,
} from './design';
import {
  loadDesign,
  saveDesign,
  loadTemplates,
  saveTemplates,
  loadHistory,
  saveHistory,
  isInstallDismissed,
  dismissInstall,
} from './store';
import {
  PREVIEW_PX,
  ECL_LABEL,
  COMPLEXITY_LABEL,
  buildQROptions,
  renderCardPng,
  renderCardSvg,
  resolveTypeNumber,
  cardLayout,
  loadImage,
} from './qr';
import { readClipboardText, copyBlobToClipboard, extractUrl } from './clipboard';
import {
  detectPlatform,
  isStandalone,
  installGuide,
  initInstallPrompt,
  canNativeInstall,
  triggerNativeInstall,
  type Platform,
} from './pwa';
import QRCodeStyling from 'qr-code-styling';
import { enhanceColorInputs, refreshColorSwatches, setColorVisible } from './colorpicker';

interface State {
  url: string;
  design: Design;
  templates: Template[];
  history: HistoryItem[];
}

const state: State = {
  url: '',
  design: loadDesign(),
  templates: loadTemplates(),
  history: loadHistory(),
};

let previewQr: QRCodeStyling | null = null;
let previewSeq = 0;
let renderTimer: number | null = null;
let recordTimer: number | null = null;
const platform: Platform = detectPlatform();
let toastTimer: number | null = null;

const app = document.getElementById('app')!;

// ---------- 小工具 ----------
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string>,
  ...children: (Node | string | null | undefined)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v;
      else node.setAttribute(k, v);
    }
  }
  for (const c of children) {
    if (c === null || c === undefined) continue;
    node.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

function $(sel: string): HTMLElement | null {
  return app.querySelector(sel);
}

function toast(msg: string): void {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t?.classList.remove('show'), 2400);
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
}

function isUrlValid(url: string): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeUrlInput(raw: string): string {
  const extracted = extractUrl(raw);
  return extracted || raw.trim();
}

function timestampName(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `qrcode-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// ---------- 骨架 ----------
function buildShell(): void {
  app.innerHTML = '';

  const brandIcon = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#dd7a2d"/><rect x="11" y="11" width="18" height="18" rx="5" fill="none" stroke="#fff" stroke-width="4"/><rect x="17" y="17" width="6" height="6" rx="2" fill="#fff"/><rect x="35" y="11" width="18" height="18" rx="5" fill="none" stroke="#fff" stroke-width="4"/><rect x="41" y="17" width="6" height="6" rx="2" fill="#fff"/><rect x="11" y="35" width="18" height="18" rx="5" fill="none" stroke="#fff" stroke-width="4"/><rect x="17" y="41" width="6" height="6" rx="2" fill="#fff"/><circle cx="40" cy="40" r="3" fill="#fff"/><circle cx="50" cy="40" r="3" fill="#fff"/><circle cx="40" cy="50" r="3" fill="#fff"/><circle cx="50" cy="50" r="3" fill="#fff"/></svg>`;

  const topbar = el('header', { class: 'topbar' },
    el('div', { class: 'brand', html: brandIcon + '<span>网址二维码<small>QR Studio</small></span>' })
  );

  // 安装提示
  const installBanner = el('div', { class: 'install-banner', id: 'installBanner', style: 'display:none' });

  // URL 输入
  const urlInput = el('input', {
    class: 'url-input',
    id: 'urlInput',
    type: 'url',
    inputmode: 'url',
    placeholder: '粘贴或输入网址，如 example.com',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
  }) as HTMLInputElement;

  const panelUrl = el('section', { class: 'panel' },
    el('div', { class: 'url-row' },
      urlInput,
      el('button', { class: 'btn', id: 'clipBtn', title: '从剪贴板读取网址', 'aria-label': '从剪贴板读取网址' }, '读取剪贴板')
    ),
    el('p', { class: 'hint', id: 'urlHint' }, '输入即生成；在别的 App 里复制链接后点「读取剪贴板」')
  );

  // 预览
  const previewWrap = el('div', { class: 'preview-wrap', id: 'previewWrap' });
  const exportRow = el('div', { class: 'export-row', id: 'exportRow', style: 'display:none' });
  const panelPreview = el('section', { class: 'panel' }, previewWrap, exportRow);

  // 设计面板
  const panelDesign = buildDesignPanel();

  // 模板面板
  const panelTemplates = el('section', { class: 'panel' },
    el('h2', { text: '模板' }),
    el('div', { class: 'row' },
      el('input', { id: 'tplName', type: 'text', class: 'grow', placeholder: '模板名称，如 我的名片码', 'aria-label': '模板名称' }),
      el('button', { class: 'btn small primary', id: 'tplSaveBtn' }, '保存为模板')
    ),
    el('div', { class: 'tpl-list', id: 'tplList' }),
    el('div', { class: 'section-actions' },
      el('button', { class: 'btn small', id: 'tplExportBtn' }, '导出模板 JSON'),
      el('button', { class: 'btn small', id: 'tplImportBtn' }, '导入模板 JSON')
    ),
    el('input', { id: 'tplImportFile', type: 'file', accept: 'application/json,.json', style: 'display:none' })
  );

  // 记录面板
  const panelHistory = el('section', { class: 'panel' },
    el('h2', { text: '最近生成' }),
    el('div', { class: 'hist-list', id: 'histList' }),
    el('div', { class: 'section-actions' },
      el('button', { class: 'btn small danger', id: 'histClearBtn' }, '清空记录')
    )
  );

  app.append(topbar, installBanner, panelUrl, panelPreview, panelTemplates, panelDesign, panelHistory);

  enhanceColorInputs(app);

  bindUrlEvents();
  bindPreviewDelegation();
  bindDesignEvents();
  bindTemplateEvents();
  bindHistoryEvents();
  bindInstall();
}

// ---------- URL 输入与预览 ----------
function bindUrlEvents(): void {
  const input = $('#urlInput') as HTMLInputElement;
  input.addEventListener('input', () => {
    state.url = sanitizeUrlInput(input.value);
    onUrlChanged(false);
  });
  input.addEventListener('change', () => {
    state.url = sanitizeUrlInput(input.value);
    if (input.value.trim() && state.url !== input.value) input.value = state.url;
    onUrlChanged(true);
  });

  const clipBtn = $('#clipBtn')!;
  clipBtn.addEventListener('click', async () => {
    try {
      const text = await readClipboardText();
      const url = extractUrl(text) || text.trim();
      if (!url) {
        toast('剪贴板里没有网址');
        return;
      }
      input.value = url;
      state.url = url;
      input.dispatchEvent(new Event('change'));
      toast('已读取剪贴板');
    } catch (err) {
      toast(err instanceof Error ? err.message : '读取失败');
    }
  });
}

function onUrlChanged(final: boolean): void {
  updateHint();
  if (final) {
    scheduleRender(0, true);
  } else {
    scheduleRender(260, false);
  }
}

function updateHint(): void {
  const hint = $('#urlHint') as HTMLElement;
  if (!state.url) {
    hint.textContent = '输入即生成；在别的 App 里复制链接后点「读取剪贴板」';
    hint.className = 'hint';
    return;
  }
  if (state.url.length > 0 && !isUrlValid(state.url)) {
    hint.textContent = '这看起来不是合法网址（需要 http:// 或 https:// 开头）';
    hint.className = 'hint error';
    return;
  }
  hint.textContent = '';
  hint.className = 'hint';
}

function scheduleRender(delay = 200, recordNow = false): void {
  if (renderTimer) window.clearTimeout(renderTimer);
  renderTimer = window.setTimeout(() => {
    renderPreview();
    if (recordNow) scheduleRecord();
  }, delay);
}

function scheduleRecord(): void {
  if (recordTimer) window.clearTimeout(recordTimer);
  recordTimer = window.setTimeout(() => {
    if (!isUrlValid(state.url)) return;
    const last = state.history[0];
    if (last && last.url === state.url) return;
    const item: HistoryItem = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      url: state.url,
      at: Date.now(),
      design: cloneDesign(state.design),
    };
    state.history = [item, ...state.history].slice(0, 30);
    saveHistory(state.history);
    renderHistory();
  }, 900);
}

function emptyPreview(): void {
  const wrap = $('#previewWrap')!;
  previewQr = null;
  wrap.innerHTML = '';
  wrap.append(el('div', { class: 'preview-empty' }, '输入网址后在这里预览二维码'));
  const exportRow = $('#exportRow')!;
  exportRow.style.display = 'none';
  exportRow.innerHTML = '';
}

function renderPreview(): void {
  const wrap = $('#previewWrap')!;
  const exportRow = $('#exportRow')!;
  if (!isUrlValid(state.url)) {
    emptyPreview();
    return;
  }
  const seq = ++previewSeq;
  const design = state.design;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  // 卡片外层
  let card = wrap.querySelector('.card-preview') as HTMLElement | null;
  if (!card) {
    wrap.innerHTML = '';
    card = el('div', { class: 'card-preview' });
    wrap.append(card);
  }

  // 计算卡片布局（按预览基准 280）
  const basePx = 280;
  const layout = cardLayout(design, basePx);
  const scale = Math.min(1, (Math.min(window.innerWidth, 560) - 70) / layout.totalWidth);
  const cssW = Math.round(layout.totalWidth * scale);
  const cssH = Math.round(layout.totalHeight * scale);

  card.style.width = cssW + 'px';
  card.style.height = cssH + 'px';
  card.style.background = design.cardEnabled ? design.cardBg : 'transparent';
  card.style.borderRadius = design.cardEnabled ? Math.round(layout.radius * scale) + 'px' : '0';
  card.style.border = design.cardEnabled && layout.borderWidth > 0
    ? `${Math.max(1, Math.round(layout.borderWidth * scale))}px solid ${design.cardBorderColor}`
    : 'none';
  card.style.padding = design.cardEnabled ? Math.round(layout.padding * scale) + 'px' : '0';
  card.style.boxSizing = 'border-box';
  card.style.flexDirection = design.cardTitlePos === 'top' ? 'column-reverse' : 'column';
  // column-reverse 时 title 元素排在 qr 后面但显示在上方；为简单起见用 flex order 实现
  card.style.flexDirection = 'column';

  card.innerHTML = '';
  const titleEl = design.cardEnabled && layout.showTitle
    ? el('div', { class: 'card-title-text' }, design.cardTitle)
    : null;
  if (titleEl) {
    titleEl.style.fontSize = Math.round(layout.titleSize * scale) + 'px';
    titleEl.style.color = design.cardTitleColor;
    if (design.cardTitlePos === 'top') titleEl.style.order = '0';
    else titleEl.style.order = '2';
  }

  const qrBox = el('div', { class: 'qr-box' });
  qrBox.style.width = Math.round(layout.qrSize * scale) + 'px';
  qrBox.style.height = Math.round(layout.qrSize * scale) + 'px';
  qrBox.style.order = '1';
  qrBox.style.borderRadius = '4px';
  if (!design.transparentBg) {
    qrBox.style.background = design.cardEnabled ? 'transparent' : design.bgColor;
  } else {
    qrBox.style.background = 'transparent';
  }

  if (design.cardTitlePos === 'top' && titleEl) card.append(titleEl);
  card.append(qrBox);
  if (design.cardTitlePos !== 'top' && titleEl) card.append(titleEl);

  // 用 qr-code-styling 生成 PNG，再以 <img> 展示（可选 SVG 以便清晰缩放）
  const renderPx = Math.max(PREVIEW_PX, Math.round(layout.qrSize * scale * dpr));
  previewQr = new QRCodeStyling(buildQROptions(design, state.url, renderPx));
  previewQr.getRawData('png').then((blob) => {
    if (seq !== previewSeq || !blob) return;
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.alt = '二维码预览';
    img.src = url;
    img.style.width = '100%';
    img.style.height = '100%';
    qrBox.innerHTML = '';
    qrBox.append(img);
  }).catch(() => {
    if (seq !== previewSeq) return;
    toast('二维码生成失败，请检查网址');
  });

  renderExportRow();
}

function renderExportRow(): void {
  const row = $('#exportRow')!;
  row.style.display = 'flex';
  row.innerHTML = '';
  const sizeLabel = `${state.design.size}px`;
  const mk = (text: string, id: string, cls = 'btn', title = '') => {
    const b = el('button', { class: cls, id, title }, text);
    return b;
  };
  row.append(
    mk(`保存 PNG · ${sizeLabel}`, 'btnSavePng', 'btn primary'),
    mk('保存 SVG', 'btnSaveSvg'),
    mk('复制图片', 'btnCopyImg'),
    mk('分享', 'btnShare')
  );
  if (typeof navigator.share !== 'function') {
    ($('#btnShare') as HTMLButtonElement).style.display = 'none';
  }
}

function bindPreviewDelegation(): void {
  const row = $('#exportRow')!;
  row.addEventListener('click', async (e) => {
    const target = (e.target as HTMLElement).closest('button');
    if (!target) return;
    const id = target.id;
    if (!id || !isUrlValid(state.url)) return;
    try {
      if (id === 'btnSavePng') {
        const res = await renderCardPng(state.design, state.url, state.design.size);
        downloadBlob(res.blob, timestampName() + '.png');
        toast('已保存 PNG 到下载');
      } else if (id === 'btnSaveSvg') {
        const res = await renderCardSvg(state.design, state.url, state.design.size);
        downloadBlob(res.blob, timestampName() + '.svg');
        toast('已保存 SVG 到下载');
      } else if (id === 'btnCopyImg') {
        const res = await renderCardPng(state.design, state.url, state.design.size);
        const ok = await copyBlobToClipboard(res.blob);
        if (ok) {
          toast('图片已复制，可直接粘贴到微信');
        } else {
          showImageModal(res.blob);
        }
      } else if (id === 'btnShare') {
        await shareImage();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : '操作失败');
    }
  });
}

function showImageModal(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const modal = el('div', { class: 'image-modal' });
  const img = el('img', { src: url, alt: '二维码' });
  modal.append(
    img,
    el('p', {}, '当前浏览器不支持直接分发图片：长按图片 → 保存到相册，或截图发送给微信'),
    el('button', { class: 'btn', id: 'modalClose' }, '关闭')
  );
  modal.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).id === 'modalClose' || e.target === modal) {
      URL.revokeObjectURL(url);
      modal.remove();
    }
  });
  document.body.appendChild(modal);
}

async function shareImage(): Promise<void> {
  const res = await renderCardPng(state.design, state.url, state.design.size);
  const file = new File([res.blob], timestampName() + '.png', { type: 'image/png' });
  const canShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  if (canShareFiles) {
    try {
      await navigator.share({
        files: [file],
        title: '二维码',
        text: state.url,
      });
      return;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }
  }
  // 退路：下载 + 提示
  downloadBlob(res.blob, file.name);
  toast('已保存 PNG：打开微信聊天 → 相册选图发送');
}

// ---------- 设计面板 ----------
function opt(value: string, label: string): HTMLOptionElement {
  const o = document.createElement('option');
  o.value = value;
  o.textContent = label;
  return o;
}

function buildDesignPanel(): HTMLElement {
  const panel = el('section', { class: 'panel' },
    el('h2', { text: '个性化设计' })
  );

  // 尺寸
  const sizeSel = el('select', { id: 'dSize' }) as HTMLSelectElement;
  [512, 768, 1024, 1536, 2048].forEach((s) => sizeSel.append(opt(String(s), `${s} × ${s} px`)));

  // 形状
  const dotSel = el('select', { id: 'dDotType' }) as HTMLSelectElement;
  ([
    ['square', '方形'],
    ['rounded', '圆角'],
    ['dots', '圆点'],
    ['classy', '菱形'],
    ['classy-rounded', '菱形圆角'],
    ['extra-rounded', '大圆角'],
  ] as [DotType, string][]).forEach(([v, l]) => dotSel.append(opt(v, l)));

  // 颜色
  const colorModeSel = el('select', { id: 'dColorMode' }) as HTMLSelectElement;
  ([
    ['solid', '纯色'],
    ['linear', '线性渐变'],
    ['radial', '径向渐变'],
  ] as [ColorMode, string][]).forEach(([v, l]) => colorModeSel.append(opt(v, l)));

  // 定位角
  const cornerSquareSel = el('select', { id: 'dCornerSquare' }) as HTMLSelectElement;
  ([
    ['square', '方形'],
    ['extra-rounded', '圆角'],
    ['dot', '圆点'],
  ] as [CornerSquareType, string][]).forEach(([v, l]) => cornerSquareSel.append(opt(v, l)));

  const cornerDotSel = el('select', { id: 'dCornerDot' }) as HTMLSelectElement;
  ([
    ['square', '方形'],
    ['dot', '圆点'],
  ] as [CornerDotType, string][]).forEach(([v, l]) => cornerDotSel.append(opt(v, l)));

  // 复杂度
  const complexitySel = el('select', { id: 'dComplexity' }) as HTMLSelectElement;
  (['auto', 'high', 'higher', 'extreme'] as Complexity[]).forEach((v) =>
    complexitySel.append(opt(v, COMPLEXITY_LABEL[v]))
  );

  // 修复度
  const eclSel = el('select', { id: 'dEcl' }) as HTMLSelectElement;
  (['L', 'M', 'Q', 'H'] as Ecl[]).forEach((v) => eclSel.append(opt(v, ECL_LABEL[v])));

  // 背景透明
  const transparentChk = el('input', { type: 'checkbox', id: 'dTransparent' });
  const customCornerChk = el('input', { type: 'checkbox', id: 'dCustomCorner' });

  const groupStyle = el('details', { class: 'group', open: '' },
    el('summary', {}, '样式'),
    el('div', { class: 'row' }, el('label', {}, '输出尺寸'), sizeSel),
    el('div', { class: 'row' }, el('label', {}, '码点形状'), dotSel),
    el('div', { class: 'row' },
      el('label', {}, '颜色'),
      colorModeSel,
      el('input', { type: 'color', id: 'dDotColor', 'aria-label': '码点颜色' })
    ),
    el('div', { class: 'row', id: 'rowGradFrom' },
      el('label', {}, '渐变起'),
      el('input', { type: 'color', id: 'dGradFrom', 'aria-label': '渐变起始色' })
    ),
    el('div', { class: 'row', id: 'rowGradTo' },
      el('label', {}, '渐变止'),
      el('input', { type: 'color', id: 'dGradTo', 'aria-label': '渐变结束色' })
    ),
    el('div', { class: 'row', id: 'rowGradRot' },
      el('label', {}, '渐变角度'),
      el('input', { type: 'range', id: 'dGradRot', min: '0', max: '360', step: '15' }),
      el('span', { class: 'range-val', id: 'dGradRotVal' }, '45°')
    ),
    el('div', { class: 'row' },
      el('label', {}, '定位角'),
      cornerSquareSel,
      cornerDotSel
    ),
    el('div', { class: 'row' },
      el('label', {}, '自定义定位角颜色'),
      customCornerChk,
      el('input', { type: 'color', id: 'dCornerColor', 'aria-label': '定位角颜色' }),
      el('input', { type: 'color', id: 'dCornerDotColor', 'aria-label': '定位角中心点颜色' })
    ),
    el('div', { class: 'row' },
      el('label', {}, '背景色'),
      el('input', { type: 'color', id: 'dBgColor', 'aria-label': '背景色' }),
      el('span', { style: 'font-size:13px;color:var(--ink-3)' }, '透明'),
      transparentChk
    ),
    el('div', { class: 'row' },
      el('label', {}, '留白'),
      el('input', { type: 'range', id: 'dMargin', min: '0', max: '15', step: '1' }),
      el('span', { class: 'range-val', id: 'dMarginVal' }, '6%')
    )
  );

  // Logo
  const groupLogo = el('details', { class: 'group' },
    el('summary', {}, '图标 Logo'),
    el('div', { class: 'row' },
      el('button', { class: 'btn small', id: 'logoPickBtn' }, '选择图片'),
      el('button', { class: 'btn small', id: 'logoClearBtn' }, '移除图标'),
      el('input', { type: 'file', id: 'logoFile', accept: 'image/*', style: 'display:none' })
    ),
    el('div', { class: 'row' },
      el('label', {}, '图标大小'),
      el('input', { type: 'range', id: 'dLogoSize', min: '25', max: '55', step: '1' }),
      el('span', { class: 'range-val', id: 'dLogoSizeVal' }, '40%')
    ),
    el('div', { class: 'row' },
      el('label', {}, '边距'),
      el('input', { type: 'range', id: 'dLogoMargin', min: '0', max: '40', step: '2' }),
      el('span', { class: 'range-val', id: 'dLogoMarginVal' }, '12')
    ),
    el('div', { class: 'row' },
      el('label', {}, '隐藏图标下的码点'),
      el('input', { type: 'checkbox', id: 'dHideDots' })
    )
  );

  // 卡片
  const groupCard = el('details', { class: 'group' },
    el('summary', {}, '卡片底板与标题'),
    el('div', { class: 'row' },
      el('label', {}, '启用卡片'),
      el('input', { type: 'checkbox', id: 'dCardEnabled' })
    ),
    el('div', { class: 'row' },
      el('label', {}, '标题文字'),
      el('input', { type: 'text', id: 'dCardTitle', class: 'grow', placeholder: '如 扫一扫加我', 'aria-label': '标题文字' })
    ),
    el('div', { class: 'row', id: 'rowTitlePos' },
      el('label', {}, '标题位置'),
      (() => {
        const sel = el('select', { id: 'dCardTitlePos' }) as HTMLSelectElement;
        ([['bottom', '下方'], ['top', '上方']] as [TitlePos, string][]).forEach(([v, l]) => sel.append(opt(v, l)));
        return sel;
      })()
    ),
    el('div', { class: 'row' },
      el('label', {}, '底板颜色'),
      el('input', { type: 'color', id: 'dCardBg', 'aria-label': '卡片底色' }),
      el('label', {}, '标题颜色'),
      el('input', { type: 'color', id: 'dCardTitleColor', 'aria-label': '标题颜色' })
    ),
    el('div', { class: 'row' },
      el('label', {}, '边框色'),
      el('input', { type: 'color', id: 'dCardBorderColor', 'aria-label': '边框颜色' }),
      el('label', {}, '边框宽'),
      el('input', { type: 'range', id: 'dCardBorderWidth', min: '0', max: '12', step: '1' }),
      el('span', { class: 'range-val', id: 'dCardBorderWidthVal' }, '0')
    ),
    el('div', { class: 'row' },
      el('label', {}, '圆角'),
      el('input', { type: 'range', id: 'dCardRadius', min: '0', max: '120', step: '4' }),
      el('span', { class: 'range-val', id: 'dCardRadiusVal' }, '48')
    ),
    el('div', { class: 'row' },
      el('label', {}, '内边距'),
      el('input', { type: 'range', id: 'dCardPadding', min: '16', max: '120', step: '4' }),
      el('span', { class: 'range-val', id: 'dCardPaddingVal' }, '64')
    )
  );

  // 复杂度 / 修复度 单独一节
  const groupQuality = el('details', { class: 'group' },
    el('summary', {}, '复杂度与修复度'),
    el('div', { class: 'row' },
      el('label', {}, '复杂度'),
      complexitySel
    ),
    el('p', { class: 'hint', style: 'margin:-2px 2px 4px' }, '复杂度 = 图案更密（版本号 +2/+4/+6），更密更花哨，但需要更大尺寸才扫得动。'),
    el('div', { class: 'row' },
      el('label', {}, '修复度'),
      eclSel
    ),
    el('p', { class: 'hint', style: 'margin:-2px 2px 4px' }, '修复度 = 纠错等级：破损/被图标遮住多少还能扫出来；等级越高能容忍的遮挡越多，但码点也越密。')
  );

  panel.append(
    groupStyle,
    groupLogo,
    groupCard,
    groupQuality,
    el('div', { class: 'section-actions' },
      el('button', { class: 'btn small', id: 'designResetBtn' }, '恢复默认设计')
    )
  );

  return panel;
}

function syncDesignControls(): void {
  const d = state.design;
  const val = (id: string, v: string) => {
    const e = $('#' + id) as HTMLInputElement | HTMLSelectElement | null;
    if (e) e.value = v;
  };
  const chk = (id: string, v: boolean) => {
    const e = $('#' + id) as HTMLInputElement | null;
    if (e) e.checked = v;
  };
  const txt = (id: string, v: string) => {
    const e = $('#' + id) as HTMLElement | null;
    if (e) e.textContent = v;
  };

  val('dSize', String(d.size));
  val('dDotType', d.dotType);
  val('dColorMode', d.colorMode);
  val('dDotColor', d.dotColor);
  val('dGradFrom', d.gradientFrom);
  val('dGradTo', d.gradientTo);
  val('dGradRot', String(d.gradientRotation));
  txt('dGradRotVal', `${d.gradientRotation}°`);
  val('dCornerSquare', d.cornerSquareType);
  val('dCornerDot', d.cornerDotType);
  chk('dCustomCorner', d.useCustomCornerColor);
  val('dCornerColor', d.cornerColor);
  val('dCornerDotColor', d.cornerDotColor);
  val('dBgColor', d.bgColor);
  chk('dTransparent', d.transparentBg);
  val('dMargin', String(d.margin));
  txt('dMarginVal', `${d.margin}%`);
  val('dComplexity', d.complexity);
  val('dEcl', d.ecl);
  val('dLogoSize', String(Math.round(d.logoSize * 100)));
  txt('dLogoSizeVal', `${Math.round(d.logoSize * 100)}%`);
  val('dLogoMargin', String(d.logoMargin));
  txt('dLogoMarginVal', String(d.logoMargin));
  chk('dHideDots', d.hideDotsUnderLogo);
  chk('dCardEnabled', d.cardEnabled);
  val('dCardTitle', d.cardTitle);
  val('dCardTitlePos', d.cardTitlePos);
  val('dCardBg', d.cardBg);
  val('dCardTitleColor', d.cardTitleColor);
  val('dCardBorderColor', d.cardBorderColor);
  val('dCardBorderWidth', String(d.cardBorderWidth));
  txt('dCardBorderWidthVal', String(d.cardBorderWidth));
  val('dCardRadius', String(d.cardRadius));
  txt('dCardRadiusVal', String(d.cardRadius));
  val('dCardPadding', String(d.cardPadding));
  txt('dCardPaddingVal', String(d.cardPadding));

  toggleColorRows();
  toggleCornerColorInputs();
  refreshColorSwatches();
}

function toggleColorRows(): void {
  const mode = state.design.colorMode;
  document.querySelectorAll('#rowGradFrom, #rowGradTo, #rowGradRot').forEach((r) => {
    (r as HTMLElement).style.display = mode === 'solid' ? 'none' : '';
  });
  const dotColor = $('#dDotColor') as HTMLInputElement | null;
  setColorVisible(dotColor, mode === 'solid');
  const rotLabel = document.querySelector('#rowGradRot label') as HTMLElement | null;
  if (rotLabel) rotLabel.textContent = mode === 'radial' ? '角度(无影响)' : '渐变角度';
}

function toggleCornerColorInputs(): void {
  const show = state.design.useCustomCornerColor;
  setColorVisible($('#dCornerColor') as HTMLInputElement | null, show);
  setColorVisible($('#dCornerDotColor') as HTMLInputElement | null, show);
}

function applyDesignChange(patch: Partial<Design>): void {
  state.design = { ...state.design, ...patch };
  saveDesign(state.design);
  syncDesignControls();
  scheduleRender(60, false);
}

function bindDesignEvents(): void {
  const onSelect = (id: string, apply: (v: string) => void) => {
    const e = $('#' + id) as HTMLSelectElement | null;
    if (!e) return;
    e.addEventListener('change', () => {
      apply(e.value);
      saveDesign(state.design);
      scheduleRender(60, false);
    });
  };

  onSelect('dSize', (v) => (state.design.size = Number(v)));
  onSelect('dDotType', (v) => (state.design.dotType = v as DotType));
  onSelect('dCornerSquare', (v) => (state.design.cornerSquareType = v as CornerSquareType));
  onSelect('dCornerDot', (v) => (state.design.cornerDotType = v as CornerDotType));
  onSelect('dColorMode', (v) => {
    state.design.colorMode = v as ColorMode;
    toggleColorRows();
  });
  onSelect('dComplexity', (v) => (state.design.complexity = v as Complexity));
  onSelect('dEcl', (v) => (state.design.ecl = v as Ecl));
  onSelect('dCardTitlePos', (v) => (state.design.cardTitlePos = v as TitlePos));

  const colorInput = (id: string, apply: (v: string) => void) => {
    const e = $('#' + id) as HTMLInputElement | null;
    if (!e) return;
    e.addEventListener('input', () => {
      apply(e.value);
      saveDesign(state.design);
      scheduleRender(100, false);
    });
  };
  colorInput('dDotColor', (v) => (state.design.dotColor = v));
  colorInput('dGradFrom', (v) => (state.design.gradientFrom = v));
  colorInput('dGradTo', (v) => (state.design.gradientTo = v));
  colorInput('dCornerColor', (v) => (state.design.cornerColor = v));
  colorInput('dCornerDotColor', (v) => (state.design.cornerDotColor = v));
  colorInput('dBgColor', (v) => (state.design.bgColor = v));
  colorInput('dCardBg', (v) => (state.design.cardBg = v));
  colorInput('dCardTitleColor', (v) => (state.design.cardTitleColor = v));
  colorInput('dCardBorderColor', (v) => (state.design.cardBorderColor = v));

  const rangeInput = (id: string, valId: string, apply: (n: number) => void, fmt: (n: number) => string) => {
    const e = $('#' + id) as HTMLInputElement | null;
    const v = $('#' + valId) as HTMLElement | null;
    if (!e) return;
    e.addEventListener('input', () => {
      const n = Number(e.value);
      if (v) v.textContent = fmt(n);
      apply(n);
      saveDesign(state.design);
      scheduleRender(100, false);
    });
  };
  rangeInput('dGradRot', 'dGradRotVal', (n) => (state.design.gradientRotation = n), (n) => `${n}°`);
  rangeInput('dMargin', 'dMarginVal', (n) => (state.design.margin = n), (n) => `${n}%`);
  rangeInput('dLogoSize', 'dLogoSizeVal', (n) => (state.design.logoSize = n / 100), (n) => `${n}%`);
  rangeInput('dLogoMargin', 'dLogoMarginVal', (n) => (state.design.logoMargin = n), (n) => String(n));
  rangeInput('dCardBorderWidth', 'dCardBorderWidthVal', (n) => (state.design.cardBorderWidth = n), (n) => String(n));
  rangeInput('dCardRadius', 'dCardRadiusVal', (n) => (state.design.cardRadius = n), (n) => String(n));
  rangeInput('dCardPadding', 'dCardPaddingVal', (n) => (state.design.cardPadding = n), (n) => String(n));

  const chkInput = (id: string, apply: (v: boolean) => void) => {
    const e = $('#' + id) as HTMLInputElement | null;
    if (!e) return;
    e.addEventListener('change', () => {
      apply(e.checked);
      saveDesign(state.design);
      syncDesignControls();
      scheduleRender(60, false);
    });
  };
  chkInput('dTransparent', (v) => (state.design.transparentBg = v));
  chkInput('dCustomCorner', (v) => (state.design.useCustomCornerColor = v));
  chkInput('dHideDots', (v) => (state.design.hideDotsUnderLogo = v));
  chkInput('dCardEnabled', (v) => (state.design.cardEnabled = v));

  const titleInput = $('#dCardTitle') as HTMLInputElement | null;
  if (titleInput) {
    titleInput.addEventListener('input', () => {
      state.design.cardTitle = titleInput.value;
      saveDesign(state.design);
      scheduleRender(150, false);
    });
  }

  // Logo
  const logoPick = $('#logoPickBtn') as HTMLButtonElement;
  const logoClear = $('#logoClearBtn') as HTMLButtonElement;
  const logoFile = $('#logoFile') as HTMLInputElement;
  logoPick.addEventListener('click', () => logoFile.click());
  logoFile.addEventListener('change', async () => {
    const file = logoFile.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      state.design.logo = dataUrl;
      saveDesign(state.design);
      scheduleRender(60, false);
      toast('已添加图标');
    } catch (err) {
      toast(err instanceof Error ? err.message : '图片处理失败');
    } finally {
      logoFile.value = '';
    }
  });
  logoClear.addEventListener('click', () => {
    state.design.logo = null;
    saveDesign(state.design);
    scheduleRender(60, false);
    toast('已移除图标');
  });

  const resetBtn = $('#designResetBtn') as HTMLButtonElement;
  resetBtn.addEventListener('click', () => {
    state.design = cloneDesign(DEFAULT_DESIGN);
    saveDesign(state.design);
    syncDesignControls();
    scheduleRender(60, false);
    toast('已恢复默认设计');
  });
}

async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件');
  const maxSide = 256;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as string);
    fr.onerror = () => reject(new Error('读取图片失败'));
    fr.readAsDataURL(file);
  });
  const img = await loadImage(dataUrl);
  const side = Math.min(maxSide, Math.max(img.width, img.height));
  const ratio = side / Math.max(img.width, img.height);
  const w = Math.max(1, Math.round(img.width * ratio));
  const h = Math.max(1, Math.round(img.height * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, w, h);
  const out = canvas.toDataURL('image/png');
  // localStorage 安全：万一还是太大就不保存进模板也行，先直接返回
  return out;
}

// ---------- 模板 ----------
function designSummary(design: Design): string {
  const shapeNames: Record<string, string> = {
    square: '方形',
    rounded: '圆角',
    dots: '圆点',
    classy: '菱形',
    'classy-rounded': '菱形圆角',
    'extra-rounded': '大圆角',
  };
  const color = design.colorMode === 'solid' ? '' : '渐变 · ';
  const parts = [shapeNames[design.dotType] || design.dotType, color + (design.colorMode === 'solid' ? design.dotColor : `${design.gradientFrom}→${design.gradientTo}`)];
  if (design.cardEnabled) parts.push('卡片');
  if (design.logo) parts.push('有图标');
  return parts.join(' · ');
}

function renderTemplates(): void {
  const list = $('#tplList')!;
  list.innerHTML = '';
  if (state.templates.length === 0) {
    list.append(el('p', { class: 'hint' }, '还没有模板，调好设计后点「保存为模板」'));
    return;
  }
  for (const t of state.templates) {
    const main = el('button', { class: 'tpl-main', type: 'button' },
      el('span', { class: 'tpl-name' }, t.name),
      el('span', { class: 'tpl-meta' }, designSummary(t.design))
    );
    main.addEventListener('click', () => applyTemplate(t));
    const actions = el('div', { class: 'tpl-actions' },
      el('button', { class: 'x-btn', title: '删除模板', 'aria-label': '删除模板' }, '×')
    );
    actions.querySelector('button')!.addEventListener('click', (e) => {
      e.stopPropagation();
      state.templates = state.templates.filter((x) => x.id !== t.id);
      saveTemplates(state.templates);
      renderTemplates();
      toast(`已删除模板「${t.name}」`);
    });
    list.append(el('div', { class: 'tpl-item' }, main, actions));
  }
}

function applyTemplate(t: Template): void {
  state.design = mergeDesign(t.design);
  saveDesign(state.design);
  syncDesignControls();
  scheduleRender(60, false);
  toast(`已套用模板「${t.name}」`);
}

function bindTemplateEvents(): void {
  const nameInput = $('#tplName') as HTMLInputElement;
  const saveBtn = $('#tplSaveBtn') as HTMLButtonElement;
  saveBtn.addEventListener('click', () => {
    const name = nameInput.value.trim();
    if (!name) {
      toast('先填模板名称');
      nameInput.focus();
      return;
    }
    const tpl: Template = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name,
      design: cloneDesign(state.design),
    };
    state.templates = [tpl, ...state.templates];
    const ok = saveTemplates(state.templates);
    renderTemplates();
    nameInput.value = '';
    toast(ok ? `已保存模板「${name}」` : '已保存，但本机存储已满，可能刷新后丢失');
  });

  const exportBtn = $('#tplExportBtn') as HTMLButtonElement;
  exportBtn.addEventListener('click', () => {
    const data = JSON.stringify({ version: 1, templates: state.templates }, null, 2);
    downloadBlob(new Blob([data], { type: 'application/json' }), `qr-studio-templates-${Date.now()}.json`);
    toast('已导出模板 JSON');
  });

  const importBtn = $('#tplImportBtn') as HTMLButtonElement;
  const importFile = $('#tplImportFile') as HTMLInputElement;
  importBtn.addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', async () => {
    const file = importFile.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { templates?: Template[] } | Template[];
      const incoming = Array.isArray(parsed) ? parsed : parsed.templates || [];
      if (!Array.isArray(incoming)) throw new Error('格式不对');
      const existingIds = new Set(state.templates.map((t) => t.id));
      const valid = incoming.filter((t) => t && t.name && t.design).map((t) => ({
        ...t,
        builtin: false,
        id: existingIds.has(t.id) ? (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()) : t.id,
      }));
      if (valid.length === 0) throw new Error('没有可导入的模板');
      state.templates = [...valid, ...state.templates].slice(0, 100);
      saveTemplates(state.templates);
      renderTemplates();
      toast(`已导入 ${valid.length} 个模板`);
    } catch (err) {
      toast('导入失败：' + (err instanceof Error ? err.message : '文件格式不对'));
    } finally {
      importFile.value = '';
    }
  });
}

// ---------- 记录 ----------
function formatTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return `今天 ${p(d.getHours())}:${p(d.getMinutes())}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function renderHistory(): void {
  const list = $('#histList')!;
  list.innerHTML = '';
  if (state.history.length === 0) {
    list.append(el('p', { class: 'hint' }, '还没有记录。生成过的网址会出现在这里，点一下即可回填。'));
    return;
  }
  for (const h of state.history) {
    const main = el('button', { class: 'hist-main', type: 'button' },
      el('span', { class: 'tpl-name' }, h.url),
      el('span', { class: 'hist-url' }, formatTime(h.at))
    );
    main.addEventListener('click', () => {
      const input = $('#urlInput') as HTMLInputElement;
      input.value = h.url;
      state.url = h.url;
      state.design = mergeDesign(h.design);
      saveDesign(state.design);
      syncDesignControls();
      scheduleRender(60, false);
      input.dispatchEvent(new Event('change'));
      toast('已回填该记录');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    const del = el('button', { class: 'x-btn', title: '删除这条记录', 'aria-label': '删除这条记录' }, '×');
    del.addEventListener('click', () => {
      state.history = state.history.filter((x) => x.id !== h.id);
      saveHistory(state.history);
      renderHistory();
    });
    list.append(el('div', { class: 'hist-item' }, main, del));
  }
}

function bindHistoryEvents(): void {
  const clearBtn = $('#histClearBtn') as HTMLButtonElement;
  clearBtn.addEventListener('click', () => {
    if (state.history.length === 0) return;
    if (!confirm('清空全部生成记录？')) return;
    state.history = [];
    saveHistory(state.history);
    renderHistory();
    toast('已清空记录');
  });
}

// ---------- PWA 安装提示 ----------
function bindInstall(): void {
  const banner = $('#installBanner')!;
  if (isStandalone() || isInstallDismissed()) {
    banner.style.display = 'none';
  } else {
    banner.style.display = 'flex';
    banner.innerHTML = '';
    const text = el('div', { class: 'grow' }, installGuide(platform));
    banner.append(text);
    if (canNativeInstall()) {
      const btn = el('button', { id: 'installBtn' }, '安装');
      btn.addEventListener('click', async () => {
        const ok = await triggerNativeInstall();
        if (ok) banner.style.display = 'none';
      });
      banner.append(btn);
    }
    const close = el('button', { class: 'x-btn', 'aria-label': '关闭安装提示' }, '×');
    close.addEventListener('click', () => {
      dismissInstall();
      banner.style.display = 'none';
    });
    banner.append(close);
  }

  initInstallPrompt(() => {
    if (!isStandalone() && !isInstallDismissed()) {
      bindInstall();
    }
  });
}

// ---------- 启动 ----------
function applyLaunchParams(): void {
  const params = new URLSearchParams(location.search);
  const raw = params.get('url') || params.get('text') || '';
  const title = params.get('title') || '';
  const candidate = extractUrl(raw) || raw.trim();
  if (candidate) {
    const input = $('#urlInput') as HTMLInputElement;
    input.value = candidate;
    state.url = candidate;
    if (candidate !== raw && location.search) {
      history.replaceState(null, '', location.pathname);
    }
  }
  if (title && !state.design.cardTitle) {
    // 系统分享带过来的页面标题，只有在用户没设卡标题时才用？不加，避免意外改动设计。
  }
  if (candidate) {
    updateHint();
    scheduleRender(0, true);
  }
}

function main(): void {
  buildShell();
  syncDesignControls();
  renderTemplates();
  renderHistory();
  emptyPreview();
  applyLaunchParams();
  if (!state.url) {
    // 初次进入不做别的
  }
}

main();
