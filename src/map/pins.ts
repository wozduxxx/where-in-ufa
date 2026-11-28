/**
 * Рисованные булавки категорий. Рисуются в canvas при загрузке, поэтому не нужны лишние файлы,
 * а цвет и форма правятся в одном месте. Линия чуть дрожит — как обводка от руки.
 */
function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function drawPin(color: string, opts: { ratio?: number; seed?: number; selected?: boolean } = {}): ImageData {
  const ratio = opts.ratio ?? 2;
  const w = 34 * ratio;
  const h = 46 * ratio;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(ratio, ratio);
  const r = rand(opts.seed ?? 7);
  const cx = 17;
  const cy = 16;
  const R = opts.selected ? 13.5 : 12;

  // мягкая тень-пятно на бумаге
  ctx.fillStyle = "rgba(40,44,50,0.18)";
  ctx.beginPath();
  ctx.ellipse(cx + 1, 43, 6, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  const path = () => {
    ctx.beginPath();
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI * 0.78 + (i / steps) * Math.PI * 1.44;
      const jr = R + (r() - 0.5) * 0.7;
      const x = cx + Math.cos(a) * jr;
      const y = cy + Math.sin(a) * jr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.quadraticCurveTo(cx + 4, cy + 18, cx + (r() - 0.5) * 0.8, 42);
    ctx.quadraticCurveTo(cx - 4, cy + 18, cx + Math.cos(Math.PI * 0.78) * R, cy + Math.sin(Math.PI * 0.78) * R);
    ctx.closePath();
  };

  path();
  ctx.fillStyle = color;
  ctx.fill();
  // штриховка карандашом внутри
  ctx.save();
  path();
  ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1;
  for (let k = -40; k < 60; k += 4.2) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k + 40, 44);
    ctx.stroke();
  }
  ctx.restore();
  // графитный контур, двойной и неточный
  ctx.strokeStyle = "rgba(38,41,46,0.9)";
  ctx.lineWidth = 1.4;
  path();
  ctx.stroke();
  ctx.strokeStyle = "rgba(38,41,46,0.35)";
  ctx.lineWidth = 0.8;
  ctx.save();
  ctx.translate(0.8, -0.5);
  path();
  ctx.stroke();
  ctx.restore();
  // «глазок»
  ctx.fillStyle = "#FBFBF8";
  ctx.beginPath();
  ctx.arc(cx, cy, opts.selected ? 5.4 : 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(38,41,46,0.7)";
  ctx.lineWidth = 1;
  ctx.stroke();
  return ctx.getImageData(0, 0, w, h);
}

/** Маленькая точка «вы здесь» и точки маршрута. */
export function drawDot(fill: string, ring: string, size = 22, ratio = 2): ImageData {
  const c = document.createElement("canvas");
  c.width = c.height = size * ratio;
  const ctx = c.getContext("2d")!;
  ctx.scale(ratio, ratio);
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 5, 0, Math.PI * 2);
  ctx.fill();
  return ctx.getImageData(0, 0, size * ratio, size * ratio);
}
