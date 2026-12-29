/**
 * Bulut Kafesi — Paylaşılabilir Gökyüzü Kuryesi Pasaport Kartı (7 Bölüm · 21 ★)
 */

export function formatDuration(ms) {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}m${String(s).padStart(2, '0')}s`;
}

export function generateScoreCode({ stars, elapsedMs, mistakes }) {
  const dur = formatDuration(elapsedMs);
  const seed = (stars * 73 + Math.round(elapsedMs / 1000) * 19 + mistakes * 11) % 1296;
  const tag = seed.toString(36).toUpperCase().padStart(2, '0');
  return `BULUT-${stars}★-${dur}-${tag}`;
}

export function getPilotRank(stars) {
  if (stars >= 19) return 'Stratosfer Baş Kuryesi';
  if (stars >= 14) return 'Altın Rüzgar Kaptanı';
  return 'Bulut Kafesi Gezgini';
}

export function renderPassportCanvas(canvas, { name = 'Gökyüzü Kuryesi', stars = 21, maxStars = 21, elapsedMs = 120000, mistakes = 0 }) {
  const w = 720;
  const h = 440;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#070f2e');
  bg.addColorStop(0.42, '#14295e');
  bg.addColorStop(0.76, '#235e9c');
  bg.addColorStop(1, '#58c4ea');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Aurora curve
  ctx.save();
  const aur = ctx.createLinearGradient(60, 40, 640, 200);
  aur.addColorStop(0, 'rgba(94, 245, 212, 0.25)');
  aur.addColorStop(0.5, 'rgba(182, 146, 255, 0.2)');
  aur.addColorStop(1, 'rgba(94, 245, 212, 0.04)');
  ctx.fillStyle = aur;
  ctx.beginPath();
  ctx.moveTo(0, 120);
  ctx.bezierCurveTo(190, 40, 440, 190, w, 75);
  ctx.lineTo(w, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 42; i++) {
    const sx = (i * 137.5) % w;
    const sy = ((i * 89.3) % 240) + 12;
    const sr = i % 5 === 0 ? 2.1 : 1.1;
    ctx.fillStyle = `rgba(255,255,255,${0.35 + (i % 4) * 0.16})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Curved Earth Limb
  const R = 980;
  const cx = w / 2;
  const cy = h + R - 64;
  const limbGlow = ctx.createRadialGradient(cx, cy, R - 10, cx, cy, R + 42);
  limbGlow.addColorStop(0, 'rgba(128, 240, 255, 0)');
  limbGlow.addColorStop(0.35, 'rgba(128, 240, 255, 0.72)');
  limbGlow.addColorStop(1, 'rgba(56, 162, 240, 0)');
  ctx.fillStyle = limbGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 42, Math.PI * 1.32, Math.PI * 1.68);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#0c2759';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(204, 242, 255, 0.36)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(16, 16, w - 32, h - 32, 24);
  ctx.stroke();

  ctx.fillStyle = 'rgba(120, 245, 212, 0.9)';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillText('☕ BULUT KAFESİ • GÖKYÜZÜ KURYESİ PASAPORTU', 42, 62);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText('28.000 m', w - 42, 62);
  ctx.textAlign = 'left';

  const safeName = (name || '').trim() || 'Gökyüzü Kuryesi';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 42px "Space Grotesk", sans-serif';
  ctx.fillText(safeName.slice(0, 20), 42, 134);

  ctx.fillStyle = '#ffd685';
  ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(getPilotRank(stars), 42, 168);

  const code = generateScoreCode({ stars, elapsedMs, mistakes });
  const chips = [
    { k: 'YILDIZ', v: `${stars} / ${maxStars} ★` },
    { k: 'SÜRE', v: formatDuration(elapsedMs) },
    { k: 'İRTİFA', v: '0 m → 28 km' },
  ];
  chips.forEach((c, idx) => {
    const x = 42 + idx * 218;
    const y = 204;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.strokeStyle = 'rgba(204, 242, 255, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, 200, 84, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(204, 242, 255, 0.72)';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(c.k, x + 16, y + 28);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px "Space Grotesk", sans-serif';
    ctx.fillText(c.v, x + 16, y + 62);
  });

  ctx.fillStyle = 'rgba(8, 18, 46, 0.56)';
  ctx.beginPath();
  ctx.roundRect(42, 318, w - 84, 62, 16);
  ctx.fill();

  ctx.fillStyle = 'rgba(180, 234, 255, 0.75)';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText('SKOR KODU', 64, 342);

  ctx.fillStyle = '#78f5d4';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText(code, 64, 368);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '600 13.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('HTTP • JSON • Async • Stream • Retry', w - 64, 356);
  ctx.textAlign = 'left';

  return code;
}
