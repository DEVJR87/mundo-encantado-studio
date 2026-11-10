import {
  FlowTake,
  OFFICIAL_CHANNEL_LOGO_URL,
  PostProductionConfig,
  WatermarkPositionType,
} from "../../data/initialProjects";

export const WATERMARK_POSITION_OPTIONS: Array<{
  id: WatermarkPositionType;
  label: string;
}> = [
  {
    id: "top_right",
    label: "🏆 Logo Mundo Encantado no Canto Superior Direito (Padrão TV)",
  },
  {
    id: "top_left",
    label: "✨ Logo Mundo Encantado no Canto Superior Esquerdo",
  },
  {
    id: "off",
    label: "🚫 Sem Marca d'Água no Vídeo",
  },
];

let cachedLogoImg: HTMLImageElement | null = null;
let logoLoadPromise: Promise<HTMLImageElement | null> | null = null;

// Pre-rendered offscreen vignette canvas cache for zero-CPU 30fps rendering
let cachedVignetteCanvas: HTMLCanvasElement | null = null;
let cachedVignetteKey = "";

// Pre-rendered offscreen logo badge caches to avoid downscaling 1024x1024 PNG on every frame
const cachedLogoBadgeMap = new Map<number, HTMLCanvasElement>();
const cachedCircularLogoMap = new Map<number, HTMLCanvasElement>();

function getOrCreateLogoBadgeCanvas(
  size: number,
  img: HTMLImageElement | null
): HTMLCanvasElement | null {
  if (typeof document === "undefined" || !img || !img.complete || img.naturalWidth <= 0) {
    return null;
  }
  const key = Math.max(16, Math.round(size));
  const existing = cachedLogoBadgeMap.get(key);
  if (existing) return existing;
  try {
    const off = document.createElement("canvas");
    off.width = key;
    off.height = key;
    const octx = off.getContext("2d");
    if (octx) {
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = "high";
      octx.drawImage(img, 0, 0, key, key);
      cachedLogoBadgeMap.set(key, off);
      return off;
    }
  } catch {}
  return null;
}

function getOrCreateCircularLogoCanvas(
  radius: number,
  img: HTMLImageElement | null
): HTMLCanvasElement | null {
  if (typeof document === "undefined" || !img || !img.complete || img.naturalWidth <= 0) {
    return null;
  }
  const r = Math.max(8, Math.round(radius));
  const existing = cachedCircularLogoMap.get(r);
  if (existing) return existing;
  try {
    const diam = r * 2;
    const off = document.createElement("canvas");
    off.width = diam;
    off.height = diam;
    const octx = off.getContext("2d");
    if (octx) {
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = "high";
      octx.save();
      octx.beginPath();
      octx.arc(r, r, r - 1, 0, Math.PI * 2);
      octx.closePath();
      octx.clip();
      octx.drawImage(img, 0, 0, diam, diam);
      octx.restore();
      octx.strokeStyle = "#fde047";
      octx.lineWidth = 2;
      octx.beginPath();
      octx.arc(r, r, r - 1, 0, Math.PI * 2);
      octx.stroke();
      cachedCircularLogoMap.set(r, off);
      return off;
    }
  } catch {}
  return null;
}

function getOrCreateVignetteCanvas(
  width: number,
  height: number
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const key = `${width}x${height}`;
  if (cachedVignetteCanvas && cachedVignetteKey === key) {
    return cachedVignetteCanvas;
  }
  try {
    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;
    const octx = off.getContext("2d");
    if (octx) {
      const vignette = octx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        Math.min(width, height) * 0.36,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.76
      );
      vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
      vignette.addColorStop(0.74, "rgba(2, 6, 23, 0.05)");
      vignette.addColorStop(1, "rgba(2, 6, 23, 0.28)");
      octx.fillStyle = vignette;
      octx.fillRect(0, 0, width, height);
      cachedVignetteCanvas = off;
      cachedVignetteKey = key;
      return off;
    }
  } catch {}
  return null;
}

export function getCachedOfficialChannelLogo(): HTMLImageElement | null {
  if (
    cachedLogoImg &&
    cachedLogoImg.complete &&
    cachedLogoImg.naturalWidth > 0
  ) {
    return cachedLogoImg;
  }
  return null;
}

