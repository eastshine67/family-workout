/**
 * 기기에서 고른 사진을 정사각형으로 잘라 작은 JPEG(data URL)로 만든다.
 * 서버로 원본을 보내지 않고, 프로필 문서에 들어갈 만큼만 줄인다(보통 10~30KB).
 */
export async function fileToAvatar(file: File, size = 192): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('not-image');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode-failed'));
      el.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    let q = 0.82;
    let out = c.toDataURL('image/jpeg', q);
    while (out.length > 60_000 && q > 0.4) {
      q -= 0.1;
      out = c.toDataURL('image/jpeg', q);
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
