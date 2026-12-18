/** Renders a rounded semi-transparent caption pill ("Scan this QR now") to a PNG (base64, no data: prefix).
 *  Canvas is used instead of ffmpeg drawtext so any font / script (e.g. Khmer) renders correctly.
 *  Drawn at 1080px wide; ffmpeg scales it to ~90% of the video width. */
export async function renderCaptionPng(text: string): Promise<string> {
  const W = 1080;
  const fontSize = 64;
  const padX = 56;
  const padY = 30;
  const font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", "Noto Sans Khmer", "Khmer OS", sans-serif`;

  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = font;
  // Wrap to the available width.
  const maxTextW = W - padX * 2;
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const test = line ? `${line} ${word}` : word;
    if (probe.measureText(test).width > maxTextW && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  const lineH = Math.round(fontSize * 1.3);
  const widest = Math.max(...lines.map((l) => probe.measureText(l).width));
  const boxW = Math.min(W, Math.ceil(widest) + padX * 2);
  const H = lines.length * lineH + padY * 2;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);
  const x = (W - boxW) / 2;
  const r = Math.min(H / 2, 48);
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.beginPath();
  ctx.roundRect(x, 0, boxW, H, r);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, W / 2, padY + lineH * i + lineH / 2));

  const url = canvas.toDataURL("image/png");
  return url.slice(url.indexOf(",") + 1);
}