export function preloadOfficialChannelLogo(): Promise<HTMLImageElement | null> {
  if (
    cachedLogoImg &&
    cachedLogoImg.complete &&
    cachedLogoImg.naturalWidth > 0
  ) {
    return Promise.resolve(cachedLogoImg);
  }
  if (logoLoadPromise) return logoLoadPromise;

  logoLoadPromise = new Promise<HTMLImageElement | null>((resolve) => {
    if (typeof window === "undefined") {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cachedLogoImg = img;
      resolve(img);
    };
    img.onerror = () => {
      logoLoadPromise = null;
      resolve(null);
    };
    img.src = OFFICIAL_CHANNEL_LOGO_URL;
  });

  return logoLoadPromise;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawMini4PointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  color = "#fef08a"
): void {
  const innerR = outerR * 0.38;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 1. Acabamento de Lente de Cinema 3D: Raios Solares Volumétricos ("God Rays") + Vinheta Cacheada GPU
 */
export function drawCinematicLensAndGodRays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  colorGrading: PostProductionConfig["colorGrading"],
  enabled = true
): void {
  if (!enabled) return;

  ctx.save();

  // A. Fast GPU-friendly Sunbeams from upper sky
  const sway = Math.sin(progressRatio * Math.PI * 2) * width * 0.04;
  const sourceX = width * 0.24 + sway;
  const sourceY = -height * 0.1;

  ctx.fillStyle =
    colorGrading === "vibrant_pop"
      ? "rgba(186, 230, 253, 0.032)"
      : "rgba(253, 224, 71, 0.038)";

  for (let r = 0; r < 2; r++) {
    const spreadBase = width * (0.25 + r * 0.32) + sway * (1.1 - r * 0.25);
    const rayWidth = width * (0.13 + r * 0.03);
    ctx.beginPath();
    ctx.moveTo(sourceX - width * 0.02, sourceY);
    ctx.lineTo(sourceX + width * 0.04, sourceY);
    ctx.lineTo(spreadBase + rayWidth, height * 0.72);
    ctx.lineTo(spreadBase - rayWidth * 0.4, height * 0.72);
    ctx.closePath();
    ctx.fill();
  }

  // B. Cached Vignette (1 single GPU drawImage instead of per-frame radialGradient)
  const vigCanvas = getOrCreateVignetteCanvas(width, height);
  if (vigCanvas) {
    ctx.drawImage(vigCanvas, 0, 0);
  }

  ctx.restore();
}

/**
 * 2. Marca d'Água Oficial do Canal ("TV Bug") com a Logo Oficial do Mundo Encantado (Zero shadowBlur)
 */
export function drawOfficialChannelLogoWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  position: WatermarkPositionType = "top_right",
  logoImg?: HTMLImageElement | null
): void {
  if (position === "off") return;

  const img = logoImg || getCachedOfficialChannelLogo();
  const isVertical = height > width;

  const badgeSize = isVertical
    ? Math.round(width * 0.145)
    : Math.round(height * 0.135);
  const padX = isVertical ? Math.round(width * 0.04) : Math.round(width * 0.026);
  const padY = isVertical
    ? Math.round(height * 0.028)
    : Math.round(height * 0.032);

  const floatOffsetY = Math.sin(progressRatio * Math.PI * 2) * 2.2;
  const x = position === "top_left" ? padX : width - badgeSize - padX;
  const y = padY + floatOffsetY;
  const cx = x + badgeSize / 2;
  const cy = y + badgeSize / 2;

  ctx.save();
  ctx.globalAlpha = 0.92;

  // Fast soft dark drop-circle instead of expensive CPU shadowBlur
  ctx.fillStyle = "rgba(2, 6, 23, 0.38)";
  ctx.beginPath();
  ctx.arc(cx, cy + 3, badgeSize * 0.49, 0, Math.PI * 2);
  ctx.fill();

  const badgeCanvas = getOrCreateLogoBadgeCanvas(badgeSize, img);
  if (badgeCanvas) {
    ctx.drawImage(badgeCanvas, x, y, badgeSize, badgeSize);

    const sparklePulse = Math.max(
      0,
      Math.sin(progressRatio * Math.PI * 4 - 0.6)
    );
    if (sparklePulse > 0.25) {
      drawMini4PointStar(
        ctx,
        x + badgeSize * 0.86,
        y + badgeSize * 0.18,
        badgeSize * 0.11 * sparklePulse,
        "#fef08a"
      );
    }
  } else {
    ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
    drawRoundedRectPath(ctx, x - 10, y, badgeSize + 20, badgeSize * 0.48, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.75)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#fde047";
    ctx.font = `900 ${Math.max(11, Math.round(badgeSize * 0.16))}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("MUNDO ENCANTADO", cx, y + badgeSize * 0.24);
  }

  ctx.restore();
}

/**
 * 3. Tarja Cinematográfica de Apresentação do Personagem ("Lower Third" — Zero shadowBlur)
 */
export function drawCharacterIntroLowerThird(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  take: FlowTake,
  takeIndex: number,
  totalTakes: number,
  tema: string,
  logoImg?: HTMLImageElement | null,
  enabled = true
): void {
  if (!enabled) return;
  if (takeIndex >= totalTakes - 1) return;
  if (takeIndex > 2) return;
  if (progressRatio < 0.06 || progressRatio > 0.36) return;

  const rawName = (take.personagem_voz || "").trim();
  if (!rawName) return;

  const isMascot = rawName.toLowerCase().includes("mascote");
  const isNarrator = rawName.toLowerCase().includes("narrador");

  if (takeIndex === 0 && !isMascot) return;
  if (takeIndex === 2 && isNarrator) return;

  const displayTitle = isMascot
    ? "Mascote Mundo Encantado"
    : isNarrator
    ? "História Bíblica em 3D"
    : rawName;

  const cleanTheme = (tema || "Aventura Bíblica")
    .replace(/#shorts/gi, "")
    .trim()
    .slice(0, 34);

  const displaySubtitle = isMascot
    ? "Apresentador Oficial do Canal ✨"
    : isNarrator
    ? cleanTheme
    : "Personagem da História Bíblica ✨";

  let animAlpha = 1;
  let offsetX = 0;
  if (progressRatio < 0.11) {
    const t = (progressRatio - 0.06) / 0.05;
    const ease = 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
    animAlpha = ease;
    offsetX = -(1 - ease) * 50;
  } else if (progressRatio > 0.3) {
    const t = (progressRatio - 0.3) / 0.06;
    const ease = 1 - Math.max(0, Math.min(1, t));
    animAlpha = ease;
    offsetX = -(1 - ease) * 40;
  }

  const isVertical = height > width;
  const cardH = isVertical
    ? Math.round(height * 0.062)
    : Math.round(height * 0.086);
  const titleFontSize = Math.max(14, Math.round(cardH * 0.33));
  const subFontSize = Math.max(11, Math.round(cardH * 0.23));

  ctx.save();
  ctx.globalAlpha = animAlpha * 0.95;

  ctx.font = `800 ${titleFontSize}px "Plus Jakarta Sans", sans-serif`;
  const titleW = ctx.measureText(displayTitle).width;
  ctx.font = `600 ${subFontSize}px "Plus Jakarta Sans", sans-serif`;
  const subW = ctx.measureText(displaySubtitle).width;

  const iconBoxW = cardH;
  const cardW = Math.min(
    width * 0.78,
    Math.max(titleW, subW) + iconBoxW + Math.round(cardH * 0.85)
  );

  const baseX =
    (isVertical ? Math.round(width * 0.045) : Math.round(width * 0.035)) +
    offsetX;
  const baseY = isVertical
    ? Math.round(height * 0.115)
    : Math.round(height * 0.135);

  // Fast solid offset shadow
  drawRoundedRectPath(ctx, baseX, baseY + 4, cardW, cardH, cardH * 0.28);
  ctx.fillStyle = "rgba(2, 6, 23, 0.55)";
  ctx.fill();

  drawRoundedRectPath(ctx, baseX, baseY, cardW, cardH, cardH * 0.28);
  ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
  ctx.fill();

  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
  ctx.stroke();

  const img = logoImg || getCachedOfficialChannelLogo();
  const avatarCenterX = baseX + iconBoxW * 0.52;
  const avatarCenterY = baseY + cardH * 0.5;
  const avatarR = Math.round(cardH * 0.36);

  const circularAvatar = getOrCreateCircularLogoCanvas(avatarR, img);
  if (circularAvatar) {
    ctx.drawImage(
      circularAvatar,
      avatarCenterX - avatarR,
      avatarCenterY - avatarR,
      avatarR * 2,
      avatarR * 2
    );
  } else {
    drawMini4PointStar(
      ctx,
      avatarCenterX,
      avatarCenterY,
      avatarR * 0.75,
      "#fbbf24"
    );
  }

  const textX = baseX + iconBoxW * 0.96;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#fef08a";
  ctx.font = `800 ${titleFontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(displayTitle, textX, baseY + cardH * 0.36);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = `600 ${subFontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(displaySubtitle, textX, baseY + cardH * 0.7);

  ctx.restore();
}

/**
 * 4. Card 3D Animado de "LIKE 👍 + INSCREVER-SE 🔔" com a Logo Oficial no Último Take (Zero shadowBlur)
 */
export function drawFinalTakeAnimatedCtaCard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  isLastTake: boolean,
  logoImg?: HTMLImageElement | null,
  enabled = true
): void {
  if (!enabled || !isLastTake) return;
  if (progressRatio < 0.08) return;

  const enterT = Math.min(1, Math.max(0, (progressRatio - 0.08) / 0.1));
  const springEase = 1 - Math.pow(1 - enterT, 3);

  const isVertical = height > width;
  const cardW = isVertical
    ? Math.round(width * 0.88)
    : Math.round(width * 0.56);
  const cardH = isVertical
    ? Math.round(height * 0.082)
    : Math.round(height * 0.118);

  const cardX = Math.round((width - cardW) / 2);
  const targetY = isVertical
    ? Math.round(height * 0.095)
    : Math.round(height * 0.055);
  const cardY = targetY - Math.round((1 - springEase) * 45);

  const likeClicked = progressRatio >= 0.32;
  const likeBounce =
    progressRatio >= 0.32 && progressRatio <= 0.46
      ? 1 + Math.sin(((progressRatio - 0.32) / 0.14) * Math.PI) * 0.18
      : 1;

  const subClicked = progressRatio >= 0.52;
  const subBounce =
    progressRatio >= 0.52 && progressRatio <= 0.68
      ? 1 + Math.sin(((progressRatio - 0.52) / 0.16) * Math.PI) * 0.16
      : 1;

  ctx.save();
  ctx.globalAlpha = springEase * 0.97;

  // Fast solid offset shadow instead of CPU shadowBlur
  drawRoundedRectPath(ctx, cardX, cardY + 5, cardW, cardH, cardH * 0.32);
  ctx.fillStyle = "rgba(2, 6, 23, 0.6)";
  ctx.fill();

  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardH * 0.32);
  ctx.fillStyle = "rgba(15, 23, 42, 0.95)";
  ctx.fill();

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#fbbf24";
  ctx.stroke();

  const img = logoImg || getCachedOfficialChannelLogo();
  const avatarR = Math.round(cardH * 0.38);
  const avatarCX = cardX + Math.round(cardH * 0.55);
  const avatarCY = cardY + Math.round(cardH * 0.5);

  const circularAvatar = getOrCreateCircularLogoCanvas(avatarR, img);
  if (circularAvatar) {
    ctx.drawImage(
      circularAvatar,
      avatarCX - avatarR,
      avatarCY - avatarR,
      avatarR * 2,
      avatarR * 2
    );
  }

  const textStartX = avatarCX + avatarR + Math.round(cardH * 0.18);
  const titleFont = Math.max(12, Math.round(cardH * 0.25));
  const subFont = Math.max(10, Math.round(cardH * 0.19));

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fef08a";
  ctx.font = `900 ${titleFont}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText("MUNDO ENCANTADO", textStartX, cardY + cardH * 0.37);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = `600 ${subFont}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(
    "Deixe o Like e Inscreva-se!",
    textStartX,
    cardY + cardH * 0.68
  );

  const subBtnW = Math.round(cardW * 0.29);
  const subBtnH = Math.round(cardH * 0.62);
  const subBtnX = cardX + cardW - subBtnW - Math.round(cardH * 0.2);
  const subBtnY = cardY + Math.round((cardH - subBtnH) / 2);

  const likeBtnW = Math.round(cardW * 0.17);
  const likeBtnH = subBtnH;
  const likeBtnX = subBtnX - likeBtnW - Math.round(cardH * 0.14);
  const likeBtnY = subBtnY;

  ctx.save();
  const likeCenterX = likeBtnX + likeBtnW / 2;
  const likeCenterY = likeBtnY + likeBtnH / 2;
  ctx.translate(likeCenterX, likeCenterY);
  ctx.scale(likeBounce, likeBounce);
  ctx.translate(-likeCenterX, -likeCenterY);

  drawRoundedRectPath(
    ctx,
    likeBtnX,
    likeBtnY,
    likeBtnW,
    likeBtnH,
    likeBtnH * 0.3
  );
  ctx.fillStyle = likeClicked ? "#0284c7" : "#1e293b";
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = likeClicked ? "#bae6fd" : "rgba(148, 163, 184, 0.5)";
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${Math.max(11, Math.round(likeBtnH * 0.42))}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("👍 LIKE", likeCenterX, likeCenterY + 1);
  ctx.restore();

  if (progressRatio >= 0.32 && progressRatio <= 0.52) {
    const burstP = (progressRatio - 0.32) / 0.2;
    for (let s = 0; s < 4; s++) {
      const ang = (s * Math.PI) / 2 + burstP * 1.2;
      const dist = likeBtnH * (0.45 + burstP * 0.45);
      drawMini4PointStar(
        ctx,
        likeCenterX + Math.cos(ang) * dist,
        likeCenterY + Math.sin(ang) * dist,
        6 * (1 - burstP * 0.5),
        "#fde047"
      );
    }
  }

  ctx.save();
  const subCenterX = subBtnX + subBtnW / 2;
  const subCenterY = subBtnY + subBtnH / 2;
  ctx.translate(subCenterX, subCenterY);
  ctx.scale(subBounce, subBounce);
  ctx.translate(-subCenterX, -subCenterY);

  drawRoundedRectPath(
    ctx,
    subBtnX,
    subBtnY,
    subBtnW,
    subBtnH,
    subBtnH * 0.3
  );
  ctx.fillStyle = subClicked ? "#d97706" : "#dc2626";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = subClicked ? "#fef08a" : "#fca5a5";
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = `900 ${Math.max(10, Math.round(subBtnH * 0.36))}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    subClicked ? "🔔 INSCRITO ✨" : "🔔 INSCREVER-SE",
    subCenterX,
    subCenterY + 1
  );
  ctx.restore();

  if (progressRatio >= 0.52 && progressRatio <= 0.82) {
    const bellP = (progressRatio - 0.52) / 0.3;
    for (let s = 0; s < 5; s++) {
      const ang = (s * Math.PI * 2) / 5 + bellP * 1.5;
      const dist = subBtnH * (0.55 + bellP * 0.35);
      drawMini4PointStar(
        ctx,
        subCenterX + Math.cos(ang) * dist,
        subCenterY + Math.sin(ang) * dist,
        7 * (1 - bellP * 0.4),
        "#fef08a"
      );
    }
  }

  ctx.restore();
}

/**
 * 5. Barra Dourada de Retenção na Base do Vídeo (Com Estrelinha Guia)
 */
export function drawRetentionGoldProgressBar(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  overallProgressRatio: number,
  enabled = true
): void {
  if (!enabled) return;

  const clamped = Math.max(0.01, Math.min(1, overallProgressRatio));
  const barHeight = Math.max(5, Math.round(height * 0.0065));
  const y = height - barHeight;
  const filledW = width * clamped;

  ctx.save();

  ctx.fillStyle = "rgba(2, 6, 23, 0.55)";
  ctx.fillRect(0, y, width, barHeight);

  ctx.fillStyle = "#fbbf24";
  ctx.fillRect(0, y, filledW, barHeight);

  const tipX = Math.min(width - 6, Math.max(6, filledW));
  const tipY = y + barHeight / 2;
  drawMini4PointStar(ctx, tipX, tipY, barHeight * 1.45, "#fef08a");

  ctx.restore();
}
