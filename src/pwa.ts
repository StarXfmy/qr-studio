export type Platform = 'ios' | 'android' | 'harmony' | 'desktop' | 'other';

export function detectPlatform(): Platform {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return 'ios';
  }
  if (/HarmonyOS|OpenHarmony|ArkWeb/i.test(ua)) {
    return 'harmony';
  }
  if (/Android/i.test(ua)) {
    return 'android';
  }
  if (/Windows|Macintosh|Linux/i.test(ua)) {
    return 'desktop';
  }
  return 'other';
}

export function isStandalone(): boolean {
  return (
    (navigator as unknown as { standalone?: boolean }).standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
  );
}

export function installGuide(platform: Platform): string {
  switch (platform) {
    case 'ios':
      return '点 Safari 底部的分享按钮，再选「添加到主屏幕」，之后从桌面图标打开可离线使用。';
    case 'android':
      return '点浏览器右上角菜单 →「安装应用 / 添加到主屏幕」，之后可像 App 一样打开、离线可用。';
    case 'harmony':
      return '点浏览器右下角菜单 →「添加到桌面」（或「添加书签」后选桌面），之后可像 App 一样打开。';
    default:
      return '请用手机浏览器打开本页并「添加到主屏幕」，可离线使用。';
  }
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function initInstallPrompt(onAvailable: () => void): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    onAvailable();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
  });
}

export function canNativeInstall(): boolean {
  return !!deferredPrompt;
}

export async function triggerNativeInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  try {
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    return choice.outcome === 'accepted';
  } catch {
    return false;
  }
}
