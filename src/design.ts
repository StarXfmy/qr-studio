export type DotType = 'square' | 'rounded' | 'dots' | 'classy' | 'classy-rounded' | 'extra-rounded';
export type CornerSquareType = 'square' | 'extra-rounded' | 'dot';
export type CornerDotType = 'square' | 'dot';
export type ColorMode = 'solid' | 'linear' | 'radial';
export type Ecl = 'L' | 'M' | 'Q' | 'H';
export type Complexity = 'auto' | 'high' | 'higher' | 'extreme';
export type TitlePos = 'top' | 'bottom';

export interface Design {
  size: number;
  dotType: DotType;
  cornerSquareType: CornerSquareType;
  cornerDotType: CornerDotType;
  colorMode: ColorMode;
  dotColor: string;
  gradientFrom: string;
  gradientTo: string;
  gradientRotation: number;
  useCustomCornerColor: boolean;
  cornerColor: string;
  cornerDotColor: string;
  bgColor: string;
  transparentBg: boolean;
  ecl: Ecl;
  complexity: Complexity;
  /** 二维码四周留白，百分比（按成品边长计） */
  margin: number;
  logo: string | null;
  /** 图标占二维码边长的比例 0.25-0.55 */
  logoSize: number;
  /** 图标边距，1024 基准像素 */
  logoMargin: number;
  hideDotsUnderLogo: boolean;
  cardEnabled: boolean;
  cardTitle: string;
  cardTitlePos: TitlePos;
  cardBg: string;
  cardBorderColor: string;
  /** 1024 基准像素 */
  cardBorderWidth: number;
  /** 1024 基准像素 */
  cardRadius: number;
  /** 1024 基准像素 */
  cardPadding: number;
  cardTitleColor: string;
}

export interface Template {
  id: string;
  name: string;
  design: Design;
  builtin?: boolean;
}

export interface HistoryItem {
  id: string;
  url: string;
  at: number;
  design: Design;
}

/** 预览卡片的基准边长（CSS 像素） */
export const PREVIEW_PX = 280;
/** 卡片类尺寸参数的基准边长（像素） */
export const DESIGN_BASE = 1024;

export const DEFAULT_DESIGN: Design = {
  size: 1024,
  dotType: 'square',
  cornerSquareType: 'square',
  cornerDotType: 'square',
  colorMode: 'solid',
  dotColor: '#1a1a1a',
  gradientFrom: '#dd7a2d',
  gradientTo: '#c0392b',
  gradientRotation: 45,
  useCustomCornerColor: false,
  cornerColor: '#1a1a1a',
  cornerDotColor: '#1a1a1a',
  bgColor: '#ffffff',
  transparentBg: false,
  ecl: 'M',
  complexity: 'auto',
  margin: 6,
  logo: null,
  logoSize: 0.4,
  logoMargin: 12,
  hideDotsUnderLogo: true,
  cardEnabled: false,
  cardTitle: '',
  cardTitlePos: 'bottom',
  cardBg: '#ffffff',
  cardBorderColor: '#eadfce',
  cardBorderWidth: 0,
  cardRadius: 48,
  cardPadding: 64,
  cardTitleColor: '#2b2622',
};

const D = DEFAULT_DESIGN;

export const PRESET_TEMPLATES: Template[] = [
  {
    id: 'preset-classic',
    name: '经典黑白',
    builtin: true,
    design: { ...D },
  },
  {
    id: 'preset-warm-dots',
    name: '暖橙圆点',
    builtin: true,
    design: {
      ...D,
      dotType: 'dots',
      cornerSquareType: 'extra-rounded',
      cornerDotType: 'dot',
      dotColor: '#dd7a2d',
      bgColor: '#fffaf3',
      cardEnabled: true,
      cardBg: '#fffaf3',
      cardBorderColor: '#f0d9bd',
      cardBorderWidth: 4,
      cardRadius: 64,
      cardPadding: 72,
      cardTitle: '扫一扫',
      cardTitleColor: '#8a4b16',
    },
  },
  {
    id: 'preset-blue-grad',
    name: '墨蓝渐变',
    builtin: true,
    design: {
      ...D,
      dotType: 'rounded',
      cornerSquareType: 'extra-rounded',
      cornerDotType: 'dot',
      colorMode: 'linear',
      gradientFrom: '#1d4ed8',
      gradientTo: '#7c3aed',
      gradientRotation: 45,
      bgColor: '#f5f7ff',
      ecl: 'Q',
    },
  },
  {
    id: 'preset-forest',
    name: '森绿',
    builtin: true,
    design: {
      ...D,
      dotType: 'classy-rounded',
      cornerSquareType: 'extra-rounded',
      cornerDotType: 'dot',
      dotColor: '#2f7d5b',
      bgColor: '#f4faf6',
    },
  },
];

export function cloneDesign(d: Design): Design {
  return { ...d };
}

export function mergeDesign(input: Partial<Design> | null | undefined): Design {
  return { ...DEFAULT_DESIGN, ...(input || {}) };
}
