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
 * 1. Acabamento de Lente de Cinema 3D: Raios Solares Volumétricos ("God Rays") + Vinheta Suave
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

  // A. Moving Volumetric Golden Sunbeams ("God Rays") from upper sky
  const sway = Math.sin(progressRatio * Math.PI * 2) * width * 0.045;
  const sourceX = width * 0.24 + sway;
  const sourceY = -height * 0.12;

  const rayColor =
    colorGrading === "vibrant_pop"
      ? "rgba(186, 230, 253, 0.065)"
      : "rgba(253, 224, 71, 0.075)";

  for (let r = 0; r < 3; r++) {
    const spreadBase = width * (0.22 + r * 0.26) + sway * (1.2 - r * 0.25);
    const rayWidth = width * (0.14 + r * 0.03);

    const rayGrad = ctx.createLinearGradient(
      sourceX,
      0,
      spreadBase,
      height * 0.78
    );
    rayGrad.addColorStop(0, rayColor);
    rayGrad.addColorStop(0.55, "rgba(254, 240, 138, 0.025)");
    rayGrad.addColorStop(1, "rgba(254, 240, 138, 0)");

    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(sourceX - width * 0.03, sourceY);
    ctx.lineTo(sourceX + width * 0.05, sourceY);
    ctx.lineTo(spreadBase + rayWidth, height * 0.82);
    ctx.lineTo(spreadBase - rayWidth * 0.5, height * 0.82);
    ctx.closePath();
    ctx.fill();
  }

  // B. Warm Top Rim Glow + Soft Studio Edge Vignette
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.34,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.76
  );
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(0.72, "rgba(2, 6, 23, 0.06)");
  vignette.addColorStop(1, "rgba(2, 6, 23, 0.32)");

  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}

