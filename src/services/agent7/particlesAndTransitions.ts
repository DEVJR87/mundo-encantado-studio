import {
  FlowTake,
  ParticleStyleType,
  PostProductionConfig,
  TransitionStyleType,
} from "../../data/initialProjects";

export const PARTICLE_STYLE_OPTIONS: Array<{
  id: ParticleStyleType;
  label: string;
}> = [
  { id: "auto_context", label: "✨ Automático por Cena (Inteligente)" },
  { id: "gold_stars", label: "⭐ Estrelas Douradas 4 Pontas (Pixar)" },
  { id: "divine_dust", label: "🌟 Poeira de Ouro & Luz Divina" },
  { id: "glowing_hearts", label: "❤️ Corações Iluminados (Amor / Oração)" },
  { id: "ocean_bubbles", label: "🫧 Bolhas Mágicas do Mar (Arca / Águas)" },
  { id: "musical_notes", label: "🎵 Notas Musicais Brilhantes (Alegria)" },
  { id: "blessing_rain", label: "🌧️ Chuva de Bênçãos Douradas" },
  { id: "celestial_glow", label: "☁️ Luzes Celestiais Suaves" },
  { id: "joyful_confetti", label: "🎉 Confetes de Vitória & Festa" },
  { id: "off", label: "🚫 Desativadas (Sem Partículas)" },
];

export const TRANSITION_STYLE_OPTIONS: Array<{
  id: TransitionStyleType;
  label: string;
}> = [
  { id: "magic_flash", label: "✨ Clarão Mágico Dourado (Pixar)" },
  { id: "circle_iris", label: "🎯 Íris Circular de Desenho Clássico" },
  { id: "starlight_curtain", label: "🌟 Cortina de Luz Estelar" },
  { id: "zoom_punch", label: "🚀 Zoom Dinâmico de Transição" },
  { id: "celestial_glow_fade", label: "☁️ Brilho Celestial Acolhedor" },
  { id: "smooth_fade", label: "🎬 Passagem Suave Cinematográfica" },
];

export interface CameraTransformResult {
  scale: number;
  offsetX: number;
  offsetY: number;
  scaledW: number;
  scaledH: number;
}

