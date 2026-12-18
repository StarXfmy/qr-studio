export async function readClipboardText(): Promise<string> {
  if (!navigator.clipboard || !navigator.clipboard.readText) {
    throw new Error('此浏览器不支持读取剪贴板，请手动长按输入框粘贴');
  }
  try {
    return await navigator.clipboard.readText();
  } catch {
    throw new Error('读取剪贴板被拒绝：允许权限后再试，或手动长按输入框粘贴');
  }
}

export async function copyBlobToClipboard(blob: Blob): Promise<boolean> {
  try {
    if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
      const item = new ClipboardItem({ [blob.type || 'image/png']: blob });
      await navigator.clipboard.write([item]);
      return true;
    }
  } catch {
    /* fall through */
  }
  return false;
}

export function extractUrl(raw: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (match) return match[0].replace(/[),.;!?，。；！？]+$/, '');
  // 没协议头的域名，如 example.com/path
  const bare = trimmed.match(/^(?:[\w-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s]*)?$/i);
  if (bare) return 'https://' + trimmed;
  return null;
}
