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
  { id: "page_turn", label: "📖 Virar Página de Livro (Visual + Som)" },
  { id: "glitch_flash", label: "⚡ Glitch / Flash Curiosidades (Visual + Som)" },
  { id: "starlight_curtain", label: "💨 Vento Mágico / Cortina Estelar (Whoosh)" },
  { id: "circle_iris", label: "🎯 Íris Circular de Desenho Clássico" },
  { id: "magic_flash", label: "✨ Clarão de Varinha Mágica (Pixar)" },
  { id: "zoom_punch", label: "🚀 Zoom Impacto Dinâmico (Swoosh)" },
  { id: "celestial_glow_fade", label: "☁️ Brilho Celestial Acolhedor" },
  { id: "smooth_fade", label: "🎬 Passagem Suave s/ Som Forte" },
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
  transitionStyle: TransitionStyleType = "page_turn",
  takeIndex = 0,
  totalTakes = 1
): void {
  // Never show start transition at 00:00 of Take 01, and never show end transition on the final take
  const allowStart = takeIndex > 0;
  const allowEnd = takeIndex < totalTakes - 1;

  if (transitionStyle === "page_turn") {
    // Single, continuous 3D Storybook Page Turn sweeping cleanly from right to left across the take boundary:
    // - Last 3% of previous take (progressRatio > 0.97): page edge begins curling in on the far right (100% -> 82% width)
    // - First 5.5% of new take (progressRatio < 0.055): page curls swiftly across and exits off the left edge (82% -> -15% width)
    // - Crucially: the new take is revealed cleanly on the right of the curl (no yellow fog over the new scene!)
    const isTurnEnd = allowEnd && progressRatio > 0.97;
    const isTurnStart = allowStart && progressRatio < 0.055;
    if (!isTurnEnd && !isTurnStart) return;

    //overallTurnProgress goes smoothly from 0.0 (right edge) to 1.0 (completely exited off left edge)
    const overallTurnProgress = isTurnEnd
      ? ((progressRatio - 0.97) / 0.03) * 0.22
      : 0.22 + (progressRatio / 0.055) * 0.78;

    const foldX = width * (1.02 - overallTurnProgress * 1.18);
    const curlWidth = Math.max(
      44,
      width * 0.11 * Math.sin(overallTurnProgress * Math.PI)
    );

    ctx.save();

    // 1. Soft Shadow cast immediately to the right of the curling page fold
    const shadowGrad = ctx.createLinearGradient(
      foldX,
      0,
      foldX + curlWidth * 1.35,
      0
    );
    shadowGrad.addColorStop(0, "rgba(2, 6, 23, 0.48)");
    shadowGrad.addColorStop(1, "rgba(2, 6, 23, 0)");
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(foldX, 0, curlWidth * 1.35, height);

    // 2. 3D Curved Paper Cylinder Highlight (The physical curling page flap)
    const flapLeft = foldX - curlWidth * 0.65;
    const flapRight = foldX + curlWidth * 0.35;
    const flapGrad = ctx.createLinearGradient(flapLeft, 0, flapRight, 0);
    flapGrad.addColorStop(0, "#B45309");
    flapGrad.addColorStop(0.28, "#FEF3C7");
    flapGrad.addColorStop(0.6, "#FFFFFF");
    flapGrad.addColorStop(0.88, "#FDE68A");
    flapGrad.addColorStop(1, "#92400E");

    ctx.fillStyle = flapGrad;
    ctx.beginPath();
    ctx.moveTo(flapLeft, 0);
    ctx.lineTo(flapRight, 0);
    ctx.lineTo(flapRight - curlWidth * 0.2, height);
    ctx.lineTo(flapLeft - curlWidth * 0.2, height);
    ctx.closePath();
    ctx.fill();

    // Golden Book Page Edge Line
    ctx.strokeStyle = "rgba(245, 158, 11, 0.9)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(flapRight, 0);
    ctx.lineTo(flapRight - curlWidth * 0.2, height);
    ctx.stroke();

    ctx.restore();
    return;
  }

  const isStart = allowStart && progressRatio < 0.065;
  const isEnd = allowEnd && progressRatio > 0.935;
  if (!isStart && !isEnd) return;

  // intensity: 1.0 right at the take boundary (0.0 or 1.0), 0.0 inside the take
  const intensity = isStart
    ? 1 - progressRatio / 0.065
    : (progressRatio - 0.935) / 0.065;

  ctx.save();

  if (transitionStyle === "glitch_flash") {
    // High-energy Shorts Glitch: horizontal scanline slices + chromatic RGB bars + flash
    const sliceCount = 7;
    const sliceH = height / sliceCount;
    for (let s = 0; s < sliceCount; s++) {
      const shiftX =
        ((s % 2 === 0 ? 1 : -1) * (18 + (s * 13) % 34)) * intensity;
      try {
        ctx.drawImage(
          ctx.canvas,
          0,
          s * sliceH,
          width,
          sliceH,
          shiftX,
          s * sliceH,
          width,
          sliceH
        );
      } catch {}
      // Neon Cyan / Rose Glitch Bars
      ctx.fillStyle =
        s % 2 === 0
          ? `rgba(56, 189, 248, ${intensity * 0.28})`
          : `rgba(244, 63, 94, ${intensity * 0.26})`;
      ctx.fillRect(
        s % 2 === 0 ? 0 : width * 0.25,
        s * sliceH + sliceH * 0.2,
        width * 0.75,
        sliceH * 0.28
      );
    }
    ctx.fillStyle = `rgba(255, 255, 255, ${intensity * 0.25})`;
    ctx.fillRect(0, 0, width, height);
  } else if (transitionStyle === "circle_iris") {
    // Classic Cartoon Circular Iris closing/opening around center
    const maxRadius = Math.hypot(width / 2, height / 2) * 1.05;
    const openRadius = Math.max(12, maxRadius * (1 - intensity * 0.92));

    ctx.fillStyle = `rgba(2, 6, 23, ${Math.min(0.96, 0.45 + intensity * 0.55)})`;
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(width / 2, height / 2, openRadius, 0, Math.PI * 2, true);
    ctx.fill("evenodd");

    // Bright Golden Cartoon Iris Ring
    ctx.strokeStyle = `rgba(251, 191, 36, ${intensity * 0.9})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, openRadius, 0, Math.PI * 2);
    ctx.stroke();
  } else if (transitionStyle === "starlight_curtain") {
    // Sweeping Curtain of Golden Starlight & 3D Stars across the viewport
    const sweepRatio = isEnd
      ? (progressRatio - 0.915) / 0.085
      : progressRatio / 0.085;
    const sweepX = width * sweepRatio;
    const bandWidth = width * 0.35;
    const grad = ctx.createLinearGradient(
      sweepX - bandWidth,
      0,
      sweepX + bandWidth,
      0
    );
    grad.addColorStop(0, "rgba(251, 191, 36, 0)");
    grad.addColorStop(0.5, `rgba(253, 224, 71, ${intensity * 0.65})`);
    grad.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    drawFourPointStar(ctx, sweepX, height * 0.25, 20, "#FEF08A");
    drawFourPointStar(ctx, sweepX - 35, height * 0.5, 26, "#FBBF24");
    drawFourPointStar(ctx, sweepX + 25, height * 0.75, 18, "#38BDF8");
  } else if (transitionStyle === "zoom_punch") {
    ctx.strokeStyle = `rgba(251, 191, 36, ${intensity * 0.75})`;
    ctx.lineWidth = 24 * intensity;
    ctx.strokeRect(0, 0, width, height);
    ctx.fillStyle = `rgba(254, 243, 199, ${intensity * 0.28})`;
    ctx.fillRect(0, 0, width, height);
  } else if (transitionStyle === "magic_flash") {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      10,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.7
    );
    grad.addColorStop(0, `rgba(254, 243, 199, ${intensity * 0.55})`);
    grad.addColorStop(1, `rgba(245, 158, 11, ${intensity * 0.2})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (transitionStyle === "celestial_glow_fade") {
    ctx.fillStyle = `rgba(186, 230, 253, ${intensity * 0.42})`;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = `rgba(9, 13, 22, ${intensity * 0.48})`;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}
