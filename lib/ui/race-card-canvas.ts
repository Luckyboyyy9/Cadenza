import {
  RACE_CARD_HEIGHT_PX,
  RACE_CARD_WIDTH_PX,
  type RaceCardThemeVariant,
  type ShareableRaceCardModel,
} from "@/lib/training/race-card";

interface ResolvedCanvasPalette {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  foreground: string;
  muted: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
}

function resolveCssToken(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return val || fallback;
}

function resolveCardPalette(
  variant: RaceCardThemeVariant,
): ResolvedCanvasPalette {
  if (variant === "fajar_terang") {
    return {
      background: resolveCssToken("--color-canvas-light", "#f4f6f9"),
      surface: "#ffffff",
      surfaceMuted: "#ebeef3",
      border: "#d9dfe7",
      foreground: "#0e1726",
      muted: "#4b586a",
      accent: "#0b63a8",
      badgeBg: "#0e1726",
      badgeText: "#ffffff",
    };
  }

  if (variant === "aksen_lintasan") {
    return {
      background: "#0b1322",
      surface: "#111b2e",
      surfaceMuted: "#17243b",
      border: "#263754",
      foreground: "#edf1f6",
      muted: "#9db0c9",
      accent: "#38c6f4",
      badgeBg: "#38c6f4",
      badgeText: "#07090d",
    };
  }

  return {
    background: "#000000",
    surface: "#0e1218",
    surfaceMuted: "#151a22",
    border: "#222a36",
    foreground: "#edf1f6",
    muted: "#98a5b6",
    accent: "#38c6f4",
    badgeBg: "#38c6f4",
    badgeText: "#07090d",
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawCadenzaMarkOnCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  strokeColor: string,
  accentColor: string,
) {
  const scale = size / 32;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.lineCap = "round";
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(16, 16, 12.2, (48 * Math.PI) / 180, (312 * Math.PI) / 180);
  ctx.stroke();

  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(16, 16, 7.6, (56 * Math.PI) / 180, (304 * Math.PI) / 180);
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(25.2, 16, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Renders a 9:16 (1080 x 1920) PNG Race Card strictly in the browser
 * using bundled typography (`Plus Jakarta Sans`) and zero third-party APIs.
 */
export async function renderRaceCardToCanvas(
  canvas: HTMLCanvasElement,
  model: ShareableRaceCardModel,
): Promise<void> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  canvas.width = RACE_CARD_WIDTH_PX;
  canvas.height = RACE_CARD_HEIGHT_PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D tidak tersedia di browser.");
  }

  const palette = resolveCardPalette(model.themeVariant);
  const fontFamily =
    '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';

  // Canvas background
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, RACE_CARD_WIDTH_PX, RACE_CARD_HEIGHT_PX);

  // Outer telemetry frame
  const padX = 76;
  const cardY = 96;
  const cardW = RACE_CARD_WIDTH_PX - padX * 2;
  const cardH = RACE_CARD_HEIGHT_PX - cardY * 2;

  ctx.fillStyle = palette.surface;
  drawRoundedRect(ctx, padX, cardY, cardW, cardH, 48);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  // Top accent hairline bar
  ctx.fillStyle = palette.accent;
  drawRoundedRect(ctx, padX + 56, cardY + 56, 120, 8, 4);
  ctx.fill();

  // Header brand lockup
  const brandY = cardY + 122;
  drawCadenzaMarkOnCanvas(
    ctx,
    padX + 56,
    brandY,
    56,
    palette.foreground,
    palette.accent,
  );
  ctx.fillStyle = palette.foreground;
  ctx.font = `800 40px ${fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.fillText("cadenza", padX + 128, brandY + 28);

  // Category pill on top right
  const badgeText = model.categoryLabel.toUpperCase();
  ctx.font = `700 26px ${fontFamily}`;
  const badgeWidth = Math.ceil(ctx.measureText(badgeText).width) + 56;
  const badgeX = padX + cardW - 56 - badgeWidth;
  ctx.fillStyle = palette.surfaceMuted;
  drawRoundedRect(ctx, badgeX, brandY + 2, badgeWidth, 52, 26);
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.stroke();
  ctx.fillStyle = palette.foreground;
  ctx.textAlign = "center";
  ctx.fillText(badgeText, badgeX + badgeWidth / 2, brandY + 29);
  ctx.textAlign = "left";

  // Surface label & optional PB chip
  let cursorY = brandY + 148;
  ctx.fillStyle = palette.accent;
  ctx.font = `700 28px ${fontFamily}`;
  ctx.fillText(model.surfaceLabel, padX + 56, cursorY);

  if (model.isPersonalBest) {
    cursorY += 56;
    const pbLabel = "REKOR PRIBADI";
    ctx.font = `800 24px ${fontFamily}`;
    const pbWidth = Math.ceil(ctx.measureText(pbLabel).width) + 48;
    ctx.fillStyle = palette.badgeBg;
    drawRoundedRect(ctx, padX + 56, cursorY - 22, pbWidth, 46, 23);
    ctx.fill();
    ctx.fillStyle = palette.badgeText;
    ctx.textAlign = "center";
    ctx.fillText(pbLabel, padX + 56 + pbWidth / 2, cursorY + 2);
    ctx.textAlign = "left";
    cursorY += 52;
  } else {
    cursorY += 44;
  }

  // Event Title
  ctx.fillStyle = palette.foreground;
  ctx.font = `800 66px ${fontFamily}`;
  ctx.textBaseline = "top";
  const titleLines = wrapTextLines(ctx, model.eventTitle, cardW - 112, 3);
  for (const line of titleLines) {
    ctx.fillText(line, padX + 56, cursorY);
    cursorY += 80;
  }

  if (model.dateLabel) {
    cursorY += 12;
    ctx.fillStyle = palette.muted;
    ctx.font = `600 32px ${fontFamily}`;
    ctx.fillText(model.dateLabel, padX + 56, cursorY);
    cursorY += 48;
  }

  // Divider before Hero Finish Time
  const dividerY = Math.max(cursorY + 64, cardY + 670);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX + 56, dividerY);
  ctx.lineTo(padX + cardW - 56, dividerY);
  ctx.stroke();

  // Finish Time Hero
  ctx.fillStyle = palette.muted;
  ctx.font = `700 28px ${fontFamily}`;
  ctx.fillText("Waktu Finis", padX + 56, dividerY + 56);

  ctx.fillStyle = palette.foreground;
  ctx.font = `800 132px ${fontFamily}`;
  ctx.fillText(model.finishTimeLabel, padX + 56, dividerY + 108);

  // Telemetry Metrics Grid (only verified & non-sensitive metrics)
  const metricsY = dividerY + 320;
  const metrics: Array<{ label: string; value: string }> = [
    { label: "Jarak Resmi", value: model.distanceKmLabel },
  ];
  if (model.averagePaceLabel) {
    metrics.push({ label: "Average Pace", value: model.averagePaceLabel });
  }
  if (model.elevationLabel) {
    metrics.push({ label: "Total Tanjakan", value: model.elevationLabel });
  }

  metrics.forEach((metric, index) => {
    const rowY = metricsY + index * 164;
    ctx.fillStyle = palette.surfaceMuted;
    drawRoundedRect(ctx, padX + 56, rowY, cardW - 112, 134, 28);
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = palette.muted;
    ctx.font = `600 26px ${fontFamily}`;
    ctx.fillText(metric.label, padX + 92, rowY + 30);

    ctx.fillStyle = palette.foreground;
    ctx.font = `800 48px ${fontFamily}`;
    ctx.fillText(metric.value, padX + 92, rowY + 68);
  });

  // Footer
  const footerY = cardY + cardH - 96;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX + 56, footerY - 34);
  ctx.lineTo(padX + cardW - 56, footerY - 34);
  ctx.stroke();

  ctx.fillStyle = palette.muted;
  ctx.font = `600 24px ${fontFamily}`;
  ctx.fillText(model.privacySummary, padX + 56, footerY);
}

export async function renderRaceCardToPngBlob(
  model: ShareableRaceCardModel,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  await renderRaceCardToCanvas(canvas, model);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Gagal merender gambar PNG kartu lomba."));
        return;
      }
      resolve(blob);
    }, "image/png");
  });
}
