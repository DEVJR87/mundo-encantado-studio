import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Download,
  Sparkles,
  CheckCircle2,
  Film,
  Loader2,
  Copy,
  Check,
  Image as ImageIcon,
  Upload,
  ExternalLink,
  AlertCircle,
  Wand2,
  Sliders,
  ShieldCheck,
  Trash2,
  CalendarClock,
  BellRing,
  Shuffle,
  Send,
} from "lucide-react";
import {
  DEFAULT_POST_PRODUCTION,
  FlowTake,
  PostProductionConfig,
  YouStoryProduction,
} from "../data/initialProjects";
import {
  uploadApprovedVideoToYouTube,
  YouTubeUploadError,
} from "../services/youtubeAuth";
import {
  blobToDataUrl,
  isRealRenderedThumbnail,
  loadImageElementSafe,
  resolveOptimalVeoDurationSeconds,
  shouldUseNativeVeoAudio,
  VeoDurationMode,
} from "../services/mediaBlobUtils";
import {
  computeDynamicCameraTransform,
  drawContextualParticles,
  drawHighRetentionSubtitles,
  drawTakeTransitionOverlay,
  EMOTION_KEYWORDS,
  getSubtitleBadgePalette,
  MUSIC_MOOD_OPTIONS,
  PARTICLE_STYLE_OPTIONS,
  playLiveMusicThemeSample,
  resolveMusicThemeForProject,
  SUBTITLE_STYLE_OPTIONS,
  TRANSITION_STYLE_OPTIONS,
  triggerContextualTakeSFX,
  triggerPolyphonicMusicStep,
} from "../services/agent7FinishingEngine";
import {
  isValidDiscordWebhookUrl,
  sendProjectVideoToDiscordWebhook,
} from "../services/discordWebhook";

export type CreditSmartMode = "veo_full" | "smart_hybrid" | "storyboard_3d";

interface VideoPreviewPlayerProps {
  project: YouStoryProduction;
  activeTakeIndex: number;
  onSelectTake: (index: number) => void;
  onUpdateTakeAudio: (takeIndex: number, audioUrl: string) => void;
  onUpdateTakeImage: (takeIndex: number, imageUrl: string) => void;
  onUpdateTakeVeoVideo: (takeIndex: number, videoUrl: string) => void;
  onUpdateTakeText?: (
    takeIndex: number,
    updates: { fala_ptbr?: string; prompt_veo_en?: string }
  ) => void;
  onUpdateCompiledVideo: (
    videoUrl: string,
    postProd?: PostProductionConfig
  ) => void;
  onApplyAiEditedProject: (
    updatedTakes: any[],
    postConfig: PostProductionConfig
  ) => void;
  onMarkPublished: (youtubeUrl: string) => void;
  onUpdateThumbnailUrl?: (newThumbUrl: string) => void;
  onRegenerateToken?: () => Promise<string | null>;
  selectedVoice: string;
  autoMultiVoice?: boolean;
  onDeleteProject?: () => void;
  onClearTakeMedia?: (takeIndex: number) => void;
  youtubeAccessToken: string | null;
  onRequestYouTubeLogin: () => void;
  creditMode: CreditSmartMode;
  onChangeCreditMode: (mode: CreditSmartMode) => void;
  discordWebhookUrl?: string;
  autoSendDiscord?: boolean;
  onChangeDiscordWebhookUrl?: (url: string) => void;
}

