/** Format YYYY-MM-DD in local time */
export function getTodayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Add days to YYYY-MM-DD */
export function addDaysToDateStr(dateStr: string, days: number): string {
  const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return getTodayStr();
  base.setDate(base.getDate() + Math.max(0, Math.round(days)));
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const day = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Download text/JSON/CSV file */
export function downloadTextFile(content: string, filename: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Download DataURL image (PNG/JPEG) */
export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Convert DataURL to Blob */
export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const len = binary.length;
  const arr = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    arr[i] = binary.charCodeAt(i);
  }
  return new Blob([arr], { type: mime });
}

/** Copy PNG DataURL to system clipboard when supported */
export async function copyImageDataUrlToClipboard(pngDataUrl: string): Promise<{ ok: boolean; message: string }> {
  if (typeof navigator === 'undefined' || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
    return { ok: false, message: '当前浏览器不支持直接复制图片，请使用保存或长按图片保存' };
  }
  try {
    const blob = dataUrlToBlob(pngDataUrl);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return { ok: true, message: '报价单长图已复制到剪贴板，可直接粘贴到微信发送' };
  } catch {
    return { ok: false, message: '复制图片受浏览器权限限制，请点击下载或长按预览图保存' };
  }
}

/** Share PNG DataURL via Web Share API when supported (iOS/Android) */
export async function shareImageDataUrl(
  pngDataUrl: string,
  filename: string,
  title: string,
): Promise<{ ok: boolean; message: string }> {
  if (typeof navigator === 'undefined' || !navigator.share) {
    return { ok: false, message: '当前设备不支持系统分享，请点击保存或长按预览图发送微信' };
  }
  try {
    const blob = dataUrlToBlob(pngDataUrl);
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare && !navigator.canShare({ files: [file] })) {
      return { ok: false, message: '当前浏览器不支持直接分享图片文件，请长按预览图保存' };
    }
    await navigator.share({
      title,
      files: [file],
    });
    return { ok: true, message: '已调起系统分享菜单' };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, message: '已取消分享' };
    }
    return { ok: false, message: '系统分享未能完成，请下载图片或长按预览图保存' };
  }
}

/** Copy plain text to clipboard with fallback */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Read uploaded image file and downscale cleanly so IndexedDB stays lightweight */
export function readAndCompressImageFile(file: File, maxDimension = 800): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('请选择有效的图片文件（PNG / JPG / WebP）'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片文件失败'));
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('图片格式无法解析'));
      img.onload = () => {
        const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        // Preserve transparency for PNG/WebP logos
        const outType = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
        resolve(canvas.toDataURL(outType, 0.92));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/** Detect iOS Safari to show dedicated long-press save guidance */
export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