export function computeDynamicCameraTransform(
  width: number,
  height: number,
  progressRatio: number,
  take: FlowTake,
  cameraMotion: PostProductionConfig["cameraMotion"],
  variationSeed = 1
): CameraTransformResult {
  const isOpeningHook = take.numero_take === 1;
  const modeIndex = (take.numero_take + variationSeed) % 4;

  let scale = 1.04;
  let panXRatio = 0;
  let panYRatio = 0;

  if (cameraMotion === "gentle_float") {
    scale = 1.04 + Math.sin(progressRatio * Math.PI) * 0.03;
    panXRatio = Math.sin(progressRatio * Math.PI * 2) * 0.01;
    panYRatio = Math.cos(progressRatio * Math.PI * 2) * 0.008;
  } else if (isOpeningHook) {
    const hookBoost =
      progressRatio < 0.22
        ? (progressRatio / 0.22) * 0.08
        : 0.08 + ((progressRatio - 0.22) / 0.78) * 0.05;
    scale = 1.03 + hookBoost;
    panYRatio = -progressRatio * 0.015;
  } else if (modeIndex === 0) {
    scale = 1.03 + progressRatio * 0.11;
    panXRatio = Math.sin(progressRatio * Math.PI) * 0.018;
  } else if (modeIndex === 1) {
    scale = 1.14 - progressRatio * 0.09;
    panYRatio = (0.5 - progressRatio) * 0.02;
  } else if (modeIndex === 2) {
    scale = 1.08 + Math.sin(progressRatio * Math.PI) * 0.04;
    panXRatio = (progressRatio - 0.5) * 0.04;
  } else {
    scale = 1.08 + Math.cos(progressRatio * Math.PI) * 0.04;
    panXRatio = (0.5 - progressRatio) * 0.04;
  }

  const scaledW = width * scale;
  const scaledH = height * scale;
  const baseOffsetX = (width - scaledW) / 2;
  const baseOffsetY = (height - scaledH) / 2;

  return {
    scale,
    offsetX: baseOffsetX + width * panXRatio,
    offsetY: baseOffsetY + height * panYRatio,
    scaledW,
    scaledH,
  };
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(0, 0, size, 0);
  ctx.quadraticCurveTo(0, 0, 0, size);
  ctx.quadraticCurveTo(0, 0, -size, 0);
  ctx.quadraticCurveTo(0, 0, 0, -size);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawMiniHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size, -size * 0.4, -size * 0.5, -size, 0, -size * 0.35);
  ctx.bezierCurveTo(size * 0.5, -size, size, -size * 0.4, 0, size * 0.35);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export function drawContextualParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  take: FlowTake,
  totalTakes: number,
  config: PostProductionConfig
): void {
  if (!config.magicParticles || config.particleStyle === "off") return;

  const isClosingTake = take.numero_take === totalTakes;
  let activeStyle: ParticleStyleType = config.particleStyle || "auto_context";

  if (activeStyle === "auto_context") {
    if (isClosingTake) {
      activeStyle = "joyful_confetti";
    } else if (take.numero_take % 3 === 0) {
      activeStyle = "divine_dust";
    } else if (take.numero_take % 2 === 0) {
      activeStyle = "celestial_glow";
    } else {
      activeStyle = "gold_stars";
    }
  }

  const seedOffset = (config.variationSeed || 1) * 19 + take.numero_take * 11;
  const particleCount = activeStyle === "joyful_confetti" ? 26 : 20;

  ctx.save();
  const confettiColors = [
    "#FBBF24",
    "#38BDF8",
    "#34D399",
    "#FB7185",
    "#A78BFA",
  ];

  for (let p = 0; p < particleCount; p++) {
    const px =
      ((p * 139 + seedOffset * 23 + progressRatio * 200) % (width - 40)) + 20;
    const py =
      activeStyle === "blessing_rain"
        ? ((p * 89 + progressRatio * 280) % (height - 60)) + 30
        : height -
          (((p * 89 + seedOffset * 17 + progressRatio * 240) % (height - 60)) +
            30);
    const pulse = 0.55 + Math.sin(progressRatio * Math.PI * 6 + p) * 0.4;
    const alpha = Math.max(0.2, Math.min(0.92, pulse));

    if (activeStyle === "gold_stars") {
      if (p % 2 === 0) {
        drawFourPointStar(
          ctx,
          px,
          py,
          4.8 + (p % 3) * 2.2 * pulse,
          `rgba(253, 224, 71, ${alpha})`
        );
      } else {
        ctx.beginPath();
        ctx.arc(px, py, 2.5 + (p % 2), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(254, 240, 138, ${alpha})`;
        ctx.fill();
      }
    } else if (activeStyle === "divine_dust") {
      const r = 2 + (p % 3) * 1.6;
      ctx.beginPath();
      ctx.arc(px, py, r * 2.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(251, 191, 36, ${alpha * 0.28})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 251, 235, ${alpha})`;
      ctx.fill();
    } else if (activeStyle === "glowing_hearts") {
      drawMiniHeart(
        ctx,
        px,
        py,
        6 + (p % 3) * 2,
        p % 2 === 0
          ? `rgba(251, 113, 133, ${alpha})`
          : `rgba(253, 224, 71, ${alpha})`
      );
    } else if (activeStyle === "ocean_bubbles") {
      const rad = 4 + (p % 4) * 2.2;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(125, 211, 252, ${alpha})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.22})`;
      ctx.fill();
    } else if (activeStyle === "musical_notes") {
      ctx.font = `bold ${14 + (p % 3) * 4}px sans-serif`;
      ctx.fillStyle =
        p % 2 === 0
          ? `rgba(251, 191, 36, ${alpha})`
          : `rgba(56, 189, 248, ${alpha})`;
      ctx.fillText(p % 2 === 0 ? "♪" : "♫", px, py);
    } else if (activeStyle === "blessing_rain") {
      ctx.strokeStyle = `rgba(253, 224, 71, ${alpha * 0.85})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - 3, py + 12);
      ctx.stroke();
    } else if (activeStyle === "celestial_glow") {
      const radius = 3.5 + (p % 3) * 1.8;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fillStyle =
        p % 2 === 0
          ? `rgba(125, 211, 252, ${alpha})`
          : `rgba(254, 249, 195, ${alpha})`;
      ctx.fill();
    } else if (activeStyle === "joyful_confetti") {
      const color =
        confettiColors[(p + take.numero_take) % confettiColors.length];
      drawFourPointStar(ctx, px, py, 5 + (p % 3) * 1.8, color);
    }
  }
  ctx.restore();
}

export function drawTakeTransitionOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  transitionStyle: TransitionStyleType = "magic_flash"
): void {
  const isStart = progressRatio < 0.08;
  const isEnd = progressRatio > 0.94;
  if (!isStart && !isEnd) return;

  const intensity = isStart
    ? 1 - progressRatio / 0.08
    : (progressRatio - 0.94) / 0.06;

  ctx.save();
  if (transitionStyle === "magic_flash") {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      10,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.7
    );
    grad.addColorStop(0, `rgba(254, 243, 199, ${intensity * 0.42})`);
    grad.addColorStop(1, `rgba(245, 158, 11, ${intensity * 0.14})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (transitionStyle === "circle_iris") {
    ctx.fillStyle = `rgba(2, 6, 23, ${intensity * 0.55})`;
    ctx.fillRect(0, 0, width, height);
  } else if (transitionStyle === "starlight_curtain") {
    const sweepX = width * (isStart ? progressRatio / 0.08 : (progressRatio - 0.94) / 0.06);
    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0, `rgba(251, 191, 36, ${intensity * 0.35})`);
    grad.addColorStop(1, `rgba(56, 189, 248, ${intensity * 0.25})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    drawFourPointStar(ctx, sweepX, height * 0.3, 16, "#FDE047");
    drawFourPointStar(ctx, sweepX, height * 0.7, 14, "#38BDF8");
  } else if (transitionStyle === "zoom_punch") {
    ctx.strokeStyle = `rgba(251, 191, 36, ${intensity * 0.5})`;
    ctx.lineWidth = 14 * intensity;
    ctx.strokeRect(0, 0, width, height);
  } else if (transitionStyle === "celestial_glow_fade") {
    ctx.fillStyle = `rgba(186, 230, 253, ${intensity * 0.36})`;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = `rgba(9, 13, 22, ${intensity * 0.42})`;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}