export const VideoPreviewPlayer: React.FC<VideoPreviewPlayerProps> = ({
  project,
  activeTakeIndex,
  onSelectTake,
  onUpdateTakeAudio,
  onUpdateTakeImage,
  onUpdateTakeVeoVideo,
  onUpdateTakeText,
  onUpdateCompiledVideo,
  onApplyAiEditedProject,
  onMarkPublished,
  onUpdateThumbnailUrl,
  onRegenerateToken,
  selectedVoice,
  autoMultiVoice = true,
  onDeleteProject,
  onClearTakeMedia,
  youtubeAccessToken,
  onRequestYouTubeLogin,
  creditMode,
  onChangeCreditMode,
  discordWebhookUrl = "",
  autoSendDiscord = false,
  onChangeDiscordWebhookUrl,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [takeProgress, setTakeProgress] = useState(0);
  const [synthesizingTake, setSynthesizingTake] = useState<number | null>(null);
  const [renderingImageTake, setRenderingImageTake] = useState<number | null>(
    null
  );
  const [renderingVeoTake, setRenderingVeoTake] = useState<number | null>(null);
  const [buildingFullMedia, setBuildingFullMedia] = useState(false);
  const [buildStepText, setBuildStepText] = useState<string>("");
  const [statusError, setStatusError] = useState<string | null>(null);
  const [activationLink, setActivationLink] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const [postConfig, setPostConfig] = useState<PostProductionConfig>(
    project.postProduction || DEFAULT_POST_PRODUCTION
  );
  const [soundEffectsEnabled, setSoundEffectsEnabled] = useState<boolean>(true);
  const [preferVeoNativeAudio, setPreferVeoNativeAudio] =
    useState<boolean>(true);
  const [includeThumbIntroFrame, setIncludeThumbIntroFrame] =
    useState<boolean>(true);
  const [assemblyProgressPct, setAssemblyProgressPct] = useState<number>(0);
  const [confirmRejectVideo, setConfirmRejectVideo] = useState<boolean>(false);
  const [aiEditPrompt, setAiEditPrompt] = useState<string>("");
  const [isAiEditing, setIsAiEditing] = useState<boolean>(false);
  const [aiEditSummary, setAiEditSummary] = useState<string | null>(null);
  const [veoDurationMode, setVeoDurationMode] =
    useState<VeoDurationMode>("auto");
  const [showRenderConfirm, setShowRenderConfirm] = useState<boolean>(false);

  const [assembledVideoBlob, setAssembledVideoBlob] = useState<Blob | null>(
    null
  );
  const [isAssemblingWebm, setIsAssemblingWebm] = useState(false);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [privacyStatus, setPrivacyStatus] = useState<
    "public" | "unlisted" | "private" | "scheduled"
  >("public");
  const [scheduledDateTime, setScheduledDateTime] = useState<string>("");
  const [madeForKids, setMadeForKids] = useState(true);
  const [isUploadingYouTube, setIsUploadingYouTube] = useState(false);
  const [isSendingDiscord, setIsSendingDiscord] = useState(false);
  const [showInlineDiscordConfig, setShowInlineDiscordConfig] = useState(false);
  const [discordNotice, setDiscordNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const isAssemblingWebmRef = useRef<boolean>(false);

  const currentTake: FlowTake =
    project.takes[activeTakeIndex] || project.takes[0];
  const isVertical = project.proporcao === "9:16";

  // Automatically picks a distinct PT-BR voice for each character so the Mascot and Story Characters never share the same voice
  const resolveVoiceForTake = (take: FlowTake): string => {
    if (!autoMultiVoice) return selectedVoice;
    const lower = take.personagem_voz.toLowerCase();

    // 1. Official Mascot exclusively gets "Puck" (alegre e vibrante)
    if (lower.includes("mascote")) {
      return "Puck";
    }

    // 2. Child / Boy Biblical Characters get "Zephyr" (jovem/infantil expressivo, distinto do Mascote!)
    if (
      lower.includes("pedro") ||
      lower.includes("davi") ||
      lower.includes("menino") ||
      lower.includes("criança") ||
      lower.includes("pequeno") ||
      lower.includes("pastorzinho") ||
      lower.includes("samuel") ||
      lower.includes("josé") ||
      lower.includes("cesto")
    ) {
      return "Zephyr";
    }

    // 3. Jesus, God, Fathers & Prophets get "Charon" (serena e paterna)
    if (
      lower.includes("jesus") ||
      lower.includes("deus") ||
      lower.includes("noé") ||
      lower.includes("moisés") ||
      lower.includes("pai") ||
      lower.includes("abraão") ||
      lower.includes("profeta")
    ) {
      return "Charon";
    }

    // 4. Narrator, Mothers, Angels & Girls get "Kore" (doce e acolhedora)
    if (
      lower.includes("narrador") ||
      lower.includes("mãe") ||
      lower.includes("maria") ||
      lower.includes("anjo") ||
      lower.includes("menina") ||
      lower.includes("ester")
    ) {
      return "Kore";
    }

    // 5. Giants, Kings, Warriors & Heroes get "Fenrir" (forte de aventura)
    if (
      lower.includes("golias") ||
      lower.includes("gigante") ||
      lower.includes("rei") ||
      lower.includes("herói") ||
      lower.includes("daniel") ||
      lower.includes("sansão")
    ) {
      return "Fenrir";
    }

    // Never reuse Puck for non-Mascot characters in Multi-Voice mode
    return selectedVoice === "Puck" ? "Zephyr" : selectedVoice;
  };

  useEffect(() => {
    setShowRenderConfirm(false);
    setAssembledVideoBlob(null);
    if (project.postProduction) {
      setPostConfig(project.postProduction);
    }
  }, [project.id, project.postProduction]);

  const activeVisualSource = currentTake?.sceneImageUrl || null;

  useEffect(() => {
    if (isAssemblingWebmRef.current) return;
    if (!activeVisualSource) {
      imageRef.current = null;
      drawCanvasFrame(0);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = activeVisualSource;
    img.onload = () => {
      if (isAssemblingWebmRef.current) return;
      imageRef.current = img;
      drawCanvasFrame(0);
    };
  }, [activeVisualSource, activeTakeIndex, project.id, postConfig]);

  // Built-in Free 3D Pixar-Style Character Animator (Animates moving characters, blinking eyes, waving arms, and lip-sync mouth in 100% Free Mode!)
  const drawProceduralAnimated3DScene = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    progressRatio: number,
    take: FlowTake
  ) => {
    const t = progressRatio * Math.PI * 2;
    const promptLower = (
      take.prompt_veo_en +
      " " +
      take.personagem_voz +
      " " +
      project.tema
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
        ((width * (0.15 + c * 0.25) + progressRatio * 65 * (c % 2 === 0 ? 1 : -1)) %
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
          wLayer === 0
            ? "#0284C7"
            : wLayer === 1
            ? "#0369A1"
            : "#075985";
        ctx.fill();
      }
    } else {
      // Rolling Green Pixar Valley Hills with Swaying Motion
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 30) {
        const hy =
          height * 0.68 + Math.sin(x * 0.005 + take.numero_take) * 35;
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

    // 5. Animated 3D Character Rig (Breathing, Walking/Bobbing, Blinking Eyes, Waving Arm, and Real-Time Lip-Sync Mouth!)
    const isMascot =
      take.personagem_voz.toLowerCase().includes("mascote") ||
      take.numero_take === 1 ||
      take.numero_take === project.takes.length;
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
    // Hand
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
    ctx.fillStyle = isMascot
      ? "#FACC15"
      : isJesus
      ? "#F8FAFC"
      : "#D6D3D1";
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
      // Whites of eyes
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.ellipse(-27, -175, 16, 19, 0, 0, Math.PI * 2);
      ctx.ellipse(27, -175, 16, 19, 0, 0, Math.PI * 2);
      ctx.fill();

      // Expressive Iris & Pupil
      ctx.fillStyle = "#451A03";
      ctx.beginPath();
      ctx.arc(-27 + lookOffsetX, -175, 9.5, 0, Math.PI * 2);
      ctx.arc(27 + lookOffsetX, -175, 9.5, 0, Math.PI * 2);
      ctx.fill();

      // Pixar Eye Catchlight Sparkle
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

    // Real-Time Lip-Sync Animated Mouth (Opens and closes dynamically with the PT-BR speech rhythm!)
    const mouthOpen =
      take.tipo_audio === "lip_sync" && progressRatio < 0.92
        ? 4 + Math.abs(Math.sin(progressRatio * Math.PI * 28)) * 16
        : 4;
    ctx.fillStyle = "#7F1D1D";
    ctx.beginPath();
    ctx.ellipse(0, -134, 18, mouthOpen, 0, 0, Math.PI);
    ctx.fill();

    // Upper teeth & tongue inside mouth when open
    if (mouthOpen > 8) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(-11, -134, 22, 4);
      ctx.fillStyle = "#FB7185";
      ctx.beginPath();
      ctx.arc(0, -134 + mouthOpen * 0.65, 8, 0, Math.PI, false);
      ctx.fill();
    }

    ctx.restore();
  };

  // Draw 100% Clean 3D Pixar Movie Frame (Supports Veo MP4, 3D Scene Image with Dynamic Motion, OR Built-in Free 3D Character Puppet Animator!)
  const drawCanvasFrame = (
    progressRatio: number,
    overrideTake?: FlowTake,
    overrideImg?: HTMLImageElement | null,
    overrideVideoEl?: HTMLVideoElement | null,
    overridePostConfig?: PostProductionConfig
  ) => {
    // Prevent live preview listeners (like Take 1 onTimeUpdate) from overwriting the recording canvas
    if (isAssemblingWebmRef.current && !overrideTake) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const takeToDraw = overrideTake || currentTake;
    const imgToDraw =
      overrideImg !== undefined ? overrideImg : imageRef.current;
    const activeCfg = overridePostConfig || postConfig;

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    if (overrideVideoEl && overrideVideoEl.readyState >= 2) {
      ctx.save();
      ctx.drawImage(overrideVideoEl, 0, 0, width, height);
      ctx.restore();
    } else if (imgToDraw && imgToDraw.complete && imgToDraw.naturalWidth > 0) {
      const { offsetX, offsetY, scaledW, scaledH } =
        computeDynamicCameraTransform(
          width,
          height,
          progressRatio,
          takeToDraw,
          activeCfg.cameraMotion,
          activeCfg.variationSeed || 1
        );

      ctx.save();
      ctx.drawImage(imgToDraw, offsetX, offsetY, scaledW, scaledH);
      ctx.restore();
    } else {
      // Built-in Free 3D Character & Lip-Sync Animator (100% Free, Zero API Prepayment Required!)
      drawProceduralAnimated3DScene(ctx, width, height, progressRatio, takeToDraw);
    }

    // 2. Subtle Color Grading Overlay
    if (activeCfg.colorGrading === "pixar_warm") {
      ctx.fillStyle = "rgba(245, 158, 11, 0.05)";
      ctx.fillRect(0, 0, width, height);
    } else if (activeCfg.colorGrading === "vibrant_pop") {
      ctx.fillStyle = "rgba(56, 189, 248, 0.04)";
      ctx.fillRect(0, 0, width, height);
    } else if (activeCfg.colorGrading === "soft_dream") {
      ctx.fillStyle = "rgba(253, 230, 138, 0.06)";
      ctx.fillRect(0, 0, width, height);
    }

    // 3. Contextual & Varied Particles (4-Point Golden Stars, Celestial Orbs, Joyful Confetti)
    drawContextualParticles(
      ctx,
      width,
      height,
      progressRatio,
      takeToDraw,
      project.takes.length,
      activeCfg
    );

    // 4. High-Retention Subtitles (Pop/Bounce, Emotion Colors & Automatic Emojis when enabled)
    drawHighRetentionSubtitles(
      ctx,
      width,
      height,
      progressRatio,
      takeToDraw,
      activeCfg.subtitleStyle
    );

    // 5. Dynamic Take Transition Overlay (Magic Golden Flash, Circle Iris, or Smooth Fade)
    drawTakeTransitionOverlay(
      ctx,
      width,
      height,
      progressRatio,
      activeCfg.transitionStyle || "magic_flash"
    );
  };

  useEffect(() => {
    if (isAssemblingWebmRef.current || isAssemblingWebm) return;
    drawCanvasFrame(takeProgress);
  }, [takeProgress, activeTakeIndex, currentTake, postConfig, isAssemblingWebm]);

  useEffect(() => {
    if (!isPlaying) {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioRef.current) audioRef.current.pause();
      return;
    }

    const durationMs = 8000;
    startTimeRef.current = performance.now() - takeProgress * durationMs;

    if (currentTake?.audioUrl && audioRef.current) {
      audioRef.current.src = currentTake.audioUrl;
      audioRef.current.muted = isMuted;
      audioRef.current.play().catch(() => {});
    } else if ("speechSynthesis" in window && !isMuted) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(currentTake.fala_ptbr);
      utter.lang = "pt-BR";
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    }

    const step = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const ratio = Math.min(elapsed / durationMs, 1);
      setTakeProgress(ratio);

      if (ratio < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        if (activeTakeIndex < project.takes.length - 1) {
          setTakeProgress(0);
          onSelectTake(activeTakeIndex + 1);
        } else {
          setIsPlaying(false);
          setTakeProgress(1);
        }
      }
    };

    animFrameRef.current = requestAnimationFrame(step);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isPlaying, activeTakeIndex]);

  const handleGenerateTakeTTS = async (
    takeIdx: number,
    takeOverride?: FlowTake
  ): Promise<string | null> => {
    const targetTake = takeOverride || project.takes[takeIdx];
    if (!targetTake) return null;

    setSynthesizingTake(takeIdx);
    setStatusError(null);

    try {
      const charInfo = project.personagens.find(
        (c) =>
          c.nome.toLowerCase() === targetTake.personagem_voz.toLowerCase()
      );
      const voiceToUse = resolveVoiceForTake(targetTake);

      const response = await fetch("/api/youstory/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: targetTake.fala_ptbr,
          voiceName: voiceToUse,
          perfilVoz:
            charInfo?.perfil_voz_ptbr ||
            "Voz infantil brasileira alegre e expressiva (PT-BR)",
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.audioDataUrl) {
        throw new Error(result.error || "Erro ao sintetizar voz PT-BR.");
      }

      onUpdateTakeAudio(takeIdx, result.audioDataUrl);
      return result.audioDataUrl;
    } catch (err: any) {
      setStatusError(err.message || "Falha ao gerar áudio WAV.");
      return null;
    } finally {
      setSynthesizingTake(null);
    }
  };

  const handleGenerateTakeImage = async (
    takeIdx: number,
    takeOverride?: FlowTake
  ): Promise<string | null> => {
    const targetTake = takeOverride || project.takes[takeIdx];
    if (!targetTake) return null;

    setRenderingImageTake(takeIdx);
    setStatusError(null);

    try {
      const response = await fetch("/api/youstory/render-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptEn: targetTake.prompt_veo_en,
          aspectRatio: project.proporcao,
          isThumbnail: false,
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.imageUrl) {
        throw new Error(result.error || "Erro ao renderizar cena 3D.");
      }

      onUpdateTakeImage(takeIdx, result.imageUrl);
      return result.imageUrl;
    } catch (err: any) {
      setStatusError(err.message || "Falha ao renderizar cena 3D.");
      return null;
    } finally {
      setRenderingImageTake(null);
    }
  };

  const handleGenerateVeoClip = async (
    takeIdx: number,
    takeOverride?: FlowTake
  ): Promise<string | null> => {
    const targetTake = takeOverride || project.takes[takeIdx];
    if (!targetTake) return null;

    setRenderingVeoTake(takeIdx);
    setStatusError(null);

    try {
      const durationSeconds = resolveOptimalVeoDurationSeconds(
        targetTake.fala_ptbr,
        veoDurationMode
      );

      const response = await fetch("/api/youstory/render-veo-take", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptEn: targetTake.prompt_veo_en,
          aspectRatio: project.proporcao,
          durationSeconds,
          referenceImageDataUrl: targetTake.sceneImageUrl?.startsWith("data:")
            ? targetTake.sceneImageUrl
            : undefined,
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.videoDataUrl) {
        throw new Error(
          result.error ||
            "Não foi possível renderizar o clipe em movimento Veo neste momento."
        );
      }

      onUpdateTakeVeoVideo(takeIdx, result.videoDataUrl);
      return result.videoDataUrl;
    } catch (err: any) {
      setStatusError(err.message || "Falha ao gerar vídeo em movimento Veo.");
      return null;
    } finally {
      setRenderingVeoTake(null);
    }
  };

  // Master Builder: Renders 100% Clean 3D Pixar Scenes, Veo Moving Clips, and PT-BR Voiceovers for all takes
  const handleBuildCompleteVideoForReview = async (
    overrideMode?: CreditSmartMode
  ) => {
    if (buildingFullMedia) return;
    const activeMode = overrideMode || creditMode;
    setBuildingFullMedia(true);
    setStatusError(null);
    setIsPlaying(false);

    try {
      const localImages: (string | null)[] = [];
      const localAudios: (string | null)[] = [];
      const localVeoVideos: (string | null)[] = [];

      const total = project.takes.length;

      for (let i = 0; i < total; i++) {
        const tk = project.takes[i];

        const isKeyTake =
          i === 0 || i === total - 1 || i === Math.floor(total / 2);
        const shouldRenderVeoMp4 =
          activeMode === "veo_full" ||
          (activeMode === "smart_hybrid" && isKeyTake);

        let veoUrl: string | null = tk.veoVideoUrl || null;
        let imgUrl: string | null = tk.sceneImageUrl || null;

        if (shouldRenderVeoMp4 && !veoUrl) {
          const durSec = resolveOptimalVeoDurationSeconds(
            tk.fala_ptbr,
            veoDurationMode
          );
          setBuildStepText(
            `Gerando Vídeo 3D em Movimento (Veo ${durSec}s) — Take 0${
              i + 1
            }/${total}...`
          );
          veoUrl = await handleGenerateVeoClip(i, tk);
        }

        if (!veoUrl && !imgUrl) {
          setBuildStepText(
            `Renderizando Cena 3D Pixar Limpa do Take 0${i + 1}/${total}...`
          );
          imgUrl = await handleGenerateTakeImage(i, tk);
        }

        localVeoVideos.push(veoUrl);
        localImages.push(imgUrl);

        let audUrl: string | null = tk.audioUrl || null;
        // Only synthesize separate WAV TTS if this take does NOT already have a Veo MP4 clip with native lip-sync speech
        const needsSeparateWav =
          !veoUrl || tk.tipo_audio === "voice_over" || !preferVeoNativeAudio;
        if (!audUrl && needsSeparateWav) {
          setBuildStepText(
            `Sintetizando Locução PT-BR (${resolveVoiceForTake(tk)}) — Take 0${
              i + 1
            }/${total}...`
          );
          audUrl = await handleGenerateTakeTTS(i, tk);
        }
        localAudios.push(audUrl);
      }

      // Ensure the real 3D Pixar Thumbnail is generated BEFORE recording the WebM so the Mundo Encantado cover is baked into the intro frames for YouTube Shorts!
      let effectiveThumbUrl: string | null = project.thumbnailUrl || null;
      if (
        !isRealRenderedThumbnail(effectiveThumbUrl) &&
        project.thumbnail?.prompt_en
      ) {
        setBuildStepText(
          "Gerando Capa 3D Pixar Oficial ('Mundo Encantado') para o Vídeo..."
        );
        try {
          const thumbResp = await fetch("/api/youstory/render-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              promptEn: project.thumbnail.prompt_en,
              aspectRatio: project.thumbnail.aspect_ratio || project.proporcao,
              isThumbnail: true,
              coverTitlePtbr: project.thumbnail.titulo_capa_ptbr,
              tema: project.tema,
            }),
          });
          const thumbJson = await thumbResp.json();
          if (thumbResp.ok && thumbJson?.imageUrl) {
            effectiveThumbUrl = thumbJson.imageUrl;
            onUpdateThumbnailUrl?.(thumbJson.imageUrl);
          }
        } catch {}
      }

      setBuildStepText(
        "Unindo Capa 3D + Takes em Movimento + Vozes PT-BR no Vídeo Final Limpo..."
      );
      const blob = await recordFullProjectWebmWithAudio(
        localImages,
        localAudios,
        localVeoVideos,
        effectiveThumbUrl
      );
      if (blob) {
        setAssembledVideoBlob(blob);
        const persistentVideoUrl = await blobToDataUrl(blob).catch(() =>
          URL.createObjectURL(blob)
        );
        onUpdateCompiledVideo(persistentVideoUrl, postConfig);
        if (autoSendDiscord && isValidDiscordWebhookUrl(discordWebhookUrl)) {
          sendProjectVideoToDiscordWebhook({
            webhookUrl: discordWebhookUrl,
            project,
            videoBlob: blob,
            thumbnailDataUrl: effectiveThumbUrl,
          })
            .then((res) => {
              setDiscordNotice(
                res.sentVideoFile
                  ? "Vídeo .WebM + Capa 3D + SEO enviados automaticamente para o seu Discord!"
                  : "Capa 3D + Pacote Completo de SEO enviados automaticamente para o seu Discord!"
              );
            })
            .catch(() => {});
        }
      }
    } catch (err: any) {
      setStatusError(
        err.message || "Erro durante a montagem completa do vídeo."
      );
    } finally {
      setBuildingFullMedia(false);
      setBuildStepText("");
    }
  };

  // Record 100% Clean Canvas (Live Moving Veo MP4 OR 3D Scene + WAV Voiceovers + Free Magical SFX) into a Single WebM Movie
  const recordFullProjectWebmWithAudio = async (
    takeImageUrls?: (string | null)[],
    takeAudioUrls?: (string | null)[],
    takeVeoUrls?: (string | null)[],
    overrideThumbUrl?: string | null,
    overridePostConfig?: PostProductionConfig
  ): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return null;

    const activeCfg = overridePostConfig || postConfig;

    isAssemblingWebmRef.current = true;
    setIsAssemblingWebm(true);
    setIsPlaying(false);
    setAssemblyProgressPct(0);
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (audioRef.current) audioRef.current.pause();

    // Flush React render so the Monitor <video> unmounts and <canvas> is 100% foreground before captureStream starts
    await new Promise((r) => setTimeout(r, 90));

    let audioCtx: AudioContext | null = null;

    try {
      // Guarantee real 3D Pixar Thumbnail before starting MediaRecorder so Shorts always get the Mundo Encantado cover frame
      let activeThumbUrl = overrideThumbUrl || project.thumbnailUrl;
      if (
        includeThumbIntroFrame &&
        !isRealRenderedThumbnail(activeThumbUrl) &&
        project.thumbnail?.prompt_en
      ) {
        setBuildStepText(
          "Gerando Capa 3D Pixar Oficial ('Mundo Encantado') antes de gravar..."
        );
        try {
          const thumbResp = await fetch("/api/youstory/render-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              promptEn: project.thumbnail.prompt_en,
              aspectRatio: project.thumbnail.aspect_ratio || project.proporcao,
              isThumbnail: true,
              coverTitlePtbr: project.thumbnail.titulo_capa_ptbr,
              tema: project.tema,
            }),
          });
          const thumbJson = await thumbResp.json();
          if (thumbResp.ok && thumbJson?.imageUrl) {
            activeThumbUrl = thumbJson.imageUrl;
            onUpdateThumbnailUrl?.(thumbJson.imageUrl);
          }
        } catch {}
      }

      // Auto-heal any unrendered takes (e.g. if user only rendered Take 1 in Monitor before clicking Publish/Finish)
      const resolvedTakeImages: (string | null)[] = [];
      const resolvedTakeAudios: (string | null)[] = [];
      const resolvedTakeVeos: (string | null)[] = [];

      for (let tIdx = 0; tIdx < project.takes.length; tIdx++) {
        const take = project.takes[tIdx];
        let vUrl = takeVeoUrls?.[tIdx] ?? take.veoVideoUrl ?? null;
        let iUrl = takeImageUrls?.[tIdx] ?? take.sceneImageUrl ?? null;
        let aUrl = takeAudioUrls?.[tIdx] ?? take.audioUrl ?? null;

        if (!vUrl && !iUrl) {
          setBuildStepText(
            `Gerando Cena 3D Pixar do Take 0${tIdx + 1}/${project.takes.length} para não faltar imagem...`
          );
          try {
            iUrl = await handleGenerateTakeImage(tIdx, take);
          } catch {}
        }

        const needsTtsVoice =
          !aUrl &&
          (!vUrl || take.tipo_audio === "voice_over" || !preferVeoNativeAudio);
        if (needsTtsVoice) {
          setBuildStepText(
            `Gerando Narração PT-BR do Take 0${tIdx + 1}/${project.takes.length}...`
          );
          try {
            aUrl = await handleGenerateTakeTTS(tIdx, take);
          } catch {}
        }

        resolvedTakeVeos.push(vUrl);
        resolvedTakeImages.push(iUrl);
        resolvedTakeAudios.push(aUrl);
      }

      const canvasStream = canvas.captureStream(30);
      const videoTrack = canvasStream.getVideoTracks()[0] as any;
      audioCtx = new (window.AudioContext ||
        (window as any).webkitAudioContext)();
      const destNode = audioCtx.createMediaStreamDestination();

      const activeMusicTheme = resolveMusicThemeForProject(
        project.id,
        project.tema,
        activeCfg.bgMusicMood,
        activeCfg.variationSeed || 1
      );
      let musicStepCount = 0;

      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...destNode.stream.getAudioTracks(),
      ]);

      const mimeType = MediaRecorder.isTypeSupported(
        "video/webm;codecs=vp9,opus"
      )
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : "video/webm";

      const recorder = new MediaRecorder(combinedStream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: "video/webm" }));
        };
      });

      recorder.start();

      // Optional 0.5s 3D Thumbnail Intro Frame (Forces YouTube Shorts & YouTube Studio to display the 3D Thumbnail with "MUNDO ENCANTADO" logo)
      if (includeThumbIntroFrame && activeThumbUrl) {
        const thumbImg = await loadImageElementSafe(activeThumbUrl);
        if (thumbImg) {
          const ctx = canvas.getContext("2d");
          if (ctx) {
            for (let tf = 0; tf < 14; tf++) {
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(thumbImg, 0, 0, canvas.width, canvas.height);
              if (typeof videoTrack?.requestFrame === "function") {
                try {
                  videoTrack.requestFrame();
                } catch {}
              }
              await new Promise((r) => setTimeout(r, 33));
            }
          }
        }
      }

      for (let tIdx = 0; tIdx < project.takes.length; tIdx++) {
        const take = project.takes[tIdx];
        const veoUrl = resolvedTakeVeos[tIdx];
        const imgUrl = resolvedTakeImages[tIdx];
        const audUrl = resolvedTakeAudios[tIdx] ?? undefined;

        const useNativeVeoAudio = shouldUseNativeVeoAudio(
          take,
          veoUrl,
          audUrl,
          preferVeoNativeAudio
        );

        setBuildStepText(
          `Montando Take 0${tIdx + 1}/${project.takes.length} no Vídeo Final...`
        );

        // Play Context-Aware Magical Sound Effects across ALL takes (Opening Hook, Water/Miracle/Heroic middle takes, Closing CTA Bell)!
        if (audioCtx && soundEffectsEnabled) {
          triggerContextualTakeSFX(
            audioCtx,
            destNode,
            take,
            tIdx,
            project.takes.length,
            activeCfg.variationSeed || 1
          );
        }

        let movingVideoEl: HTMLVideoElement | null = null;
        if (veoUrl) {
          movingVideoEl = await new Promise<HTMLVideoElement | null>((res) => {
            const vid = document.createElement("video");
            vid.crossOrigin = "anonymous";
            vid.muted = !useNativeVeoAudio;
            vid.volume = useNativeVeoAudio ? 1 : 0;
            vid.loop = true;
            vid.playsInline = true;
            vid.preload = "auto";
            // Attach off-screen to DOM so Chromium hardware decoder never stalls on frame 1
            vid.style.cssText =
              "position:fixed;left:-9999px;top:0;width:160px;height:90px;opacity:0.01;pointer-events:none;z-index:-1;";
            document.body.appendChild(vid);
            vid.src = veoUrl;
            const timeout = setTimeout(() => {
              try {
                vid.remove();
              } catch {}
              res(null);
            }, 6000);
            vid.onloadeddata = () => {
              clearTimeout(timeout);
              res(vid);
            };
            vid.onerror = () => {
              clearTimeout(timeout);
              try {
                vid.remove();
              } catch {}
              res(null);
            };
          });
        }

        // Route native Veo MP4 audio into the WebM recorder when using Veo's lip-sync voice
        if (movingVideoEl && useNativeVeoAudio && audioCtx) {
          try {
            movingVideoEl.muted = false;
            movingVideoEl.volume = 1;
            const mediaSource =
              audioCtx.createMediaElementSource(movingVideoEl);
            mediaSource.connect(destNode);
          } catch {}
        }

        const loadedImg = await loadImageElementSafe(imgUrl);

        let takeDurationMs =
          movingVideoEl &&
          Number.isFinite(movingVideoEl.duration) &&
          movingVideoEl.duration > 1
            ? Math.min(movingVideoEl.duration * 1000, 8000)
            : 6500;

        if (audUrl && !useNativeVeoAudio && audioCtx) {
          try {
            const resp = await fetch(audUrl);
            const arrBuf = await resp.arrayBuffer();
            const audioBuffer = await audioCtx.decodeAudioData(arrBuf);
            const source = audioCtx.createBufferSource();
            const voiceGain = audioCtx.createGain();
            source.buffer = audioBuffer;
            // Smooth micro fade-in/out to prevent clicks between takes
            voiceGain.gain.setValueAtTime(0.01, audioCtx.currentTime);
            voiceGain.gain.linearRampToValueAtTime(
              1.0,
              audioCtx.currentTime + 0.08
            );
            source.connect(voiceGain);
            voiceGain.connect(destNode);
            source.start();
            takeDurationMs = Math.max(
              Math.min(audioBuffer.duration * 1000 + 400, 8000),
              takeDurationMs
            );
          } catch {}
        }

        if (movingVideoEl) {
          try {
            movingVideoEl.currentTime = 0;
            await movingVideoEl.play();
          } catch {}
        }

        const totalFrames = Math.max(Math.floor(takeDurationMs / 33), 90);
        const stepFrames = activeMusicTheme?.frameStep || 12;
        for (let f = 0; f <= totalFrames; f++) {
          if (audioCtx && activeMusicTheme && f % stepFrames === 0) {
            triggerPolyphonicMusicStep(
              audioCtx,
              destNode,
              activeMusicTheme,
              musicStepCount++
            );
          }
          if (movingVideoEl && movingVideoEl.paused && !movingVideoEl.ended) {
            movingVideoEl.play().catch(() => {});
          }
          const overallRatio =
            (tIdx + f / totalFrames) / Math.max(project.takes.length, 1);
          setAssemblyProgressPct(
            Math.min(99, Math.round(overallRatio * 100))
          );
          drawCanvasFrame(
            f / totalFrames,
            take,
            loadedImg,
            movingVideoEl,
            activeCfg
          );
          if (typeof videoTrack?.requestFrame === "function") {
            try {
              videoTrack.requestFrame();
            } catch {}
          }
          await new Promise((r) => setTimeout(r, 33));
        }

        if (movingVideoEl) {
          try {
            movingVideoEl.pause();
            movingVideoEl.removeAttribute("src");
            movingVideoEl.load();
            movingVideoEl.remove();
          } catch {}
        }
      }

      recorder.stop();
      const finalBlob = await donePromise;
      setAssemblyProgressPct(100);
      setAssembledVideoBlob(finalBlob);
      return finalBlob;
    } finally {
      if (audioCtx) {
        try {
          await audioCtx.close();
        } catch {}
      }
      isAssemblingWebmRef.current = false;
      setIsAssemblingWebm(false);
      setBuildStepText("");
      setTimeout(() => drawCanvasFrame(0), 60);
    }
  };

  // Dedicated Handler for Agent 7 "Aplicar Acabamento": Assembles all takes + finishing into a permanent base64 WebM video and scrolls to Review Player
  const handleApplyAgent7Finishing = async () => {
    if (isAssemblingWebm || buildingFullMedia) return;
    setStatusError(null);
    setAiEditSummary(null);
    setIsPlaying(false);

    try {
      const blob = await recordFullProjectWebmWithAudio(
        undefined,
        undefined,
        undefined,
        undefined,
        postConfig
      );
      if (!blob) {
        throw new Error(
          "Não foi possível acessar o quadro de montagem do vídeo."
        );
      }
      const persistentVideoUrl = await blobToDataUrl(blob).catch(() =>
        URL.createObjectURL(blob)
      );
      onUpdateCompiledVideo(persistentVideoUrl, postConfig);
      if (autoSendDiscord && isValidDiscordWebhookUrl(discordWebhookUrl)) {
        sendProjectVideoToDiscordWebhook({
          webhookUrl: discordWebhookUrl,
          project,
          videoBlob: blob,
          thumbnailDataUrl: project.thumbnailUrl,
        })
          .then((res) => {
            setDiscordNotice(
              res.sentVideoFile
                ? "Vídeo Final (.WebM) + Capa 3D + SEO enviados automaticamente para o seu Discord!"
                : "Capa 3D + Pacote de SEO enviados automaticamente para o seu Discord!"
            );
          })
          .catch(() => {});
      }
      setAiEditSummary(
        "Acabamento aplicado e salvo permanentemente! O Vídeo Final unificado já está disponível no topo da tela pronto para assistir, baixar, enviar ao Discord ou publicar no YouTube."
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setStatusError(
        err.message || "Erro ao aplicar o acabamento no vídeo final."
      );
    }
  };

  const handleRunAiVideoEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiEditPrompt.trim() || isAiEditing) return;

    setIsAiEditing(true);
    setStatusError(null);
    setAiEditSummary(null);

    try {
      const response = await fetch("/api/youstory/ai-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction: aiEditPrompt,
          currentProject: project,
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Não foi possível aplicar a edição de IA."
        );
      }

      const { resumo_edicao_ptbr, post_production_config, updated_takes } =
        result.data;

      const mergedConfig: PostProductionConfig = {
        ...postConfig,
        subtitleStyle:
          (post_production_config?.subtitleStyle as any) ||
          postConfig.subtitleStyle,
        magicParticles:
          post_production_config?.magicParticles ?? postConfig.magicParticles,
        particleStyle:
          (post_production_config?.particleStyle as any) ||
          postConfig.particleStyle ||
          "auto_context",
        transitionStyle:
          (post_production_config?.transitionStyle as any) ||
          postConfig.transitionStyle ||
          "magic_flash",
        colorGrading:
          (post_production_config?.colorGrading as any) ||
          postConfig.colorGrading ||
          "pixar_warm",
        bgMusicMood:
          (post_production_config?.bgMusicMood as any) ||
          postConfig.bgMusicMood ||
          "auto_smart",
        cameraMotion:
          (post_production_config?.cameraMotion as any) ||
          postConfig.cameraMotion ||
          "dynamic_3d",
      };

      setPostConfig(mergedConfig);
      setAiEditSummary(resumo_edicao_ptbr);
      onApplyAiEditedProject(updated_takes, mergedConfig);
      setAiEditPrompt("");

      const blob = await recordFullProjectWebmWithAudio(
        undefined,
        undefined,
        undefined,
        undefined,
        mergedConfig
      );
      if (blob) {
        const persistentVideoUrl = await blobToDataUrl(blob).catch(() =>
          URL.createObjectURL(blob)
        );
        onUpdateCompiledVideo(persistentVideoUrl, mergedConfig);
      }
    } catch (err: any) {
      setStatusError(err.message || "Falha ao editar vídeo com IA.");
    } finally {
      setIsAiEditing(false);
    }
  };

  const handleDownloadCompleteVideo = async () => {
    let blob = assembledVideoBlob;
    if (!blob && project.compiledVideoUrl) {
      try {
        const resp = await fetch(project.compiledVideoUrl);
        if (resp.ok) {
          blob = await resp.blob();
        }
      } catch {}
    }
    if (!blob) {
      blob = await recordFullProjectWebmWithAudio();
    }
    if (!blob) return;

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mundo-encantado-${project.id}-limpo.webm`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmPublishToYouTube = async () => {
    let activeToken = youtubeAccessToken;
    if (!activeToken && onRegenerateToken) {
      activeToken = await onRegenerateToken();
    }
    if (!activeToken) {
      onRequestYouTubeLogin();
      return;
    }

    if (privacyStatus === "scheduled" && !scheduledDateTime.trim()) {
      setStatusError(
        "Por favor, escolha a Data e a Hora para agendar a postagem no YouTube."
      );
      return;
    }

    setIsUploadingYouTube(true);
    setStatusError(null);
    setActivationLink(null);

    try {
      // 1. Ensure the video has its own custom 3D Pixar Thumbnail (auto-generate if still using an SVG placeholder)
      let effectiveThumbUrl = project.thumbnailUrl;
      let thumbWasJustGenerated = false;
      if (
        !isRealRenderedThumbnail(effectiveThumbUrl) &&
        project.thumbnail?.prompt_en
      ) {
        try {
          const thumbResp = await fetch("/api/youstory/render-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              promptEn: project.thumbnail.prompt_en,
              aspectRatio: project.thumbnail.aspect_ratio || project.proporcao,
              isThumbnail: true,
            }),
          });
          const thumbJson = await thumbResp.json();
          if (thumbResp.ok && thumbJson.imageUrl) {
            effectiveThumbUrl = thumbJson.imageUrl;
            thumbWasJustGenerated = true;
            onUpdateThumbnailUrl?.(thumbJson.imageUrl);
          }
        } catch {}
      }

      // 2. Obtain the final video Blob (if the 3D thumbnail was just generated now and wasn't in the recorded video yet, re-record with the new cover!)
      let blob = thumbWasJustGenerated ? null : assembledVideoBlob;
      if (!blob && !thumbWasJustGenerated && project.compiledVideoUrl) {
        try {
          const resp = await fetch(project.compiledVideoUrl);
          if (resp.ok) {
            blob = await resp.blob();
          }
        } catch {}
      }
      if (!blob) {
        blob = await recordFullProjectWebmWithAudio(
          undefined,
          undefined,
          undefined,
          effectiveThumbUrl
        );
      }
      if (!blob) {
        throw new Error("Não foi possível montar o arquivo de vídeo.");
      }

      const effectivePrivacy =
        privacyStatus === "scheduled" ? "private" : privacyStatus;

      const result = await uploadApprovedVideoToYouTube({
        accessToken: activeToken,
        videoBlob: blob,
        title: project.seo.titulos[0] || project.tema,
        description: project.seo.descricao,
        tags: project.seo.tags,
        hashtags: project.seo.hashtags,
        privacyStatus: effectivePrivacy,
        madeForKids,
        thumbnailDataUrl: effectiveThumbUrl || undefined,
        publishAt:
          privacyStatus === "scheduled" ? scheduledDateTime : undefined,
      });

      onMarkPublished(result.videoUrl);
      if (autoSendDiscord && isValidDiscordWebhookUrl(discordWebhookUrl)) {
        sendProjectVideoToDiscordWebhook({
          webhookUrl: discordWebhookUrl,
          project,
          videoBlob: blob,
          thumbnailDataUrl: effectiveThumbUrl,
          youtubeUrl: result.videoUrl,
        }).catch(() => {});
      }
      setShowPublishModal(false);
    } catch (err: any) {
      if (err instanceof YouTubeUploadError && err.activationUrl) {
        setActivationLink(err.activationUrl);
      }
      setStatusError(
        err.message || "Falha ao enviar o vídeo para o seu canal do YouTube."
      );
    } finally {
      setIsUploadingYouTube(false);
    }
  };

  const handleSendManualToDiscord = async () => {
    setDiscordNotice(null);
    setStatusError(null);
    if (!isValidDiscordWebhookUrl(discordWebhookUrl)) {
      setShowInlineDiscordConfig(true);
      return;
    }

    setIsSendingDiscord(true);
    try {
      let blob = assembledVideoBlob;
      if (!blob && project.compiledVideoUrl) {
        try {
          const resp = await fetch(project.compiledVideoUrl);
          if (resp.ok) {
            blob = await resp.blob();
          }
        } catch {}
      }
      if (!blob) {
        blob = await recordFullProjectWebmWithAudio();
      }
      const res = await sendProjectVideoToDiscordWebhook({
        webhookUrl: discordWebhookUrl,
        project,
        videoBlob: blob,
        thumbnailDataUrl: project.thumbnailUrl,
        youtubeUrl: project.youtubeUrl,
      });
      setShowInlineDiscordConfig(false);
      setDiscordNotice(
        res.sentVideoFile
          ? "Vídeo Final (.WebM) + Capa 3D Pixar + SEO enviados com sucesso para o seu Discord!"
          : "Pacote Completo de SEO + Capa 3D Pixar enviados para o seu Discord!"
      );
    } catch (err: any) {
      setStatusError(
        err?.message || "Não foi possível enviar para o Webhook do Discord."
      );
    } finally {
      setIsSendingDiscord(false);
    }
  };

  const handleCopyPromptVeo = () => {
    navigator.clipboard.writeText(currentTake.prompt_veo_en);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* PASSO 3: PLAYER DO VÍDEO FINALIZADO PRONTO PARA REVISAR E POSTAR NO YOUTUBE */}
      {project.compiledVideoUrl && (
        <div className="bg-slate-900/90 backdrop-blur-md border border-amber-400/70 rounded-2xl p-5 lg:p-6 space-y-4 shadow-[0_12px_40px_-8px_rgba(251,191,36,0.2)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-mono font-bold tracking-wider text-emerald-400 uppercase">
                Vídeo 100% Limpo e Animado Pronto para Revisão
              </span>
              <h3 className="text-base font-bold text-white mt-0.5 font-display">
                Assista ao Vídeo Final com Personagens em Movimento e Clique em Publicar ou Eliminar
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {onDeleteProject && (
                <>
                  {!confirmRejectVideo ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRejectVideo(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-300 bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/40 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Rejeitar / Eliminar Vídeo</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 bg-rose-950/90 border border-rose-500/60 px-2.5 py-1.5 rounded-xl text-xs">
                      <span className="text-rose-200 font-medium">
                        Confirmar exclusão?
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmRejectVideo(false)}
                        className="px-2 py-0.5 bg-slate-800 text-slate-200 rounded-md cursor-pointer"
                      >
                        Não
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmRejectVideo(false);
                          onDeleteProject();
                        }}
                        className="px-2 py-0.5 bg-rose-600 text-white font-bold rounded-md cursor-pointer"
                      >
                        Sim, Eliminar
                      </button>
                    </div>
                  )}
                </>
              )}

              <a
                href={project.compiledVideoUrl}
                download={`mundo-encantado-${project.id}-limpo.webm`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-100 bg-slate-800/90 hover:bg-slate-700 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98]"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>Baixar Vídeo (.WebM)</span>
              </a>

              <button
                type="button"
                onClick={handleSendManualToDiscord}
                disabled={isSendingDiscord || isAssemblingWebm}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-200 bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-400/45 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                {isSendingDiscord ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-300" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-indigo-300" />
                )}
                <span>
                  {isSendingDiscord
                    ? "Enviando ao Discord..."
                    : "Enviar p/ Discord"}
                </span>
              </button>

              <button
                onClick={() => setShowPublishModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl shadow-[0_4px_16px_rgba(251,191,36,0.25)] transition-all duration-150 active:scale-[0.98] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Aprovar e Publicar no YouTube</span>
              </button>
            </div>
          </div>

          {showInlineDiscordConfig && (
            <div className="p-3.5 bg-slate-950/95 border border-indigo-400/40 rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 text-xs">
              <span className="font-semibold text-indigo-300 shrink-0">
                Webhook do Discord:
              </span>
              <input
                type="url"
                value={discordWebhookUrl}
                onChange={(e) => onChangeDiscordWebhookUrl?.(e.target.value)}
                placeholder="Cole aqui https://discord.com/api/webhooks/..."
                className="flex-1 px-3 py-2 bg-slate-900 border border-white/[0.1] rounded-lg text-slate-100 font-mono text-[11px] focus:outline-none focus:border-indigo-400"
              />
              <button
                type="button"
                onClick={handleSendManualToDiscord}
                disabled={
                  !isValidDiscordWebhookUrl(discordWebhookUrl) ||
                  isSendingDiscord
                }
                className="px-3.5 py-2 font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
              >
                Salvar & Enviar Agora
              </button>
            </div>
          )}

          {discordNotice && (
            <div className="p-3 bg-indigo-950/80 border border-indigo-400/45 rounded-xl text-xs text-indigo-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{discordNotice}</span>
            </div>
          )}

          <div className="bg-black/95 rounded-xl p-3 border border-white/[0.08] flex justify-center shadow-2xl">
            <video
              key={project.compiledVideoUrl}
              src={project.compiledVideoUrl}
              controls
              className={
                isVertical
                  ? "max-h-[460px] w-auto rounded-lg ring-1 ring-white/10"
                  : "w-full max-h-[460px] rounded-lg ring-1 ring-white/10"
              }
            />
          </div>
        </div>
      )}

      {/* BARRA SIMPLES DE RENDERIZAÇÃO INTELIGENTE (CENA 3D PIXAR + VEO 8S + VOZ PT-BR + PROTETOR DE CRÉDITOS) */}
      <div className="bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl p-5 lg:p-6 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-white font-display">
                Passo 2 · Modo de Renderização 3D Limpa & Economia de Créditos
              </h3>
              <p className="text-xs text-slate-400">
                Escolha como deseja animar os takes (100% limpo, com Multi-Voz PT-BR e estimativa de uso do seu saldo):
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-950/90 border border-white/[0.08] rounded-xl">
            <button
              type="button"
              onClick={() => {
                onChangeCreditMode("storyboard_3d");
                try {
                  localStorage.setItem("youstory_credit_mode", "storyboard_3d");
                } catch {}
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all duration-150 cursor-pointer ${
                creditMode === "storyboard_3d"
                  ? "bg-emerald-500/20 border-emerald-400/80 text-emerald-300 shadow-sm"
                  : "bg-transparent border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              1. Storyboard 3D Animado (~€ 0,02/vídeo)
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeCreditMode("smart_hybrid");
                try {
                  localStorage.setItem("youstory_credit_mode", "smart_hybrid");
                } catch {}
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all duration-150 cursor-pointer ${
                creditMode === "smart_hybrid"
                  ? "bg-amber-400/20 border-amber-400/80 text-amber-300 shadow-sm"
                  : "bg-transparent border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              2. Híbrido Inteligente (Veo + 3D)
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeCreditMode("veo_full");
                try {
                  localStorage.setItem("youstory_credit_mode", "veo_full");
                } catch {}
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all duration-150 cursor-pointer ${
                creditMode === "veo_full"
                  ? "bg-amber-400 text-slate-950 border-amber-400 font-bold shadow-sm"
                  : "bg-transparent border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              3. 100% Vídeo Veo MP4
            </button>
          </div>
        </div>

        {/* FinOps Controls: Smart Veo Duration (5s/6s/8s) */}
        <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400 font-medium">
              Duração FinOps dos Clipes Veo:
            </span>
            {(
              [
                {
                  id: "auto",
                  label: "Auto pela Fala (5s–8s · Poupa até 37%)",
                },
                { id: "5", label: "5s (-37% Custo)" },
                { id: "6", label: "6s (-25% Custo)" },
                { id: "8", label: "8s (Máximo)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setVeoDurationMode(opt.id)}
                className={`px-2.5 py-1 rounded-lg font-mono tabular-nums text-[11px] border transition-all duration-150 cursor-pointer ${
                  veoDurationMode === opt.id
                    ? "bg-emerald-500/20 border-emerald-400/80 text-emerald-300 font-bold"
                    : "bg-slate-950/90 border-white/[0.07] text-slate-400 hover:border-white/[0.15] hover:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* STUDIO MONITOR & TAKE-BY-TAKE INSPECTOR */}
      <div className="bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.5)]">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-white/[0.08] bg-slate-900/90">
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <Film className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-semibold text-slate-100 font-display">
              Monitor de Vídeo Limpo ({project.proporcao}) · Sem Textos na Imagem
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setShowRenderConfirm(true)}
              disabled={buildingFullMedia || isAssemblingWebm}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl shadow-[0_4px_14px_rgba(52,211,153,0.2)] transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {buildingFullMedia || isAssemblingWebm ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{buildStepText || "Renderizando Vídeo Limpo..."}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Renderizar Todos os Takes (Cenas 3D + Vozes PT-BR)</span>
                </>
              )}
            </button>

            <button
              onClick={handleDownloadCompleteVideo}
              disabled={isAssemblingWebm || buildingFullMedia}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/90 hover:bg-slate-700 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>Baixar Vídeo (.WebM)</span>
            </button>

            {project.youtubeUrl ? (
              <a
                href={project.youtubeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Ver no YouTube</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <button
                onClick={() => setShowPublishModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl shadow-[0_4px_14px_rgba(251,191,36,0.2)] transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Publicar no YouTube</span>
              </button>
            )}
          </div>
        </div>

        {showRenderConfirm && !buildingFullMedia && !isAssemblingWebm && (
          <div className="px-5 py-4 bg-amber-500/10 border-b border-amber-400/50 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold text-amber-300 uppercase font-mono">
                Confirmação de Controlo Total Antes de Gastar Créditos
              </p>
              <p className="text-xs text-slate-200">
                Deseja iniciar agora a renderização dos{" "}
                <strong>{project.takes.length} takes</strong> no modo{" "}
                <strong className="text-emerald-300">
                  {creditMode === "storyboard_3d"
                    ? "1. Storyboard 3D Animado (~€ 0,02 total · Sem gastar Veo)"
                    : creditMode === "smart_hybrid"
                    ? `2. Híbrido Inteligente (Veo ${
                        veoDurationMode === "auto"
                          ? "Auto 5s-8s"
                          : `${veoDurationMode}s`
                      } nos 3 takes-chave + Cenas 3D)`
                    : `3. 100% Vídeo Veo MP4 (${
                        project.takes.length
                      } clipes Veo ${
                        veoDurationMode === "auto"
                          ? "Auto 5s-8s"
                          : `${veoDurationMode}s`
                      })`}
                </strong>
                ?
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowRenderConfirm(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-white/[0.08] rounded-xl cursor-pointer"
              >
                Cancelar (Apenas Rever Roteiro)
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRenderConfirm(false);
                  handleBuildCompleteVideoForReview();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sim, Confirmar e Renderizar Agora</span>
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 bg-slate-950/90">
          <div
            className={`lg:col-span-7 flex flex-col items-center justify-center p-5 bg-black/95 border-b lg:border-b-0 lg:border-r border-white/[0.08] relative ${
              isVertical ? "max-h-[480px]" : ""
            }`}
          >
            <div className="relative flex items-center justify-center w-full">
              {currentTake.veoVideoUrl && !isAssemblingWebm && (
                <div className="relative flex items-center justify-center">
                  <video
                    src={currentTake.veoVideoUrl}
                    controls
                    autoPlay
                    loop
                    onTimeUpdate={(e) => {
                      const vid = e.currentTarget;
                      if (vid.duration && Number.isFinite(vid.duration) && vid.duration > 0) {
                        setTakeProgress(Math.min(vid.currentTime / vid.duration, 0.999));
                      }
                    }}
                    className={`${
                      isVertical
                        ? "h-[420px] w-auto aspect-[9/16]"
                        : "w-full aspect-video"
                    } rounded-xl border-2 border-emerald-400/80 shadow-[0_16px_40px_rgba(0,0,0,0.85)] object-contain block`}
                  />

                  {/* Live Agent 7 Particles Preview Over Veo MP4 */}
                  {postConfig.magicParticles &&
                    postConfig.particleStyle !== "off" && (
                      <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-xl">
                        <span className="absolute top-4 left-4 text-sm animate-pulse opacity-85">
                          ✨
                        </span>
                        <span className="absolute top-8 right-5 text-xs animate-bounce opacity-80">
                          ⭐
                        </span>
                        <span className="absolute bottom-24 left-5 text-xs animate-pulse opacity-75">
                          🌟
                        </span>
                        <span className="absolute bottom-28 right-4 text-sm animate-bounce opacity-80">
                          ✨
                        </span>
                      </div>
                    )}

                  {/* Live Agent 7 Subtitles Preview Over Veo MP4 (1:1 com Canvas) */}
                  {postConfig.subtitleStyle !== "none" &&
                    (() => {
                      const words = currentTake.fala_ptbr
                        .split(" ")
                        .filter(Boolean);
                      if (!words.length) return null;
                      const activeWordIdx = Math.min(
                        Math.floor(takeProgress * words.length),
                        words.length - 1
                      );
                      const palette = getSubtitleBadgePalette(
                        postConfig.subtitleStyle
                      );
                      const chunkSize =
                        postConfig.subtitleStyle === "karaoke_gold"
                          ? 5
                          : postConfig.subtitleStyle === "cinema_clean"
                          ? 7
                          : palette.chunkSize;
                      const chunkIndex = Math.floor(activeWordIdx / chunkSize);
                      const chunkWords = words.slice(
                        chunkIndex * chunkSize,
                        chunkIndex * chunkSize + chunkSize
                      );
                      const activeInChunk = activeWordIdx % chunkSize;

                      return (
                        <div className="absolute bottom-11 left-2 right-2 pointer-events-none flex flex-col items-center justify-center text-center px-2">
                          <div
                            style={{
                              backgroundColor: palette.hasBox
                                ? palette.boxBg
                                : "rgba(15,23,42,0.75)",
                              borderColor: palette.hasBox
                                ? palette.boxBorder
                                : "rgba(255,255,255,0.18)",
                            }}
                            className="border-2 rounded-2xl px-3.5 py-2 shadow-2xl backdrop-blur-xs max-w-[95%]"
                          >
                            <div
                              className={`flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 font-extrabold tracking-tight ${
                                postConfig.subtitleStyle === "big_kids" ||
                                postConfig.subtitleStyle === "shorts_impact_3d"
                                  ? "text-base sm:text-lg uppercase"
                                  : palette.uppercase
                                  ? "text-sm sm:text-base uppercase"
                                  : "text-xs sm:text-sm"
                              }`}
                            >
                              {chunkWords.map((w, i) => {
                                const clean = w
                                  .toLowerCase()
                                  .replace(/[.,!?;:"'”’()-]/g, "");
                                const emo = EMOTION_KEYWORDS[clean];
                                const isCurrent = i === activeInChunk;
                                const displayWord = palette.uppercase
                                  ? w.toUpperCase()
                                  : w;
                                return (
                                  <span
                                    key={i}
                                    style={{
                                      color: isCurrent
                                        ? emo?.color || palette.activeColor
                                        : palette.inactiveColor,
                                    }}
                                    className={`transition-transform duration-100 drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)] ${
                                      isCurrent ? "scale-105" : "opacity-95"
                                    }`}
                                  >
                                    {displayWord}
                                    {isCurrent && emo?.emoji
                                      ? ` ${emo.emoji}`
                                      : ""}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                </div>
              )}

              <canvas
                ref={canvasRef}
                width={isVertical ? 720 : 1280}
                height={isVertical ? 1280 : 720}
                className={
                  currentTake.veoVideoUrl && !isAssemblingWebm
                    ? "absolute inset-0 opacity-0 pointer-events-none w-full h-full"
                    : `${
                        isVertical
                          ? "h-[420px] w-auto aspect-[9/16]"
                          : "w-full aspect-video"
                      } rounded-xl border border-white/[0.12] shadow-[0_16px_40px_rgba(0,0,0,0.85)] object-contain block`
                }
              />

              {isAssemblingWebm && (
                <div className="absolute bottom-3 left-3 right-3 px-3 py-2 bg-slate-950/90 border border-amber-400/50 rounded-xl flex items-center justify-center gap-2 text-xs font-semibold text-amber-300 shadow-lg">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>
                    {buildStepText ||
                      "Unindo os takes e aplicando acabamento do Agente 7..."}
                  </span>
                </div>
              )}

              {!currentTake.veoVideoUrl &&
                !currentTake.sceneImageUrl &&
                !buildingFullMedia &&
                !isAssemblingWebm && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 backdrop-blur-xs rounded-xl p-6 text-center space-y-3">
                    <Sparkles className="w-7 h-7 text-amber-400" />
                    <div>
                      <p className="text-sm font-bold text-slate-100 font-display">
                        Take 0{currentTake.numero_take} Pronto para Renderizar (100% Limpo)
                      </p>
                      <p className="text-xs text-slate-400 max-w-md mt-1">
                        Clique abaixo para gerar a cena 3D Pixar limpa (~€ 0,004) ou o vídeo MP4 em movimento (Veo 8s):
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <button
                        onClick={() => handleGenerateTakeImage(activeTakeIndex)}
                        disabled={renderingImageTake === activeTakeIndex}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                      >
                        {renderingImageTake === activeTakeIndex ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5" />
                        )}
                        <span>Gerar Cena 3D Limpa (~€ 0,004)</span>
                      </button>

                      <button
                        onClick={() => handleGenerateVeoClip(activeTakeIndex)}
                        disabled={renderingVeoTake === activeTakeIndex}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-300 bg-emerald-950/80 hover:bg-emerald-900/80 border border-emerald-500/50 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                      >
                        {renderingVeoTake === activeTakeIndex ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Film className="w-3.5 h-3.5" />
                        )}
                        <span>Gerar Vídeo MP4 em Movimento (8s)</span>
                      </button>
                    </div>
                  </div>
                )}
            </div>
            <audio ref={audioRef} className="hidden" />
          </div>

          {/* Active Take Inspector */}
          <div className="lg:col-span-5 p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono tabular-nums font-bold text-amber-400">
                  TAKE 0{currentTake.numero_take} DE 0{project.takes.length} · 8
                  SEGUNDOS
                </span>
                <div className="flex items-center gap-3">
                  {onClearTakeMedia &&
                    (currentTake.sceneImageUrl ||
                      currentTake.veoVideoUrl ||
                      currentTake.audioUrl) && (
                      <button
                        type="button"
                        onClick={() => onClearTakeMedia(activeTakeIndex)}
                        className="text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                        title="Limpar e refazer apenas este take"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Limpar Só Este Take</span>
                      </button>
                    )}

                  <button
                    onClick={handleCopyPromptVeo}
                    className="text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedPrompt ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>Prompt Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-amber-400" />
                        <span>Copiar Prompt EN</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-300">
                    Fala / Locução em PT-BR ({currentTake.personagem_voz}) ·{" "}
                    <span className="text-amber-400">Editável (€0,00)</span>:
                  </span>
                  <span className="font-mono text-[11px] text-emerald-400">
                    Voz: {resolveVoiceForTake(currentTake)}
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={currentTake.fala_ptbr}
                  onChange={(e) =>
                    onUpdateTakeText?.(activeTakeIndex, {
                      fala_ptbr: e.target.value,
                    })
                  }
                  placeholder="Edite aqui a fala em PT-BR antes de renderizar..."
                  className="w-full p-3 bg-slate-900/90 border border-white/[0.1] hover:border-amber-400/50 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 focus:outline-none rounded-xl text-sm font-medium text-slate-100 leading-relaxed resize-y transition-all duration-150"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-400">
                    Prompt Visual Google Veo / Flow (EN):
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    Sincronizado c/ Fala PT-BR
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={currentTake.prompt_veo_en}
                  onChange={(e) =>
                    onUpdateTakeText?.(activeTakeIndex, {
                      prompt_veo_en: e.target.value,
                    })
                  }
                  className="w-full p-3 bg-slate-900/90 border border-white/[0.1] hover:border-emerald-400/40 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 focus:outline-none rounded-xl text-xs font-mono text-emerald-300 leading-relaxed resize-y transition-all duration-150"
                />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  onClick={() => handleGenerateTakeImage(activeTakeIndex)}
                  disabled={renderingImageTake === activeTakeIndex}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium text-slate-200 bg-slate-900/90 hover:bg-slate-800 border border-white/[0.09] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  {renderingImageTake === activeTakeIndex ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>
                    {currentTake.sceneImageUrl
                      ? "Refazer Cena 3D"
                      : "Cena 3D (~€0,004)"}
                  </span>
                </button>

                <button
                  onClick={() => handleGenerateTakeTTS(activeTakeIndex)}
                  disabled={synthesizingTake === activeTakeIndex}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium text-slate-200 bg-slate-900/90 hover:bg-slate-800 border border-white/[0.09] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  {synthesizingTake === activeTakeIndex ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>
                    {currentTake.audioUrl ? "Voz WAV OK" : "Gerar Voz WAV"}
                  </span>
                </button>

                <button
                  onClick={() => handleGenerateVeoClip(activeTakeIndex)}
                  disabled={renderingVeoTake === activeTakeIndex}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold text-emerald-300 bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/50 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  {renderingVeoTake === activeTakeIndex ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Film className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {currentTake.veoVideoUrl
                      ? "MP4 Veo OK"
                      : `Gerar MP4 (${resolveOptimalVeoDurationSeconds(
                          currentTake.fala_ptbr,
                          veoDurationMode
                        )}s)`}
                  </span>
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (takeProgress >= 1) setTakeProgress(0);
                    setIsPlaying((p) => !p);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>Pausar Takes</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Reproduzir Takes</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setTakeProgress(0);
                    onSelectTake(0);
                  }}
                  className="p-2 text-slate-300 bg-slate-800/90 hover:bg-slate-700 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                  title="Voltar ao Take 01"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => setIsMuted((m) => !m)}
                  className="p-2 text-slate-300 bg-slate-800/90 hover:bg-slate-700 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                >
                  {isMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                </button>
              </div>

              {currentTake.audioUrl && (
                <a
                  href={currentTake.audioUrl}
                  download={`take-0${currentTake.numero_take}-ptbr.wav`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Baixar WAV</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {statusError && (
          <div className="px-5 py-3 bg-rose-950/60 border-t border-rose-500/40 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{statusError}</span>
            </div>
          </div>
        )}

        {/* Horizontal Timeline of Takes */}
        <div className="px-5 py-3.5 bg-slate-900/90 border-t border-white/[0.08] flex items-center gap-2.5 overflow-x-auto">
          {project.takes.map((take, idx) => {
            const isCurrent = idx === activeTakeIndex;
            return (
              <button
                key={take.numero_take}
                onClick={() => {
                  setIsPlaying(false);
                  setTakeProgress(0);
                  onSelectTake(idx);
                }}
                className={`min-w-[190px] text-left p-3 rounded-xl border transition-all duration-150 shrink-0 cursor-pointer ${
                  isCurrent
                    ? "bg-gradient-to-b from-amber-400/15 to-slate-800/90 border-amber-400 text-slate-100 shadow-[0_0_20px_-6px_rgba(251,191,36,0.25)]"
                    : "bg-slate-950/75 border-white/[0.07] text-slate-400 hover:border-white/[0.16] hover:-translate-y-0.5"
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                  <span className={isCurrent ? "text-amber-400 font-bold" : ""}>
                    Take 0{take.numero_take} (8s)
                  </span>
                  <span className="text-emerald-400">
                    {take.veoVideoUrl
                      ? "MP4 OK"
                      : take.sceneImageUrl
                      ? "3D OK"
                      : "PENDENTE"}
                    {take.audioUrl ? " · VOZ" : ""}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-200 truncate">
                  {take.personagem_voz} ({resolveVoiceForTake(take)})
                </p>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {take.fala_ptbr}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* AGENTE 7: ACABAMENTO E PÓS-PRODUÇÃO IA (OPCIONAL E SIMPLIFICADO) */}
      <div className="bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl p-5 lg:p-6 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Wand2 className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-white font-display">
                Agente 7 · Acabamento, Legendas & Efeitos Sonoros (Opcional · € 0,00)
              </h3>
              <p className="text-xs text-slate-400">
                Por padrão o vídeo sai 100% limpo (sem nenhum texto na imagem). Você pode ativar legendas, efeitos sonoros mágicos ou música gratuitamente:
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const nextSeed = (postConfig.variationSeed || 1) + 1;
                const badgeStyles = SUBTITLE_STYLE_OPTIONS.filter(
                  (s) => s.id !== "none"
                );
                const pickedSub =
                  badgeStyles[nextSeed % badgeStyles.length]?.id ||
                  "retention_pop";
                const activeParticles = PARTICLE_STYLE_OPTIONS.filter(
                  (pt) => pt.id !== "off"
                );
                const pickedPart =
                  activeParticles[nextSeed % activeParticles.length]?.id ||
                  "auto_context";
                const pickedTrans =
                  TRANSITION_STYLE_OPTIONS[
                    nextSeed % TRANSITION_STYLE_OPTIONS.length
                  ]?.id || "magic_flash";
                setPostConfig((p) => ({
                  ...p,
                  subtitleStyle:
                    p.subtitleStyle === "none" ? "none" : pickedSub,
                  bgMusicMood: "auto_smart",
                  magicParticles: true,
                  particleStyle: pickedPart,
                  transitionStyle: pickedTrans,
                  variationSeed: nextSeed,
                }));
                playLiveMusicThemeSample(
                  project.id,
                  project.tema,
                  "auto_smart",
                  nextSeed
                );
              }}
              title="Sorteia uma nova melodia do Pool (14 trilhas), estilo de legenda, partículas e transição para que nenhum vídeo seja igual"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>
                Sortear Nova Dinâmica (#{postConfig.variationSeed || 1})
              </span>
            </button>

            <button
              type="button"
              onClick={handleApplyAgent7Finishing}
              disabled={isAssemblingWebm || buildingFullMedia}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
            >
              {isAssemblingWebm ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sliders className="w-3.5 h-3.5" />
              )}
              <span>
                {isAssemblingWebm
                  ? `${
                      buildStepText || "Unindo Takes..."
                    } (${assemblyProgressPct}%)`
                  : "Aplicar Acabamento (€ 0,00 · Grátis)"}
              </span>
            </button>
          </div>
        </div>

        {isAssemblingWebm && (
          <div className="space-y-1.5 bg-slate-950/90 border border-amber-500/30 p-3.5 rounded-xl">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-amber-300">
              <span>
                {buildStepText ||
                  "Unindo takes em movimento + áudio + acabamento..."}
              </span>
              <span>{assemblyProgressPct}%</span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-150"
                style={{ width: `${assemblyProgressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">
              Legendas de Alta Retenção (8 Estilos):
            </label>
            <select
              value={postConfig.subtitleStyle}
              onChange={(e) =>
                setPostConfig((p) => ({
                  ...p,
                  subtitleStyle: e.target.value as any,
                }))
              }
              className="w-full px-3 py-2 bg-slate-950/90 border border-white/[0.08] rounded-xl text-slate-200 focus:outline-none focus:border-amber-400/80 transition-colors duration-150"
            >
              {SUBTITLE_STYLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-slate-400">
                Pool de Música Instrumental (14 Trilhas):
              </label>
              {postConfig.bgMusicMood !== "none" && (
                <button
                  type="button"
                  onClick={() =>
                    playLiveMusicThemeSample(
                      project.id,
                      project.tema,
                      postConfig.bgMusicMood,
                      postConfig.variationSeed || 1
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                  title="Ouvir amostra imediata da trilha selecionada"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Ouvir Trilha</span>
                </button>
              )}
            </div>
            <select
              value={postConfig.bgMusicMood}
              onChange={(e) => {
                const nextMood = e.target.value as any;
                setPostConfig((p) => ({
                  ...p,
                  bgMusicMood: nextMood,
                }));
                if (nextMood !== "none") {
                  playLiveMusicThemeSample(
                    project.id,
                    project.tema,
                    nextMood,
                    postConfig.variationSeed || 1
                  );
                }
              }}
              className="w-full px-3 py-2 bg-slate-950/90 border border-white/[0.08] rounded-xl text-slate-200 focus:outline-none focus:border-amber-400/80 transition-colors duration-150"
            >
              {MUSIC_MOOD_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">
              Estilo de Partículas Mágicas (8 Opções):
            </label>
            <select
              value={
                !postConfig.magicParticles
                  ? "off"
                  : postConfig.particleStyle || "auto_context"
              }
              onChange={(e) => {
                const val = e.target.value as any;
                setPostConfig((p) => ({
                  ...p,
                  magicParticles: val !== "off",
                  particleStyle: val,
                }));
              }}
              className="w-full px-3 py-2 bg-slate-950/90 border border-white/[0.08] rounded-xl text-slate-200 focus:outline-none focus:border-amber-400/80 transition-colors duration-150"
            >
              {PARTICLE_STYLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">
              Transição Dinâmica entre Takes (6 Opções):
            </label>
            <select
              value={postConfig.transitionStyle || "magic_flash"}
              onChange={(e) =>
                setPostConfig((p) => ({
                  ...p,
                  transitionStyle: e.target.value as any,
                }))
              }
              className="w-full px-3 py-2 bg-slate-950/90 border border-white/[0.08] rounded-xl text-slate-200 focus:outline-none focus:border-amber-400/80 transition-colors duration-150"
            >
              {TRANSITION_STYLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">
              Voz nos Takes com Vídeo MP4 (Veo):
            </label>
            <select
              value={preferVeoNativeAudio ? "veo_native" : "wav_multivoice"}
              onChange={(e) =>
                setPreferVeoNativeAudio(e.target.value === "veo_native")
              }
              className="w-full px-3 py-2 bg-slate-950/90 border border-white/[0.08] rounded-xl text-slate-200 focus:outline-none focus:border-amber-400/80 transition-colors duration-150"
            >
              <option value="veo_native">
                Voz Nativa do Veo MP4 (Boca Sincronizada Lip-Sync)
              </option>
              <option value="wav_multivoice">
                Substituir por Locução WAV Multi-Voz
              </option>
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">
              Movimento de Câmara 3D:
            </label>
            <select
              value={postConfig.cameraMotion}
              onChange={(e) =>
                setPostConfig((p) => ({
                  ...p,
                  cameraMotion: e.target.value as any,
                }))
              }
              className="w-full px-3 py-2 bg-slate-950/90 border border-white/[0.08] rounded-xl text-slate-200 focus:outline-none focus:border-amber-400/80 transition-colors duration-150"
            >
              <option value="dynamic_3d">
                🎥 Dinâmico (Punch-In Gancho + Pan + Reveal)
              </option>
              <option value="gentle_float">Flutuação Suave</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">
              Efeitos Sonoros Contextuais (SFX):
            </label>
            <button
              type="button"
              onClick={() => setSoundEffectsEnabled((s) => !s)}
              className={`w-full px-3 py-2 rounded-xl border font-medium transition-all duration-150 cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                soundEffectsEnabled
                  ? "bg-emerald-500/15 border-emerald-400/80 text-emerald-300"
                  : "bg-slate-950/90 border-white/[0.08] text-slate-400"
              }`}
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>
                {soundEffectsEnabled
                  ? "🔔 SFX por Cena Ativados"
                  : "SFX Desativados"}
              </span>
            </button>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">
              Capa 3D na Abertura do Short (0.3s):
            </label>
            <button
              type="button"
              onClick={() => setIncludeThumbIntroFrame((v) => !v)}
              className={`w-full px-3 py-2 rounded-xl border font-medium transition-all duration-150 cursor-pointer ${
                includeThumbIntroFrame
                  ? "bg-emerald-500/15 border-emerald-400/80 text-emerald-300"
                  : "bg-slate-950/90 border-white/[0.08] text-slate-400"
              }`}
            >
              {includeThumbIntroFrame
                ? "🖼️ Capa no Short Ativada"
                : "Capa no Short Desativada"}
            </button>
          </div>
        </div>

        <form onSubmit={handleRunAiVideoEditor} className="flex gap-2.5">
          <input
            type="text"
            value={aiEditPrompt}
            onChange={(e) => setAiEditPrompt(e.target.value)}
            placeholder="Peça para a IA ajustar o roteiro/apresentação (Ex: Deixe as falas mais alegres e curtas)..."
            className="flex-1 px-3.5 py-2.5 text-xs bg-slate-950/90 border border-white/[0.09] rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 transition-all duration-150"
          />
          <button
            type="submit"
            disabled={isAiEditing}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isAiEditing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Editando com IA...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Editar com IA</span>
              </>
            )}
          </button>
        </form>

        {aiEditSummary && (
          <div className="p-3.5 bg-emerald-950/50 border border-emerald-500/40 rounded-xl text-xs text-emerald-200">
            <strong>Edição IA Aplicada:</strong> {aiEditSummary}
          </div>
        )}
      </div>

      {/* MANDATORY HUMAN REVIEW & YOUTUBE PUBLISH / SCHEDULE CONFIRMATION MODAL */}
      {showPublishModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-white/[0.1] rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-xs font-mono text-amber-400 uppercase">
                  Aprovação Humana Obrigatória
                </span>
                <h3 className="text-lg font-bold text-slate-100 mt-0.5 font-display">
                  Revisar, Publicar ou Agendar no Canal Mundo Encantado
                </h3>
              </div>
              <button
                onClick={() => setShowPublishModal(false)}
                className="text-xs text-slate-400 hover:text-white px-2.5 py-1 bg-slate-800/80 rounded-lg cursor-pointer"
              >
                Fechar
              </button>
            </div>

            <div className="p-3.5 bg-slate-950/90 border border-white/[0.08] rounded-xl space-y-2 text-xs">
              <div>
                <span className="text-slate-400">Título Principal (PT-BR):</span>
                <p className="font-semibold text-slate-100 mt-0.5">
                  {project.seo.titulos[0]}
                </p>
              </div>
              <div className="flex items-center gap-4 text-slate-400 pt-1 font-mono tabular-nums">
                <span>Modelo {project.modelo}</span>
                <span>·</span>
                <span>Proporção {project.proporcao}</span>
                <span>·</span>
                <span>
                  {project.takes.length} Takes ({project.takes.length * 8}s)
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Visibilidade / Agendamento no YouTube:
                </label>
                <select
                  value={privacyStatus}
                  onChange={(e) =>
                    setPrivacyStatus(
                      e.target.value as
                        | "public"
                        | "unlisted"
                        | "private"
                        | "scheduled"
                    )
                  }
                  className="w-full px-3 py-2 bg-slate-950 border border-white/[0.09] rounded-xl text-slate-100"
                >
                  <option value="public">Público (Postar Imediatamente)</option>
                  <option value="scheduled">
                    📅 Agendar Data e Hora de Postagem
                  </option>
                  <option value="unlisted">Não Listado (Para Teste)</option>
                  <option value="private">Privado</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Classificação Infantil (COPPA):
                </label>
                <select
                  value={madeForKids ? "sim" : "nao"}
                  onChange={(e) => setMadeForKids(e.target.value === "sim")}
                  className="w-full px-3 py-2 bg-slate-950 border border-white/[0.09] rounded-xl text-slate-100"
                >
                  <option value="sim">
                    Sim, conteúdo para crianças (Made for Kids)
                  </option>
                  <option value="nao">Não</option>
                </select>
              </div>
            </div>

            {privacyStatus === "scheduled" && (
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl space-y-2 text-xs">
                <label className="flex items-center gap-1.5 font-semibold text-amber-300">
                  <CalendarClock className="w-4 h-4" />
                  <span>Escolha o Dia e a Hora para o Vídeo Entrar no Ar:</span>
                </label>
                <input
                  type="datetime-local"
                  value={scheduledDateTime}
                  onChange={(e) => setScheduledDateTime(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-white/[0.1] rounded-xl text-slate-100 focus:outline-none focus:border-amber-400"
                />
                <p className="text-[11px] text-slate-400">
                  O YouTube guardará o vídeo como Privado e o tornará Público automaticamente no dia e horário escolhidos.
                </p>
              </div>
            )}

            {statusError && (
              <div className="p-3.5 bg-rose-950/80 border border-rose-500/50 rounded-xl text-xs text-rose-100 space-y-2.5">
                <p className="leading-relaxed">{statusError}</p>
                {activationLink && (
                  <a
                    href={activationLink}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl transition-colors"
                  >
                    <span>
                      1 Clique: Ativar YouTube Data API v3 no Projeto 20453845251
                    </span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar / Continuar Revisando
              </button>

              <button
                type="button"
                onClick={handleConfirmPublishToYouTube}
                disabled={isUploadingYouTube}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                {isUploadingYouTube ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Enviando Vídeo para o YouTube...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {youtubeAccessToken
                        ? privacyStatus === "scheduled"
                          ? "Confirmar e Agendar no YouTube"
                          : "Confirmar e Publicar no YouTube"
                        : "Conectar Canal e Publicar"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
