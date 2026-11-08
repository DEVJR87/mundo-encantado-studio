import { FlowTake } from "../../data/initialProjects";

/**
 * Built-in Procedural 3D Pixar-Style Character Animator
 * Renders animated sky, clouds, sea/hills, blinking eyes, waving arms, and lip-sync mouth on <canvas>
 * when a take has not yet been rendered with an AI 3D image or Veo MP4 clip.
 */
export function drawProceduralAnimated3DScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  take: FlowTake,
  projectTema: string,
  totalTakesCount: number
): void {
  const t = progressRatio * Math.PI * 2;
  const promptLower = (
    take.prompt_veo_en +
    " " +
    take.personagem_voz +
    " " +
    projectTema
  ).toLowerCase();
  const isSeaScene =
    promptLower.includes("sea") ||
    promptLower.includes("water") ||
    promptLower.includes("boat") ||
    promptLower.includes("águas") ||
    promptLower.includes("mar");
  const isNightScene =
    promptLower.includes("night") || promptLower.includes("star");

  // 1. Dynamic 3D Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  if (isNightScene) {
    skyGrad.addColorStop(0, "#0B132B");
    skyGrad.addColorStop(0.55, "#1C2541");
    skyGrad.addColorStop(1, "#3A506B");
  } else {
    skyGrad.addColorStop(0, "#1E3A8A");
    skyGrad.addColorStop(0.45, "#38BDF8");
    skyGrad.addColorStop(0.8, "#FDE68A");
    skyGrad.addColorStop(1, "#F59E0B");
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Warm Glowing Sun / Moon with Animated Rays
  const sunX = width * 0.78 + Math.sin(t * 0.5) * 15;
  const sunY = height * 0.22;
  const sunRadius = Math.min(width, height) * 0.14;
  const sunGlow = ctx.createRadialGradient(
    sunX,
    sunY,
    sunRadius * 0.2,
    sunX,
    sunY,
    sunRadius * 2.4
  );
  sunGlow.addColorStop(0, "rgba(254, 240, 138, 0.95)");
  sunGlow.addColorStop(0.4, "rgba(251, 191, 36, 0.4)");
  sunGlow.addColorStop(1, "rgba(251, 191, 36, 0)");
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunRadius * 2.4, 0, Math.PI * 2);
  ctx.fill();

  // 3. Drifting 3D Soft Clouds
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  for (let c = 0; c < 4; c++) {
    const cx =
      ((width * (0.15 + c * 0.25) +
        progressRatio * 65 * (c % 2 === 0 ? 1 : -1)) %
        (width + 160)) -
      80;
    const cy = height * (0.16 + (c % 2) * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.arc(cx + 30, cy - 10, 46, 0, Math.PI * 2);
    ctx.arc(cx + 64, cy, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Environment Foreground: Moving Turquoise Sea Waves OR Sunlit Green Hills
  if (isSeaScene) {
    for (let wLayer = 0; wLayer < 3; wLayer++) {
      const waveBaseY = height * (0.68 + wLayer * 0.08);
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 20) {
        const wy =
          waveBaseY +
          Math.sin(x * 0.015 + progressRatio * Math.PI * 6 + wLayer) * 14;
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle =
        wLayer === 0 ? "#0284C7" : wLayer === 1 ? "#0369A1" : "#075985";
      ctx.fill();
    }
  } else {
    // Rolling Green Pixar Valley Hills with Swaying Motion
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 30) {
      const hy = height * 0.68 + Math.sin(x * 0.005 + take.numero_take) * 35;
      ctx.lineTo(x, hy);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    const hillGrad = ctx.createLinearGradient(0, height * 0.65, 0, height);
    hillGrad.addColorStop(0, "#22C55E");
    hillGrad.addColorStop(1, "#15803D");
    ctx.fillStyle = hillGrad;
    ctx.fill();
  }

  // 5. Animated 3D Character Rig (Breathing, Walking/Bobbing, Blinking Eyes, Waving Arm, and Real-Time Lip-Sync Mouth)
  const isMascot =
    take.personagem_voz.toLowerCase().includes("mascote") ||
    take.numero_take === 1 ||
    take.numero_take === totalTakesCount;
  const isJesus =
    take.personagem_voz.toLowerCase().includes("jesus") ||
    promptLower.includes("jesus");

  const charCenterX =
    width * 0.5 + Math.sin(progressRatio * Math.PI * 2) * 22;
  const walkBobY = Math.abs(Math.sin(progressRatio * Math.PI * 8)) * 14;
  const charBaseY = height * 0.72 - walkBobY;
  const scaleUnit = Math.min(width, height) / 720;

  ctx.save();
  ctx.translate(charCenterX, charBaseY);
  ctx.scale(scaleUnit, scaleUnit);

  // Subtle Golden Halo if Jesus
  if (isJesus) {
    const haloGrad = ctx.createRadialGradient(0, -165, 20, 0, -165, 115);
    haloGrad.addColorStop(0, "rgba(253, 224, 71, 0.55)");
    haloGrad.addColorStop(1, "rgba(253, 224, 71, 0)");
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(0, -165, 115, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated Waving Right Arm
  const armAngle = -0.45 + Math.sin(progressRatio * Math.PI * 10) * 0.35;
  ctx.save();
  ctx.translate(68, -75);
  ctx.rotate(armAngle);
  ctx.fillStyle = "#FDBA74";
  ctx.beginPath();
  ctx.roundRect(0, -14, 78, 28, 14);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(78, 0, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Left Arm
  const leftArmAngle = 0.35 + Math.cos(progressRatio * Math.PI * 6) * 0.15;
  ctx.save();
  ctx.translate(-68, -75);
  ctx.rotate(leftArmAngle);
  ctx.fillStyle = "#FDBA74";
  ctx.beginPath();
  ctx.roundRect(-78, -14, 78, 28, 14);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-78, 0, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Torso / Tunic / Bright Yellow Mascot T-Shirt
  ctx.fillStyle = isMascot ? "#FACC15" : isJesus ? "#F8FAFC" : "#D6D3D1";
  ctx.beginPath();
  ctx.roundRect(-76, -110, 152, 135, 34);
  ctx.fill();

  // Collar or Sky-Blue Sash
  if (isMascot) {
    ctx.strokeStyle = "#EA580C";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, -108, 36, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else if (isJesus) {
    ctx.fillStyle = "#38BDF8";
    ctx.beginPath();
    ctx.moveTo(-65, -108);
    ctx.lineTo(-20, -108);
    ctx.lineTo(65, 20);
    ctx.lineTo(20, 20);
    ctx.closePath();
    ctx.fill();
  }

  // 3D Shaded Head
  const headGrad = ctx.createRadialGradient(-18, -185, 15, 0, -170, 82);
  headGrad.addColorStop(0, "#FED7AA");
  headGrad.addColorStop(1, "#FB923C");
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.arc(0, -172, 74, 0, Math.PI * 2);
  ctx.fill();

  // Rosy Pixar Cheeks
  ctx.fillStyle = "rgba(244, 63, 94, 0.28)";
  ctx.beginPath();
  ctx.arc(-42, -155, 16, 0, Math.PI * 2);
  ctx.arc(42, -155, 16, 0, Math.PI * 2);
  ctx.fill();

  // Voluminous Curly Hair
  ctx.fillStyle = isJesus ? "#573B26" : "#3E2723";
  const curls = [
    [-55, -215, 30],
    [-28, -235, 36],
    [8, -240, 38],
    [42, -230, 34],
    [62, -205, 28],
    [-68, -185, 24],
    [68, -185, 24],
  ];
  curls.forEach(([cx, cy, cr]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
  });

  // Expressive Blinking Eyes
  const isBlinking =
    (progressRatio > 0.28 && progressRatio < 0.31) ||
    (progressRatio > 0.72 && progressRatio < 0.75);
  const lookOffsetX = Math.sin(progressRatio * Math.PI * 4) * 3;

  if (isBlinking) {
    ctx.strokeStyle = "#3E2723";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-40, -175);
    ctx.lineTo(-14, -175);
    ctx.moveTo(14, -175);
    ctx.lineTo(40, -175);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.ellipse(-27, -175, 16, 19, 0, 0, Math.PI * 2);
    ctx.ellipse(27, -175, 16, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#451A03";
    ctx.beginPath();
    ctx.arc(-27 + lookOffsetX, -175, 9.5, 0, Math.PI * 2);
    ctx.arc(27 + lookOffsetX, -175, 9.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(-30 + lookOffsetX, -180, 3.8, 0, Math.PI * 2);
    ctx.arc(24 + lookOffsetX, -180, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows (Moving expressively with speech)
  const browLift = Math.abs(Math.sin(progressRatio * Math.PI * 12)) * 5;
  ctx.strokeStyle = "#3E2723";
  ctx.lineWidth = 5.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-42, -198 - browLift);
  ctx.quadraticCurveTo(-27, -206 - browLift, -12, -198 - browLift);
  ctx.moveTo(12, -198 - browLift);
  ctx.quadraticCurveTo(27, -206 - browLift, 42, -198 - browLift);
  ctx.stroke();

  // Cute Pixar Nose
  ctx.fillStyle = "#F97316";
  ctx.beginPath();
  ctx.ellipse(0, -158, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Real-Time Lip-Sync Animated Mouth
  const mouthOpen =
    take.tipo_audio === "lip_sync" && progressRatio < 0.92
      ? 4 + Math.abs(Math.sin(progressRatio * Math.PI * 28)) * 16
      : 4;
  ctx.fillStyle = "#7F1D1D";
  ctx.beginPath();
  ctx.ellipse(0, -134, 18, mouthOpen, 0, 0, Math.PI);
  ctx.fill();

  if (mouthOpen > 8) {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(-11, -134, 22, 4);
    ctx.fillStyle = "#FB7185";
    ctx.beginPath();
    ctx.arc(0, -134 + mouthOpen * 0.65, 8, 0, Math.PI, false);
    ctx.fill();
  }

  ctx.restore();
}