/**
 * 2. Marca d'Água Oficial do Canal ("TV Bug") com a Logo Oficial do Mundo Encantado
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

  // Responsive size that stays crisp on both 16:9 and 9:16 Shorts
  const badgeSize = isVertical
    ? Math.round(width * 0.145)
    : Math.round(height * 0.135);
  const padX = isVertical ? Math.round(width * 0.04) : Math.round(width * 0.026);
  const padY = isVertical
    ? Math.round(height * 0.028)
    : Math.round(height * 0.032);

  const floatOffsetY = Math.sin(progressRatio * Math.PI * 2) * 2.5;
  const x =
    position === "top_left" ? padX : width - badgeSize - padX;
  const y = padY + floatOffsetY;
  const cx = x + badgeSize / 2;
  const cy = y + badgeSize / 2;

  ctx.save();
  ctx.globalAlpha = 0.9;

  // Subtle golden halo behind the medallion
  const haloGrad = ctx.createRadialGradient(
    cx,
    cy,
    badgeSize * 0.25,
    cx,
    cy,
    badgeSize * 0.62
  );
  haloGrad.addColorStop(0, "rgba(251, 191, 36, 0.36)");
  haloGrad.addColorStop(1, "rgba(251, 191, 36, 0)");
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, badgeSize * 0.62, 0, Math.PI * 2);
  ctx.fill();

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.drawImage(img, x, y, badgeSize, badgeSize);
    ctx.shadowBlur = 0;

    // Periodic sparkle star on the edge of the logo medallion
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
    // Fallback emblem if image is still loading on very first frame
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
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
 * 3. Tarja Cinematográfica de Apresentação do Personagem ("Lower Third" em Pergaminho Dourado)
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
  // Show during the first 34% of Take 01 (Mascot Hook) or Take 02 (Main Story Character Intro), never on final CTA take
  if (takeIndex >= totalTakes - 1) return;
  if (takeIndex > 2) return;
  if (progressRatio < 0.03 || progressRatio > 0.35) return;

  const rawName = (take.personagem_voz || "").trim();
  if (!rawName) return;

  const isMascot = rawName.toLowerCase().includes("mascote");
  const isNarrator = rawName.toLowerCase().includes("narrador");

  // Only show on Take 01 for Mascot or Take 02 for the main Biblical character/narrator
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

  // Smooth slide-in and slide-out animation
  let animAlpha = 1;
  let offsetX = 0;
  if (progressRatio < 0.09) {
    const t = (progressRatio - 0.03) / 0.06;
    const ease = 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
    animAlpha = ease;
    offsetX = -(1 - ease) * 60;
  } else if (progressRatio > 0.28) {
    const t = (progressRatio - 0.28) / 0.07;
    const ease = 1 - Math.max(0, Math.min(1, t));
    animAlpha = ease;
    offsetX = -(1 - ease) * 45;
  }

  const isVertical = height > width;
  const cardH = isVertical
    ? Math.round(height * 0.062)
    : Math.round(height * 0.088);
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
  // Position in upper-left/mid-left safe zone so it never collides with bottom subtitles
  const baseY = isVertical
    ? Math.round(height * 0.115)
    : Math.round(height * 0.135);

  // Dark Navy + Gold Rim Badge
  const bgGrad = ctx.createLinearGradient(baseX, baseY, baseX + cardW, baseY);
  bgGrad.addColorStop(0, "rgba(15, 23, 42, 0.92)");
  bgGrad.addColorStop(0.85, "rgba(30, 41, 59, 0.88)");
  bgGrad.addColorStop(1, "rgba(15, 23, 42, 0.75)");

  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;

  drawRoundedRectPath(ctx, baseX, baseY, cardW, cardH, cardH * 0.28);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
  ctx.stroke();

  // Left Gold Accent Bar / Logo Medallion
  const img = logoImg || getCachedOfficialChannelLogo();
  const avatarCenterX = baseX + iconBoxW * 0.52;
  const avatarCenterY = baseY + cardH * 0.5;
  const avatarR = cardH * 0.36;

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarCenterX, avatarCenterY, avatarR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(
      img,
      avatarCenterX - avatarR,
      avatarCenterY - avatarR,
      avatarR * 2,
      avatarR * 2
    );
    ctx.restore();

    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(avatarCenterX, avatarCenterY, avatarR, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawMini4PointStar(
      ctx,
      avatarCenterX,
      avatarCenterY,
      avatarR * 0.75,
      "#fbbf24"
    );
  }

  // Texts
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
 * 4. Card 3D Animado de "LIKE 👍 + INSCREVER-SE 🔔" com a Logo Oficial no Último Take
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

  // Smooth spring entrance between 0.08 and 0.18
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
  // Positioned at top-center on the final take so it never blocks the character's face or bottom subtitles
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

  // Card 3D Glass Dark + Golden Border
  ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;

  const cardGrad = ctx.createLinearGradient(
    cardX,
    cardY,
    cardX + cardW,
    cardY + cardH
  );
  cardGrad.addColorStop(0, "rgba(15, 23, 42, 0.95)");
  cardGrad.addColorStop(0.5, "rgba(30, 27, 75, 0.94)");
  cardGrad.addColorStop(1, "rgba(15, 23, 42, 0.95)");

  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardH * 0.32);
  ctx.fillStyle = cardGrad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#fbbf24";
  ctx.stroke();

  // Left: Official Channel Logo Avatar
  const img = logoImg || getCachedOfficialChannelLogo();
  const avatarR = Math.round(cardH * 0.38);
  const avatarCX = cardX + Math.round(cardH * 0.55);
  const avatarCY = cardY + Math.round(cardH * 0.5);

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarCX, avatarCY, avatarR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(
      img,
      avatarCX - avatarR,
      avatarCY - avatarR,
      avatarR * 2,
      avatarR * 2
    );
    ctx.restore();

    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(avatarCX, avatarCY, avatarR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Channel Name & Callout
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

  // Right Side Buttons: 1) Blue 3D LIKE Button + 2) Red/Gold 3D INSCREVER-SE Button
  const subBtnW = Math.round(cardW * 0.29);
  const subBtnH = Math.round(cardH * 0.62);
  const subBtnX = cardX + cardW - subBtnW - Math.round(cardH * 0.2);
  const subBtnY = cardY + Math.round((cardH - subBtnH) / 2);

  const likeBtnW = Math.round(cardW * 0.17);
  const likeBtnH = subBtnH;
  const likeBtnX = subBtnX - likeBtnW - Math.round(cardH * 0.14);
  const likeBtnY = subBtnY;

  // Draw LIKE Button
  ctx.save();
  const likeCenterX = likeBtnX + likeBtnW / 2;
  const likeCenterY = likeBtnY + likeBtnH / 2;
  ctx.translate(likeCenterX, likeCenterY);
  ctx.scale(likeBounce, likeBounce);
  ctx.translate(-likeCenterX, -likeCenterY);

  const likeGrad = ctx.createLinearGradient(
    likeBtnX,
    likeBtnY,
    likeBtnX,
    likeBtnY + likeBtnH
  );
  if (likeClicked) {
    likeGrad.addColorStop(0, "#38bdf8");
    likeGrad.addColorStop(1, "#0284c7");
  } else {
    likeGrad.addColorStop(0, "#1e293b");
    likeGrad.addColorStop(1, "#0f172a");
  }

  drawRoundedRectPath(
    ctx,
    likeBtnX,
    likeBtnY,
    likeBtnW,
    likeBtnH,
    likeBtnH * 0.3
  );
  ctx.fillStyle = likeGrad;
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

  // Sparkle burst when LIKE is clicked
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

  // Draw INSCREVER-SE / INSCRITO 🔔 Button
  ctx.save();
  const subCenterX = subBtnX + subBtnW / 2;
  const subCenterY = subBtnY + subBtnH / 2;
  ctx.translate(subCenterX, subCenterY);
  ctx.scale(subBounce, subBounce);
  ctx.translate(-subCenterX, -subCenterY);

  const subGrad = ctx.createLinearGradient(
    subBtnX,
    subBtnY,
    subBtnX,
    subBtnY + subBtnH
  );
  if (subClicked) {
    subGrad.addColorStop(0, "#f59e0b");
    subGrad.addColorStop(1, "#d97706");
  } else {
    subGrad.addColorStop(0, "#ef4444");
    subGrad.addColorStop(1, "#b91c1c");
  }

  drawRoundedRectPath(
    ctx,
    subBtnX,
    subBtnY,
    subBtnW,
    subBtnH,
    subBtnH * 0.3
  );
  ctx.fillStyle = subGrad;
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

  // Golden stars around Subscribe button when clicked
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

  // Subtle dark track
  ctx.fillStyle = "rgba(2, 6, 23, 0.55)";
  ctx.fillRect(0, y, width, barHeight);

  // Glowing Golden Progress Fill
  const barGrad = ctx.createLinearGradient(0, y, filledW, y);
  barGrad.addColorStop(0, "#f59e0b");
  barGrad.addColorStop(0.7, "#fbbf24");
  barGrad.addColorStop(1, "#fef08a");

  ctx.fillStyle = barGrad;
  ctx.fillRect(0, y, filledW, barHeight);

  // Glowing Star Tip
  const tipX = Math.min(width - 6, Math.max(6, filledW));
  const tipY = y + barHeight / 2;
  drawMini4PointStar(ctx, tipX, tipY, barHeight * 1.45, "#fef08a");

  ctx.restore();
}
