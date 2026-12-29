/**
 * Bulut Kafesi — Yüksek Kontrastlı QR Kod Oluşturucu
 * Pinned qrcode@1.5.4 ESM modülüyle tarayıcıda anında keskin Canvas QR üretir.
 */

let qrLibPromise = null;

async function getQrLib() {
  if (!qrLibPromise) {
    qrLibPromise = import('https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm').then((m) => m.default || m);
  }
  return qrLibPromise;
}

export async function renderQrToCanvas(canvas, text, size = 260) {
  if (!canvas) return;
  try {
    const QRCode = await getQrLib();
    await QRCode.toCanvas(canvas, text, {
      width: size,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  } catch (err) {
    // Graceful fallback via img draw if CDN is momentarily blocked
    const ctx = canvas.getContext('2d');
    canvas.width = size;
    canvas.height = size;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => ctx.drawImage(img, 0, 0, size, size);
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(text)}`;
  }
}
