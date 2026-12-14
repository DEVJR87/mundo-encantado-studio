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
  OFFICIAL_CHANNEL_LOGO_URL,
  PostProductionConfig,
  YouStoryProduction,
} from "../data/initialProjects";
import {
  uploadApprovedVideoToYouTube,
  YouTubeUploadError,
} from "../services/youtubeAuth";
import {
  blobToDataUrl,
  compressImageDataUrlForApi,
  isCreditDepletionError,
  isRealRenderedThumbnail,
  loadImageElementSafe,
  parseApiJsonResponse,
  resolveOptimalVeoDurationSeconds,
  resolveProjectVideoBlob,
  shouldUseNativeVeoAudio,
  STUDIO_SESSION_EXPIRED_EVENT,
  StudioSessionExpiredDetail,
  VeoDurationMode,
} from "../services/mediaBlobUtils";
import {
  computeDynamicCameraTransform,
  drawCharacterIntroLowerThird,
  drawCinematicLensAndGodRays,
  drawContextualParticles,
  drawFinalTakeAnimatedCtaCard,
  drawHighRetentionSubtitles,
  drawOfficialChannelLogoWatermark,
  drawProceduralAnimated3DScene,
  drawRetentionGoldProgressBar,
  drawTakeTransitionOverlay,
  EMOTION_KEYWORDS,
  getCachedOfficialChannelLogo,
  getSavedCustomMusicTracks,
  getSubtitleBadgePalette,
  MUSIC_MOOD_OPTIONS,
  PARTICLE_STYLE_OPTIONS,
  playLiveMusicThemeSample,
  playLiveTransitionSfxSample,
  preloadOfficialChannelLogo,
  resolveMusicThemeForProject,
  resolveRealSoundtrackAudioBuffer,
  saveCustomMusicTrackToLibrary,
  SavedCustomMusicTrack,
  scheduleRealSoundtrackInOfflineContext,
  stopLiveMusicThemeSample,
  SUBTITLE_STYLE_OPTIONS,
  TRANSITION_STYLE_OPTIONS,
  triggerContextualTakeSFX,
  WATERMARK_POSITION_OPTIONS,
} from "../services/agent7FinishingEngine";
import {
  isValidDiscordWebhookUrl,
  sendProjectVideoToDiscordWebhook,
} from "../services/discordWebhook";

export type CreditSmartMode = "veo_full" | "smart_hybrid" | "storyboard_3d";

export interface ProductionGuardState {
  isBusy: boolean;
  busyLabel: string | null;
  hasInMemoryCompiledBlob: boolean;
}

// Builds a lean JSON payload for /api/youstory/ai-edit with ONLY the narrative & config fields used by server.ts (stripping multi-MB Base64 media blobs so Vercel's 4.5 MB limit is never exceeded)
export function buildLeanAiEditProjectPayload(
  project: YouStoryProduction,
  activePostConfig?: PostProductionConfig
) {
  const sourcePost =
    activePostConfig || project.postProduction || DEFAULT_POST_PRODUCTION;
  const { customBgMusicUrl: _omitCustomMusicBlob, ...leanPostProduction } =
    sourcePost;

  return {
    id: project.id,
    tema: project.tema,
    titulo_interno: project.titulo_interno,
    modelo: project.modelo,
    proporcao: project.proporcao,
    modo_voz_escolhido: project.modo_voz_escolhido,
    postProduction: leanPostProduction,
    personagens: (project.personagens || []).map((p) => ({
      nome: p.nome,
      prompt_fisico_en: p.prompt_fisico_en,
      perfil_voz_ptbr: p.perfil_voz_ptbr,
    })),
    takes: (project.takes || []).map((t) => ({
      numero_take: t.numero_take,
      duracao_segundos: t.duracao_segundos,
      personagem_voz: t.personagem_voz,
      tipo_audio: t.tipo_audio,
      prompt_veo_en: t.prompt_veo_en,
      fala_ptbr: t.fala_ptbr,
    })),
  };
}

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
    updatedTakes: Partial<FlowTake>[],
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
  onCreditAlert?: (msg: string | null) => void;
  onProductionGuardStateChange?: (state: ProductionGuardState) => void;
  animationStyle?: string;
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
  onCreditAlert,
  onProductionGuardStateChange,
  animationStyle = "disney_pixar_3d",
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
  const [customUploadNotice, setCustomUploadNotice] = useState<string | null>(
    null
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const isAssemblingWebmRef = useRef<boolean>(false);
  const creditDepletedAbortRef = useRef<boolean>(false);
  const sessionAuthAbortRef = useRef<boolean>(false);
  const [resumeAfterAuthPending, setResumeAfterAuthPending] = useState<{
    mode: CreditSmartMode;
    interruptedTake: number;
  } | null>(null);
  const assemblyOverlayTextRef = useRef<HTMLSpanElement | null>(null);
  const assemblyBottomTextRef = useRef<HTMLSpanElement | null>(null);
  const assemblyBottomPctRef = useRef<HTMLSpanElement | null>(null);
  const assemblyBottomBarRef = useRef<HTMLDivElement | null>(null);
  const uploadSingleVideoInputRef = useRef<HTMLInputElement | null>(null);
  const uploadBatchVideosInputRef = useRef<HTMLInputElement | null>(null);
  const uploadSingleImageInputRef = useRef<HTMLInputElement | null>(null);
  const uploadBatchImagesInputRef = useRef<HTMLInputElement | null>(null);
  const uploadThumbnailImageInputRef = useRef<HTMLInputElement | null>(null);
  const uploadCustomMusicInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetTakeIndexRef = useRef<number>(0);
  const [savedCustomMusic, setSavedCustomMusic] = useState<
    SavedCustomMusicTrack[]
  >(() => getSavedCustomMusicTracks());

  const convertFileToMediaUrl = async (file: File): Promise<string> => {
    // Store files <= 18MB as persistent Data URLs so IndexedDB keeps them across reloads
    if (file.size <= 18 * 1024 * 1024) {
      try {
        return await blobToDataUrl(file);
      } catch {}
    }
    return URL.createObjectURL(file);
  };

  const triggerUploadVideoForTake = (takeIdx: number) => {
    uploadTargetTakeIndexRef.current = takeIdx;
    if (uploadSingleVideoInputRef.current) {
      uploadSingleVideoInputRef.current.value = "";
      uploadSingleVideoInputRef.current.click();
    }
  };

  const triggerUploadImageForTake = (takeIdx: number) => {
    uploadTargetTakeIndexRef.current = takeIdx;
    if (uploadSingleImageInputRef.current) {
      uploadSingleImageInputRef.current.value = "";
      uploadSingleImageInputRef.current.click();
    }
  };

  const triggerUploadBatchVideos = () => {
    if (uploadBatchVideosInputRef.current) {
      uploadBatchVideosInputRef.current.value = "";
      uploadBatchVideosInputRef.current.click();
    }
  };

  const triggerUploadBatchImages = () => {
    if (uploadBatchImagesInputRef.current) {
      uploadBatchImagesInputRef.current.value = "";
      uploadBatchImagesInputRef.current.click();
    }
  };

  const triggerUploadThumbnailImage = () => {
    if (uploadThumbnailImageInputRef.current) {
      uploadThumbnailImageInputRef.current.value = "";
      uploadThumbnailImageInputRef.current.click();
    }
  };

  const triggerUploadCustomMusic = () => {
    if (uploadCustomMusicInputRef.current) {
      uploadCustomMusicInputRef.current.value = "";
      uploadCustomMusicInputRef.current.click();
    }
  };

  const handleCustomMusicUploadChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setStatusError(null);
      const mediaUrl = await convertFileToMediaUrl(file);
      if (file.size <= 8 * 1024 * 1024 && mediaUrl.startsWith("data:")) {
        setSavedCustomMusic(saveCustomMusicTrackToLibrary(file.name, mediaUrl));
      }
      setPostConfig((prev) => ({
        ...prev,
        bgMusicMood: "custom_uploaded_mp3",
        customBgMusicUrl: mediaUrl,
        customBgMusicName: file.name,
      }));
      playLiveMusicThemeSample(
        project.id,
        project.tema,
        "custom_uploaded_mp3",
        postConfig.variationSeed || 1,
        mediaUrl,
        postConfig.bgMusicVolume ?? 1.0
      );
      setCustomUploadNotice(
        `✓ Música Real "${file.name}" carregada como Trilha Sonora de Fundo (€ 0,00)! Clique em "Editar & Aplicar Acabamento (30 FPS · € 0,00)" para incluir a música com Auto-Ducking inteligente no vídeo final.`
      );
    } catch {
      setStatusError("Não foi possível ler o ficheiro de áudio selecionado.");
    }
  };

  const handleSingleTakeVideoUploadChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetIdx = uploadTargetTakeIndexRef.current;
    try {
      setStatusError(null);
      const mediaUrl = await convertFileToMediaUrl(file);
      onUpdateTakeVeoVideo(targetIdx, mediaUrl);
      onSelectTake(targetIdx);
      setCustomUploadNotice(
        `✓ Vídeo "${file.name}" carregado no Take 0${
          targetIdx + 1
        } (€ 0,00)! Quando terminar de colocar os vídeos, clique em "Editar & Aplicar Acabamento (30 FPS · € 0,00)" para gerar o vídeo editado.`
      );
    } catch {
      setStatusError("Não foi possível ler o ficheiro de vídeo selecionado.");
    }
  };

  const handleBatchTakesVideoUploadChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const rawFiles = e.target.files;
    if (!rawFiles || rawFiles.length === 0) return;
    const sortedFiles = (Array.from(rawFiles) as File[]).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      })
    );
    const maxCount = Math.min(sortedFiles.length, project.takes.length);
    try {
      setStatusError(null);
      for (let i = 0; i < maxCount; i++) {
        const mediaUrl = await convertFileToMediaUrl(sortedFiles[i]);
        onUpdateTakeVeoVideo(i, mediaUrl);
      }
      onSelectTake(0);
      setCustomUploadNotice(
        `✓ ${maxCount} vídeo(s) carregado(s) com sucesso nos Takes 01 a 0${maxCount} (€ 0,00)! Clique em "Editar & Aplicar Acabamento (30 FPS · € 0,00)" para unir tudo a 30 FPS com legendas, logo, efeitos e música.`
      );
    } catch {
      setStatusError("Erro ao carregar os vídeos em lote.");
    }
  };

  const handleSingleTakeImageUploadChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetIdx = uploadTargetTakeIndexRef.current;
    try {
      setStatusError(null);
      const mediaUrl = await convertFileToMediaUrl(file);
      if (project.takes[targetIdx]?.veoVideoUrl) {
        onUpdateTakeVeoVideo(targetIdx, "");
      }
      onUpdateTakeImage(targetIdx, mediaUrl);
      onSelectTake(targetIdx);
      setCustomUploadNotice(
        `✓ Imagem Storyboard "${file.name}" carregada no Take 0${
          targetIdx + 1
        } (€ 0,00)! Clique em "Editar & Aplicar Acabamento (30 FPS · € 0,00)" para animar com câmara 3D, legendas, música e efeitos.`
      );
    } catch {
      setStatusError("Não foi possível ler a imagem selecionada.");
    }
  };

  const handleBatchTakesImageUploadChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const rawFiles = e.target.files;
    if (!rawFiles || rawFiles.length === 0) return;
    const sortedFiles = (Array.from(rawFiles) as File[]).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      })
    );
    const maxCount = Math.min(sortedFiles.length, project.takes.length);
    try {
      setStatusError(null);
      for (let i = 0; i < maxCount; i++) {
        const mediaUrl = await convertFileToMediaUrl(sortedFiles[i]);
        if (project.takes[i]?.veoVideoUrl) {
          onUpdateTakeVeoVideo(i, "");
        }
        onUpdateTakeImage(i, mediaUrl);
      }
      onSelectTake(0);
      setCustomUploadNotice(
        `✓ ${maxCount} imagem(ns) de Storyboard carregada(s) nos Takes 01 a 0${maxCount} (€ 0,00)! Clique em "Editar & Aplicar Acabamento (30 FPS · € 0,00)" para animar todas as imagens com movimento de câmara 3D, legendas, logo, efeitos e música.`
      );
    } catch {
      setStatusError("Erro ao carregar as imagens de Storyboard em lote.");
    }
  };

  const handleThumbnailImageUploadChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setStatusError(null);
      const mediaUrl = await convertFileToMediaUrl(file);
      onUpdateThumbnailUrl?.(mediaUrl);
      setCustomUploadNotice(
        `✓ Imagem de Capa (Thumbnail) "${file.name}" carregada com sucesso (€ 0,00)!`
      );
    } catch {
      setStatusError("Não foi possível ler a imagem de capa selecionada.");
    }
  };

  const updateRecordingDomProgress = (stepLabel: string, pct: number) => {
    const clampedPct = Math.max(0, Math.min(100, Math.round(pct)));
    if (assemblyOverlayTextRef.current) {
      assemblyOverlayTextRef.current.textContent = `${stepLabel} (${clampedPct}%)`;
    }
    if (assemblyBottomTextRef.current) {
      assemblyBottomTextRef.current.textContent = stepLabel;
    }
    if (assemblyBottomPctRef.current) {
      assemblyBottomPctRef.current.textContent = `${clampedPct}%`;
    }
    if (assemblyBottomBarRef.current) {
      assemblyBottomBarRef.current.style.width = `${clampedPct}%`;
    }
  };

  const checkResponseForStudioAuthFailure = (
    status: number,
    result: any,
    endpointUrl = "/api/youstory/"
  ): boolean => {
    const code = String(result?.code || "");
    const isShieldAuthOrConfigError =
      status === 401 ||
      code === "STUDIO_AUTH_REQUIRED" ||
      code === "STUDIO_SHIELD_MISCONFIGURED" ||
      code === "STUDIO_ORIGIN_FORBIDDEN" ||
      code === "STUDIO_ORIGIN_REQUIRED" ||
      (status === 403 && code.startsWith("STUDIO_")) ||
      (status === 503 && code === "STUDIO_SHIELD_MISCONFIGURED");

    if (!isShieldAuthOrConfigError) {
      return false;
    }

    sessionAuthAbortRef.current = true;
    // If 403 Origin error occurred (not already broadcast by parseApiJsonResponse), notify App if session needs re-verification
    if (status === 403 && typeof window !== "undefined") {
      try {
        window.dispatchEvent(
          new CustomEvent<StudioSessionExpiredDetail>(
            STUDIO_SESSION_EXPIRED_EVENT,
            {
              detail: {
                status,
                url: endpointUrl,
                code,
                message:
                  result?.error ||
                  "Pedido bloqueado pela proteção de origem do Studio Shield.",
              },
            }
          )
        );
      } catch {}
    }
    return true;
  };

  useEffect(() => {
    const onSessionExpired = () => {
      sessionAuthAbortRef.current = true;
    };
    window.addEventListener(STUDIO_SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => {
      window.removeEventListener(
        STUDIO_SESSION_EXPIRED_EVENT,
        onSessionExpired
      );
    };
  }, []);

  useEffect(() => {
    setResumeAfterAuthPending(null);
  }, [project.id]);

  useEffect(() => {
    if (!onProductionGuardStateChange) return;
    let busyLabel: string | null = null;
    if (isAssemblingWebm) {
      busyLabel = "Compilação de vídeo .WebM (Agente 7) em andamento";
    } else if (buildingFullMedia) {
      busyLabel = "Produção em lote de takes e locuções em andamento";
    } else if (isUploadingYouTube) {
      busyLabel = "Publicação de vídeo no YouTube em andamento";
    } else if (isSendingDiscord) {
      busyLabel = "Envio de vídeo para o Discord em andamento";
    } else if (isAiEditing) {
      busyLabel = "Edição inteligente (Agente 7 IA) em andamento";
    } else if (
      synthesizingTake !== null ||
      renderingImageTake !== null ||
      renderingVeoTake !== null
    ) {
      busyLabel = "Renderização individual de take em andamento";
    }

    onProductionGuardStateChange({
      isBusy: busyLabel !== null,
      busyLabel,
      hasInMemoryCompiledBlob:
        Boolean(assembledVideoBlob) ||
        Boolean(project.compiledVideoUrl?.startsWith("blob:")),
    });
  }, [
    onProductionGuardStateChange,
    isAssemblingWebm,
    buildingFullMedia,
    isUploadingYouTube,
    isSendingDiscord,
    isAiEditing,
    synthesizingTake,
    renderingImageTake,
    renderingVeoTake,
    assembledVideoBlob,
    project.compiledVideoUrl,
  ]);

  const checkResponseForCreditDepletion = (
    status: number,
    result: any
  ): boolean => {
    const errMsg = String(result?.error || "");
    if (isCreditDepletionError(status, result)) {
      creditDepletedAbortRef.current = true;
      onCreditAlert?.(
        errMsg ||
          "⚠️ Saldo de Créditos da API Google Gemini esgotado. Recarregue o saldo em aistudio.google.com/billing para continuar renderizando."
      );
      return true;
    }
    return false;
  };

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
    preloadOfficialChannelLogo().then(() => {
      if (!isAssemblingWebmRef.current) {
        drawCanvasFrame(0);
      }
    });
  }, []);

  useEffect(() => {
    setShowRenderConfirm(false);
    setAssembledVideoBlob(null);
  }, [project.id]);

  useEffect(() => {
    if (project.postProduction) {
      setPostConfig({
        ...DEFAULT_POST_PRODUCTION,
        ...project.postProduction,
      });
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

  // Draw 100% Clean 3D Pixar Movie Frame (Supports Veo MP4, 3D Scene Image with Dynamic Motion, OR Built-in Free 3D Character Puppet Animator!)
  const drawCanvasFrame = (
    progressRatio: number,
    overrideTake?: FlowTake,
    overrideImg?: HTMLImageElement | ImageBitmap | null,
    overrideVideoEl?: HTMLVideoElement | null,
    overridePostConfig?: PostProductionConfig,
    overrideTakeIndex?: number,
    overrideOverallRatio?: number,
    overrideLogoImg?: HTMLImageElement | null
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
    const effectiveTakeIdx =
      overrideTakeIndex !== undefined ? overrideTakeIndex : activeTakeIndex;
    const totalTakesCount = Math.max(project.takes.length, 1);
    const effectiveOverallRatio =
      overrideOverallRatio !== undefined
        ? overrideOverallRatio
        : (effectiveTakeIdx + progressRatio) / totalTakesCount;
    const activeLogoImg = overrideLogoImg || getCachedOfficialChannelLogo();

    const width = canvas.width;
    const height = canvas.height;

    const hasReadyVideo = Boolean(
      overrideVideoEl && overrideVideoEl.readyState >= 2
    );
    const hasReadySceneImg = Boolean(
      imgToDraw &&
        (typeof ImageBitmap !== "undefined" && imgToDraw instanceof ImageBitmap
          ? imgToDraw.width > 0
          : (imgToDraw as HTMLImageElement).complete &&
            (imgToDraw as HTMLImageElement).naturalWidth > 0)
    );

    ctx.clearRect(0, 0, width, height);

    if (hasReadyVideo && overrideVideoEl) {
      ctx.save();
      ctx.drawImage(overrideVideoEl, 0, 0, width, height);
      ctx.restore();
    } else if (hasReadySceneImg && imgToDraw) {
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
      drawProceduralAnimated3DScene(
        ctx,
        width,
        height,
        progressRatio,
        takeToDraw,
        project.tema,
        project.takes.length
      );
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

    // 2B. Cinematic 3D Lens Finish: Volumetric Golden Sunbeams ("God Rays") + Soft Studio Vignette
    drawCinematicLensAndGodRays(
      ctx,
      width,
      height,
      progressRatio,
      activeCfg.colorGrading,
      activeCfg.cinematicGodRays ?? true
    );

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

    // 3B. Official Channel Logo Watermark ("TV Bug" — Mundo Encantado Official Emblem)
    // Only show the top CTA overlay bar on the final take if we are in procedural puppet mode (!hasReadySceneImg && !hasReadyVideo),
    // because real 3D Pixar scene images on the final take already contain 3D floating LIKE & INSCREVER-SE buttons!
    const shouldShowTopCtaOverlay =
      effectiveTakeIdx === project.takes.length - 1 &&
      (activeCfg.animatedCtaCard ?? true) &&
      !hasReadySceneImg &&
      !hasReadyVideo;

    if (!shouldShowTopCtaOverlay) {
      drawOfficialChannelLogoWatermark(
        ctx,
        width,
        height,
        progressRatio,
        activeCfg.watermarkPosition || "top_right",
        activeLogoImg
      );
    }

    // 3C. Character Intro Lower Third (Golden Parchment Badge with Logo on Take 01/02)
    drawCharacterIntroLowerThird(
      ctx,
      width,
      height,
      progressRatio,
      takeToDraw,
      effectiveTakeIdx,
      project.takes.length,
      project.tema,
      activeLogoImg,
      activeCfg.characterLowerThird ?? true
    );

    // 3D. Final Take Animated 3D CTA Card (Drawn only when not already baked into the 3D Pixar scene)
    if (shouldShowTopCtaOverlay) {
      drawFinalTakeAnimatedCtaCard(
        ctx,
        width,
        height,
        progressRatio,
        true,
        activeLogoImg,
        true
      );
    }

    // 4. High-Retention Subtitles (Pop/Bounce, Emotion Colors & Automatic Emojis when enabled)
    drawHighRetentionSubtitles(
      ctx,
      width,
      height,
      progressRatio,
      takeToDraw,
      activeCfg.subtitleStyle
    );

    // 4B. Golden Retention Progress Bar along the bottom edge
    drawRetentionGoldProgressBar(
      ctx,
      width,
      height,
      effectiveOverallRatio,
      activeCfg.retentionProgressBar ?? true
    );

    // 5. Dynamic Take Transition Overlay (Page Turn, Glitch Flash, Magic Flash, Circle Iris, Starlight Curtain, etc.)
    drawTakeTransitionOverlay(
      ctx,
      width,
      height,
      progressRatio,
      activeCfg.transitionStyle || "page_turn",
      effectiveTakeIdx,
      project.takes.length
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
          if (soundEffectsEnabled && !isMuted) {
            playLiveTransitionSfxSample(
              postConfig.transitionStyle || "page_turn"
            );
          }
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

      const result = await parseApiJsonResponse(response);
      if (!response.ok || !result.audioDataUrl) {
        if (!checkResponseForStudioAuthFailure(response.status, result, response.url)) {
          checkResponseForCreditDepletion(response.status, result);
        }
        throw new Error(result.error || "Erro ao sintetizar voz PT-BR.");
      }

      creditDepletedAbortRef.current = false;
      onCreditAlert?.(null);
      onUpdateTakeAudio(takeIdx, result.audioDataUrl);
      return result.audioDataUrl;
    } catch (err: any) {
      const msg = err.message || "Falha ao gerar áudio WAV.";
      checkResponseForCreditDepletion(0, { error: msg });
      setStatusError(msg);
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
          animationStyle,
        }),
      });

      const result = await parseApiJsonResponse(response);
      if (!response.ok || !result.imageUrl) {
        if (!checkResponseForStudioAuthFailure(response.status, result, response.url)) {
          checkResponseForCreditDepletion(response.status, result);
        }
        throw new Error(result.error || "Erro ao renderizar cena 3D.");
      }

      creditDepletedAbortRef.current = false;
      onCreditAlert?.(null);
      onUpdateTakeImage(takeIdx, result.imageUrl);
      return result.imageUrl;
    } catch (err: any) {
      const msg = err.message || "Falha ao renderizar cena 3D.";
      checkResponseForCreditDepletion(0, { error: msg });
      setStatusError(msg);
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

      const compressedRefImage = await compressImageDataUrlForApi(
        targetTake.sceneImageUrl
      );

      const response = await fetch("/api/youstory/render-veo-take", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptEn: targetTake.prompt_veo_en,
          aspectRatio: project.proporcao,
          durationSeconds,
          referenceImageDataUrl: compressedRefImage,
        }),
      });

      const result = await parseApiJsonResponse(response);
      if (!response.ok || !result.videoDataUrl) {
        if (!checkResponseForStudioAuthFailure(response.status, result, response.url)) {
          checkResponseForCreditDepletion(response.status, result);
        }
        throw new Error(
          result.error ||
            "Não foi possível renderizar o clipe em movimento Veo neste momento."
        );
      }

      creditDepletedAbortRef.current = false;
      onCreditAlert?.(null);
      onUpdateTakeVeoVideo(takeIdx, result.videoDataUrl);
      return result.videoDataUrl;
    } catch (err: any) {
      const msg = err.message || "Falha ao gerar vídeo em movimento Veo.";
      checkResponseForCreditDepletion(0, { error: msg });
      setStatusError(msg);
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
    creditDepletedAbortRef.current = false;
    sessionAuthAbortRef.current = false;
    setResumeAfterAuthPending(null);
    setBuildingFullMedia(true);
    setStatusError(null);
    setIsPlaying(false);

    try {
      const localImages: (string | null)[] = [];
      const localAudios: (string | null)[] = [];
      const localVeoVideos: (string | null)[] = [];

      const total = project.takes.length;

      const abortBatchOnSessionExpiry = (takeOneBased: number): never => {
        setResumeAfterAuthPending({
          mode: activeMode,
          interruptedTake: takeOneBased,
        });
        throw new Error(
          `🔒 Produção pausada no Take 0${takeOneBased}: Sessão do estúdio expirada ou bloqueada. Os takes já gerados e o vídeo anterior permanecem intactos — reautentique-se e clique em Retomar Produção.`
        );
      };

      for (let i = 0; i < total; i++) {
        if (sessionAuthAbortRef.current) {
          abortBatchOnSessionExpiry(i + 1);
        }
        const tk = project.takes[i];

        const isKeyTake =
          i === 0 || i === total - 1 || i === Math.floor(total / 2);
        const shouldRenderVeoMp4 =
          activeMode === "veo_full" ||
          (activeMode === "smart_hybrid" && isKeyTake);

        let veoUrl: string | null = tk.veoVideoUrl || null;
        let imgUrl: string | null =
          tk.sceneImageUrl && !tk.sceneImageUrl.startsWith("data:image/svg+xml")
            ? tk.sceneImageUrl
            : null;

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
          if (sessionAuthAbortRef.current) {
            abortBatchOnSessionExpiry(i + 1);
          }
          if (creditDepletedAbortRef.current) {
            throw new Error(
              "⚠️ Renderização pausada no Take 0" +
                (i + 1) +
                ": Saldo de Créditos da API Google Gemini esgotado. Recarregue os créditos em aistudio.google.com/billing para continuar."
            );
          }
        }

        if (!veoUrl && !imgUrl) {
          setBuildStepText(
            `Renderizando Cena 3D Pixar Limpa do Take 0${i + 1}/${total}...`
          );
          imgUrl = await handleGenerateTakeImage(i, tk);
          if (sessionAuthAbortRef.current) {
            abortBatchOnSessionExpiry(i + 1);
          }
          if (creditDepletedAbortRef.current) {
            throw new Error(
              "⚠️ Renderização pausada no Take 0" +
                (i + 1) +
                ": Saldo de Créditos da API Google Gemini esgotado. Recarregue os créditos em aistudio.google.com/billing para continuar."
            );
          }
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
          if (sessionAuthAbortRef.current) {
            abortBatchOnSessionExpiry(i + 1);
          }
          if (creditDepletedAbortRef.current) {
            throw new Error(
              "⚠️ Renderização pausada no Take 0" +
                (i + 1) +
                ": Saldo de Créditos da API Google Gemini esgotado. Recarregue os créditos em aistudio.google.com/billing para continuar."
            );
          }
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
              animationStyle,
            }),
          });
          const thumbJson = await parseApiJsonResponse(thumbResp);
          if (!thumbResp.ok) {
            checkResponseForStudioAuthFailure(
              thumbResp.status,
              thumbJson,
              thumbResp.url
            );
          } else if (thumbJson?.imageUrl) {
            effectiveThumbUrl = thumbJson.imageUrl;
            onUpdateThumbnailUrl?.(thumbJson.imageUrl);
          }
        } catch {}
        if (sessionAuthAbortRef.current) {
          abortBatchOnSessionExpiry(total);
        }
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
      // Check if all takes already have user-uploaded or generated visuals (so we can run in 100% €0.00 zero-API mode)
      const allTakesHaveVisuals = project.takes.every((tk, idx) => {
        const hasV = Boolean(takeVeoUrls?.[idx] ?? tk.veoVideoUrl);
        const rawI = takeImageUrls?.[idx] ?? tk.sceneImageUrl;
        const hasI = Boolean(rawI && !rawI.startsWith("data:image/svg+xml"));
        return hasV || hasI;
      });

      // Guarantee real 3D Thumbnail before starting MediaRecorder (skip paid API call if all takes already have visuals in €0.00 finishing mode)
      let activeThumbUrl = overrideThumbUrl || project.thumbnailUrl;
      if (
        includeThumbIntroFrame &&
        !isRealRenderedThumbnail(activeThumbUrl) &&
        !allTakesHaveVisuals &&
        project.thumbnail?.prompt_en
      ) {
        setBuildStepText(
          "Gerando Capa Oficial ('Mundo Encantado') antes de gravar..."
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
              animationStyle,
            }),
          });
          const thumbJson = await parseApiJsonResponse(thumbResp);
          if (!thumbResp.ok) {
            checkResponseForStudioAuthFailure(
              thumbResp.status,
              thumbJson,
              thumbResp.url
            );
          } else if (thumbJson?.imageUrl) {
            activeThumbUrl = thumbJson.imageUrl;
            onUpdateThumbnailUrl?.(thumbJson.imageUrl);
          }
        } catch {}
        if (sessionAuthAbortRef.current) {
          throw new Error(
            "🔒 Compilação pausada: Sessão do estúdio expirada ao gerar a capa. Reautentique-se para continuar sem perder recursos."
          );
        }
      }

      // Auto-heal any unrendered takes (e.g. if user only rendered Take 1 in Monitor before clicking Publish/Finish)
      const resolvedTakeImages: (string | null)[] = [];
      const resolvedTakeAudios: (string | null)[] = [];
      const resolvedTakeVeos: (string | null)[] = [];

      for (let tIdx = 0; tIdx < project.takes.length; tIdx++) {
        const take = project.takes[tIdx];
        const rawImgUrl = takeImageUrls?.[tIdx] ?? take.sceneImageUrl ?? null;
        let vUrl = takeVeoUrls?.[tIdx] ?? take.veoVideoUrl ?? null;
        let iUrl =
          rawImgUrl && !rawImgUrl.startsWith("data:image/svg+xml")
            ? rawImgUrl
            : null;
        let aUrl = takeAudioUrls?.[tIdx] ?? take.audioUrl ?? null;

        if (
          !vUrl &&
          !iUrl &&
          !creditDepletedAbortRef.current &&
          !sessionAuthAbortRef.current
        ) {
          setBuildStepText(
            `Gerando Cena do Take 0${tIdx + 1}/${project.takes.length}...`
          );
          try {
            iUrl = await handleGenerateTakeImage(tIdx, take);
          } catch {}
          if (sessionAuthAbortRef.current) {
            throw new Error(
              `🔒 Compilação pausada no Take 0${
                tIdx + 1
              }: Sessão do estúdio expirada. Reautentique-se para continuar.`
            );
          }
        }

        const needsTtsVoice =
          !aUrl &&
          !creditDepletedAbortRef.current &&
          !sessionAuthAbortRef.current &&
          (!vUrl || !preferVeoNativeAudio);
        if (needsTtsVoice) {
          setBuildStepText(
            `Gerando Narração PT-BR do Take 0${tIdx + 1}/${project.takes.length}...`
          );
          try {
            aUrl = await handleGenerateTakeTTS(tIdx, take);
          } catch {}
          if (sessionAuthAbortRef.current) {
            throw new Error(
              `🔒 Compilação pausada no Take 0${
                tIdx + 1
              }: Sessão do estúdio expirada. Reautentique-se para continuar.`
            );
          }
        }

        resolvedTakeVeos.push(vUrl);
        resolvedTakeImages.push(iUrl);
        resolvedTakeAudios.push(aUrl);
      }

      const canvasStream = canvas.captureStream(0);
      const videoTrack = canvasStream.getVideoTracks()[0] as any;
      audioCtx = new (window.AudioContext ||
        (window as any).webkitAudioContext)();
      if (audioCtx.state === "suspended") {
        try {
          await audioCtx.resume();
        } catch {}
      }
      const destNode = audioCtx.createMediaStreamDestination();

      // PRE-DECODE ALL IMAGES, CHANNEL LOGO AND WAV VOICEOVERS BEFORE STARTING MEDIARECORDER
      // This eliminates all network fetch / decode stalls between takes and prevents voice repetition or truncation.
      setBuildStepText(
        "Preparando e sincronizando áudios, logo oficial e cenas 3D antes da gravação contínua..."
      );
      const preloadedLogoImg = await preloadOfficialChannelLogo();
      const preloadedThumbImg =
        includeThumbIntroFrame && isRealRenderedThumbnail(activeThumbUrl)
          ? await loadImageElementSafe(activeThumbUrl)
          : null;

      interface TakeTimelineSegment {
        tIdx: number;
        take: FlowTake;
        startSec: number;
        durationSec: number;
        endSec: number;
        loadedImg: ImageBitmap | HTMLImageElement | null;
        decodedBuf: AudioBuffer | null;
        movingVideoEl: HTMLVideoElement | null;
        mediaSourceNode: MediaElementAudioSourceNode | null;
        useNativeVeoAudio: boolean;
        isPredecodedVideoAudio: boolean;
        startedVideoPlayback: boolean;
        stoppedVideoPlayback: boolean;
      }

      const allocatedBitmaps: ImageBitmap[] = [];
      const takeTimeline: TakeTimelineSegment[] = [];
      const introDurationSec = preloadedThumbImg ? 0.45 : 0;
      let timelineCursorSec = introDurationSec;

      for (let tIdx = 0; tIdx < project.takes.length; tIdx++) {
        const take = project.takes[tIdx];
        const veoUrl = resolvedTakeVeos[tIdx];
        const imgUrl = resolvedTakeImages[tIdx];
        const audUrl = resolvedTakeAudios[tIdx] ?? undefined;

        const loadedImg = await loadImageElementSafe(imgUrl);
        let readySceneSource: ImageBitmap | HTMLImageElement | null = loadedImg;
        if (loadedImg && loadedImg.complete && loadedImg.naturalWidth > 0) {
          try {
            if (typeof loadedImg.decode === "function") {
              await loadedImg.decode().catch(() => {});
            }
            if (typeof window.createImageBitmap === "function") {
              const bmp = await window.createImageBitmap(loadedImg);
              allocatedBitmaps.push(bmp);
              readySceneSource = bmp;
            }
          } catch {}
        }

        const useNativeVeoAudio = shouldUseNativeVeoAudio(
          take,
          veoUrl,
          audUrl,
          preferVeoNativeAudio
        );

        let decodedBuf: AudioBuffer | null = null;
        let predecodedNativeVideoAudio = false;
        if (audUrl && !useNativeVeoAudio && audioCtx) {
          try {
            const resp = await fetch(audUrl);
            const arrBuf = await resp.arrayBuffer();
            decodedBuf = await audioCtx.decodeAudioData(arrBuf.slice(0));
          } catch {}
        } else if (veoUrl && useNativeVeoAudio && audioCtx) {
          // Pre-decode local/Veo video audio track into OfflineAudioContext so it plays with 0ms seek latency
          try {
            const resp = await fetch(veoUrl);
            const arrBuf = await resp.arrayBuffer();
            decodedBuf = await audioCtx.decodeAudioData(arrBuf.slice(0));
            if (decodedBuf) {
              predecodedNativeVideoAudio = true;
            }
          } catch {}
        }

        // Preload any Veo/Uploaded MP4 <video> element and pre-warm Frame 0 BEFORE MediaRecorder starts so there is zero pause between takes
        let movingVideoEl: HTMLVideoElement | null = null;
        let mediaSourceNode: MediaElementAudioSourceNode | null = null;
        if (veoUrl) {
          const needLiveElementAudio =
            useNativeVeoAudio && !predecodedNativeVideoAudio;
          movingVideoEl = await new Promise<HTMLVideoElement | null>((res) => {
            const vid = document.createElement("video");
            vid.crossOrigin = "anonymous";
            vid.muted = !needLiveElementAudio;
            vid.volume = needLiveElementAudio ? 1 : 0;
            vid.loop = false;
            vid.playsInline = true;
            vid.preload = "auto";
            vid.style.cssText =
              "position:fixed;left:-9999px;top:0;width:160px;height:90px;opacity:0.01;pointer-events:none;z-index:-1;";
            document.body.appendChild(vid);
            vid.src = veoUrl;
            let resolved = false;
            const finishLoad = (resultVid: HTMLVideoElement | null) => {
              if (resolved) return;
              resolved = true;
              clearTimeout(timeout);
              res(resultVid);
            };
            const timeout = setTimeout(() => {
              try {
                vid.remove();
              } catch {}
              finishLoad(null);
            }, 6000);
            vid.onloadeddata = () => {
              // Pre-seek to frame 0 (0.001s) now so the hardware decoder already has the first frame in GPU memory before recording starts
              try {
                const seekTimer = setTimeout(() => finishLoad(vid), 180);
                vid.onseeked = () => {
                  clearTimeout(seekTimer);
                  vid.onseeked = null;
                  finishLoad(vid);
                };
                vid.currentTime = 0.001;
              } catch {
                finishLoad(vid);
              }
            };
            vid.onerror = () => {
              try {
                vid.remove();
              } catch {}
              finishLoad(null);
            };
          });

          if (
            movingVideoEl &&
            useNativeVeoAudio &&
            !predecodedNativeVideoAudio &&
            audioCtx
          ) {
            try {
              movingVideoEl.muted = false;
              movingVideoEl.volume = 1;
              mediaSourceNode =
                audioCtx.createMediaElementSource(movingVideoEl);
              mediaSourceNode.connect(destNode);
            } catch {}
          }
        }

        let durationSec =
          movingVideoEl &&
          Number.isFinite(movingVideoEl.duration) &&
          movingVideoEl.duration > 1
            ? Math.ceil(movingVideoEl.duration * 100) / 100
            : 6.5;

        if (decodedBuf && !useNativeVeoAudio) {
          const voiceDelaySec = tIdx > 0 ? 0.22 : 0.04;
          const totalAudioSec = decodedBuf.duration + voiceDelaySec;
          durationSec = Math.max(
            durationSec,
            Math.ceil((totalAudioSec + 0.35) * 100) / 100
          );
        }

        const startSec = timelineCursorSec;
        const endSec = startSec + durationSec;
        timelineCursorSec = endSec;

        takeTimeline.push({
          tIdx,
          take,
          startSec,
          durationSec,
          endSec,
          loadedImg: readySceneSource,
          decodedBuf,
          movingVideoEl,
          mediaSourceNode,
          // If we already pre-decoded the video's native audio into decodedBuf, OfflineAudioContext will render it directly!
          useNativeVeoAudio: useNativeVeoAudio && !predecodedNativeVideoAudio,
          isPredecodedVideoAudio: predecodedNativeVideoAudio,
          startedVideoPlayback: false,
          stoppedVideoPlayback: false,
        });
      }

      const totalMovieSec = Math.max(1, timelineCursorSec);

      const activeMusicTheme = resolveMusicThemeForProject(
        project.id,
        project.tema,
        activeCfg.bgMusicMood,
        activeCfg.variationSeed || 1
      );
      const autoDuckEnabled = activeCfg.autoMusicDucking ?? true;

      // PRE-RENDER ENTIRE AUDIO SOUNDTRACK (Voices + Real Acoustic/MP3 Music + Page-Turn SFX) IN OFFLINEAUDIOCONTEXT
      // This runs in ~40ms in native C++ BEFORE MediaRecorder starts, reducing main-thread audio CPU load during video recording to 0%!
      let masterMixedBuffer: AudioBuffer | null = null;
      try {
        const OfflineCtxClass =
          window.OfflineAudioContext ||
          (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
            .webkitOfflineAudioContext;
        if (OfflineCtxClass) {
          const sampleRate = 44100;
          const totalFrames = Math.ceil((totalMovieSec + 0.4) * sampleRate);
          const offlineCtx = new OfflineCtxClass(2, totalFrames, sampleRate);

          for (const seg of takeTimeline) {
            // 1. Schedule Take Voiceover or Pre-Decoded Video Native Audio (0ms offset for video lip-sync)
            if (seg.decodedBuf && !seg.useNativeVeoAudio) {
              const voiceDelaySec = seg.isPredecodedVideoAudio
                ? 0
                : seg.tIdx > 0
                ? 0.22
                : 0.04;
              const startAt = seg.startSec + voiceDelaySec;
              const vSrc = offlineCtx.createBufferSource();
              const vGain = offlineCtx.createGain();
              vSrc.buffer = seg.decodedBuf;
              vGain.gain.setValueAtTime(0.001, Math.max(0, startAt - 0.01));
              vGain.gain.setValueAtTime(0.01, startAt);
              vGain.gain.linearRampToValueAtTime(1.0, startAt + 0.06);
              vGain.gain.setValueAtTime(
                1.0,
                Math.max(
                  startAt + 0.07,
                  startAt + seg.decodedBuf.duration - 0.08
                )
              );
              vGain.gain.linearRampToValueAtTime(
                0.001,
                startAt + seg.decodedBuf.duration
              );
              vSrc.connect(vGain);
              vGain.connect(offlineCtx.destination);
              vSrc.start(startAt);
            }

            // 2. Schedule Take Transition & Contextual SFX (Page Turn, Harp, Bells, etc.)
            if (soundEffectsEnabled) {
              triggerContextualTakeSFX(
                offlineCtx,
                offlineCtx.destination,
                seg.take,
                seg.tIdx,
                project.takes.length,
                activeCfg.variationSeed || 1,
                activeCfg.transitionStyle || "page_turn",
                seg.startSec
              );
            }
          }

          // 3. Schedule Real Soundtrack (Uploaded MP3/WAV, Real Instrumental MP3, or Concert Hall Acoustic Orchestra) with Auto-Ducking
          if (activeCfg.bgMusicMood !== "none") {
            const realSoundtrackBuffer = await resolveRealSoundtrackAudioBuffer(
              offlineCtx,
              activeCfg.bgMusicMood,
              activeMusicTheme,
              activeCfg.customBgMusicUrl
            );
            if (realSoundtrackBuffer) {
              scheduleRealSoundtrackInOfflineContext(
                offlineCtx,
                realSoundtrackBuffer,
                takeTimeline,
                totalMovieSec,
                autoDuckEnabled,
                activeCfg.bgMusicVolume ?? 1.0
              );
            }
          }

          masterMixedBuffer = await offlineCtx.startRendering();
        }
      } catch {}

      // Ensure the <canvas> is inside the visible viewport before starting MediaRecorder
      // so Google Chrome never throttles offscreen canvas GPU compositing
      try {
        canvas.scrollIntoView({
          behavior: "instant" as ScrollBehavior,
          block: "center",
        });
      } catch {}
      await new Promise((r) => setTimeout(r, 80));

      // Draw initial frame before starting recorder so frame 0 is ready on GPU
      if (preloadedThumbImg) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(preloadedThumbImg, 0, 0, canvas.width, canvas.height);
        }
      } else if (takeTimeline.length > 0) {
        const firstSeg = takeTimeline[0];
        drawCanvasFrame(
          0,
          firstSeg.take,
          firstSeg.loadedImg,
          firstSeg.movingVideoEl,
          activeCfg,
          0,
          0,
          preloadedLogoImg
        );
      }

      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...destNode.stream.getAudioTracks(),
      ]);

      // Prefer hardware-accelerated H264 / VP8 codecs over software VP9 to prevent CPU frame drops during 720p30 real-time encoding
      const mimeType = MediaRecorder.isTypeSupported(
        "video/webm;codecs=h264,opus"
      )
        ? "video/webm;codecs=h264,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : "video/webm";

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 4500000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          for (const bmp of allocatedBitmaps) {
            try {
              bmp.close();
            } catch {}
          }
          resolve(new Blob(chunks, { type: "video/webm" }));
        };
      });

      // Start the single pre-rendered master soundtrack and MediaRecorder simultaneously
      let masterAudioSource: AudioBufferSourceNode | null = null;
      let keepAliveGain: GainNode | null = null;
      let clockProcessor: ScriptProcessorNode | null = null;
      if (masterMixedBuffer && audioCtx) {
        masterAudioSource = audioCtx.createBufferSource();
        masterAudioSource.buffer = masterMixedBuffer;
        masterAudioSource.connect(destNode);
        // Connect an imperceptible (-80dB) audio path to audioCtx.destination so Chromium's PageScheduler
        // treats the tab as actively playing audio and NEVER applies 1000ms (1 FPS) background tab throttling!
        try {
          keepAliveGain = audioCtx.createGain();
          keepAliveGain.gain.value = 0.0001;
          masterAudioSource.connect(keepAliveGain);
          keepAliveGain.connect(audioCtx.destination);
        } catch {}
      }

      recorder.start();
      try {
        if (videoTrack && typeof videoTrack.requestFrame === "function") {
          videoTrack.requestFrame();
        }
      } catch {}
      const movieStartAudioSec = audioCtx ? audioCtx.currentTime : 0;
      const movieStartPerf = performance.now();
      if (masterAudioSource && audioCtx) {
        try {
          masterAudioSource.start(movieStartAudioSec);
        } catch {}
      }

      // Un-throttlable 30 FPS (33.33ms) Loop driven by a dedicated Web Worker thread + AudioContext hardware clock!
      // A Web Worker never suffers Chrome's 1000ms (1 FPS) background tab throttling when switching tabs/windows,
      // and fixed 33.33ms (30 FPS) pacing with captureStream(0) + requestFrame() prevents 60 FPS H264 encoder stalls.
      await new Promise<void>((resolveLoop) => {
        let finished = false;
        let frameCounter = 0;
        let lastFramePerf = 0;
        let worker: Worker | null = null;
        let workerBlobUrl: string | null = null;
        let fallbackIntervalId: ReturnType<typeof setInterval> | null = null;

        const cleanupClock = () => {
          if (worker) {
            try {
              worker.postMessage("stop");
              worker.terminate();
            } catch {}
            worker = null;
          }
          if (workerBlobUrl) {
            try {
              URL.revokeObjectURL(workerBlobUrl);
            } catch {}
            workerBlobUrl = null;
          }
          if (fallbackIntervalId) {
            clearInterval(fallbackIntervalId);
            fallbackIntervalId = null;
          }
          if (clockProcessor) {
            try {
              clockProcessor.onaudioprocess = null;
              clockProcessor.disconnect();
            } catch {}
            clockProcessor = null;
          }
        };

        const renderTick = (forceTick = false) => {
          if (finished) return;

          const nowPerf = performance.now();
          // Strict 30 FPS pacing (~33.3ms per frame) so we never overload the H.264 encoder with 60 FPS frames
          if (!forceTick && lastFramePerf > 0 && nowPerf - lastFramePerf < 29.5) {
            return;
          }
          lastFramePerf = nowPerf;

          const elapsedSec =
            audioCtx && audioCtx.state === "running"
              ? audioCtx.currentTime - movieStartAudioSec
              : (nowPerf - movieStartPerf) / 1000;

          if (elapsedSec >= totalMovieSec) {
            finished = true;
            cleanupClock();
            resolveLoop();
            return;
          }

          if (elapsedSec < introDurationSec && preloadedThumbImg) {
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(
                preloadedThumbImg,
                0,
                0,
                canvas.width,
                canvas.height
              );
            }
          } else if (takeTimeline.length > 0) {
            let activeSeg = takeTimeline[takeTimeline.length - 1];
            for (let i = 0; i < takeTimeline.length; i++) {
              const candidate = takeTimeline[i];
              if (elapsedSec >= candidate.startSec && elapsedSec < candidate.endSec) {
                activeSeg = candidate;
                break;
              }
            }

            // Stop previous take's Veo video if we moved to a new take
            if (activeSeg.tIdx > 0) {
              const prevSeg = takeTimeline[activeSeg.tIdx - 1];
              if (
                prevSeg &&
                prevSeg.movingVideoEl &&
                prevSeg.startedVideoPlayback &&
                !prevSeg.stoppedVideoPlayback
              ) {
                prevSeg.stoppedVideoPlayback = true;
                try {
                  prevSeg.movingVideoEl.pause();
                } catch {}
              }
            }

            // Start current take's Veo/Uploaded video if present (Frame 0 is already pre-warmed at 0.001s!)
            if (activeSeg.movingVideoEl && !activeSeg.startedVideoPlayback) {
              activeSeg.startedVideoPlayback = true;
              try {
                if (activeSeg.movingVideoEl.currentTime > 0.15) {
                  activeSeg.movingVideoEl.currentTime = 0;
                }
                activeSeg.movingVideoEl.play().catch(() => {});
              } catch {}
            }

            const localElapsedSec = Math.max(0, elapsedSec - activeSeg.startSec);
            const ratio = Math.min(
              localElapsedSec / Math.max(activeSeg.durationSec, 0.5),
              1
            );
            const overallRatio =
              (activeSeg.tIdx + ratio) / Math.max(project.takes.length, 1);

            drawCanvasFrame(
              ratio,
              activeSeg.take,
              activeSeg.loadedImg,
              activeSeg.movingVideoEl,
              activeCfg,
              activeSeg.tIdx,
              overallRatio,
              preloadedLogoImg
            );

            if (frameCounter % 15 === 0) {
              updateRecordingDomProgress(
                `Gravando Take 0${activeSeg.tIdx + 1}/${project.takes.length} a 30 FPS...`,
                Math.min(99, Math.round(overallRatio * 100))
              );
            }
          }

          try {
            if (videoTrack && typeof videoTrack.requestFrame === "function") {
              videoTrack.requestFrame();
            }
          } catch {}

          frameCounter++;
        };

        // 1. Dedicated Web Worker Clock (immune to Chrome's 1000ms background tab timer throttling)
        try {
          const workerCode = `
            let timer = setInterval(() => postMessage("tick"), 33);
            onmessage = (e) => {
              if (e.data === "stop" && timer) {
                clearInterval(timer);
                timer = null;
              }
            };
          `;
          const blob = new Blob([workerCode], {
            type: "application/javascript",
          });
          workerBlobUrl = URL.createObjectURL(blob);
          worker = new Worker(workerBlobUrl);
          worker.onmessage = () => renderTick(true);
        } catch {
          fallbackIntervalId = setInterval(() => renderTick(true), 33);
        }

        // 2. Hardware Audio Thread Backup Clock via ScriptProcessorNode
        if (audioCtx) {
          try {
            clockProcessor = audioCtx.createScriptProcessor(1024, 1, 1);
            clockProcessor.onaudioprocess = () => renderTick(false);
            if (keepAliveGain) {
              keepAliveGain.connect(clockProcessor);
            }
            clockProcessor.connect(audioCtx.destination);
          } catch {}
        }

        renderTick(true);
      });

      // Clean up master audio and any Veo video elements
      if (keepAliveGain) {
        try {
          keepAliveGain.disconnect();
        } catch {}
      }
      if (masterAudioSource) {
        try {
          masterAudioSource.stop();
          masterAudioSource.disconnect();
        } catch {}
      }
      for (const seg of takeTimeline) {
        if (seg.mediaSourceNode) {
          try {
            seg.mediaSourceNode.disconnect();
          } catch {}
        }
        if (seg.movingVideoEl) {
          try {
            seg.movingVideoEl.pause();
            seg.movingVideoEl.removeAttribute("src");
            seg.movingVideoEl.load();
            seg.movingVideoEl.remove();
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
    sessionAuthAbortRef.current = false;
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

    sessionAuthAbortRef.current = false;
    setIsAiEditing(true);
    setStatusError(null);
    setAiEditSummary(null);

    try {
      const leanProjectPayload = buildLeanAiEditProjectPayload(
        project,
        postConfig
      );
      const response = await fetch("/api/youstory/ai-edit", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction: aiEditPrompt,
          currentProject: leanProjectPayload,
        }),
      });

      const result = await parseApiJsonResponse(response);
      if (!response.ok || !result.success) {
        if (!checkResponseForStudioAuthFailure(response.status, result, response.url)) {
          checkResponseForCreditDepletion(response.status, result);
        }
        throw new Error(
          result.error || "Não foi possível aplicar a edição de IA."
        );
      }
      creditDepletedAbortRef.current = false;
      onCreditAlert?.(null);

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
    let blob = await resolveProjectVideoBlob(
      assembledVideoBlob,
      project.compiledVideoUrl
    );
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
          const thumbJson = await parseApiJsonResponse(thumbResp);
          if (thumbResp.ok && thumbJson.imageUrl) {
            effectiveThumbUrl = thumbJson.imageUrl;
            thumbWasJustGenerated = true;
            onUpdateThumbnailUrl?.(thumbJson.imageUrl);
          }
        } catch {}
      }

      // 2. Obtain the final video Blob (if the 3D thumbnail was just generated now and wasn't in the recorded video yet, re-record with the new cover!)
      let blob = thumbWasJustGenerated
        ? null
        : await resolveProjectVideoBlob(
            assembledVideoBlob,
            project.compiledVideoUrl
          );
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
      let blob = await resolveProjectVideoBlob(
        assembledVideoBlob,
        project.compiledVideoUrl
      );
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

              <button
                type="button"
                onClick={handleApplyAgent7Finishing}
                disabled={isAssemblingWebm || buildingFullMedia}
                title="Regrava o vídeo a 30 FPS usando os takes e vozes já prontos (Sem gastar créditos)"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-emerald-300 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5 text-emerald-300" />
                <span>
                  {isAssemblingWebm
                    ? "Regravando a 30 FPS..."
                    : "Regravar Fluido (30 FPS · € 0,00)"}
                </span>
              </button>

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
                  <span ref={assemblyOverlayTextRef}>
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

                      <button
                        type="button"
                        onClick={() => triggerUploadVideoForTake(activeTakeIndex)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-sky-200 bg-sky-950/90 hover:bg-sky-900 border border-sky-400/60 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-sky-400" />
                        <span>📤 Upload Meu Vídeo (MP4/WebM · € 0,00)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => triggerUploadImageForTake(activeTakeIndex)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-amber-200 bg-amber-950/80 hover:bg-amber-900/80 border border-amber-400/60 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                        <span>🖼️ Upload Minha Imagem (Storyboard · € 0,00)</span>
                      </button>
                    </div>
                  </div>
                )}
            </div>
            <audio ref={audioRef} className="hidden" />
            {/* Hidden file inputs for custom video/image uploads on the assembly line (€ 0,00) */}
            <input
              ref={uploadSingleVideoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/*"
              onChange={handleSingleTakeVideoUploadChange}
              className="hidden"
            />
            <input
              ref={uploadBatchVideosInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/*"
              multiple
              onChange={handleBatchTakesVideoUploadChange}
              className="hidden"
            />
            <input
              ref={uploadSingleImageInputRef}
              type="file"
              accept="image/*"
              onChange={handleSingleTakeImageUploadChange}
              className="hidden"
            />
            <input
              ref={uploadBatchImagesInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleBatchTakesImageUploadChange}
              className="hidden"
            />
            <input
              ref={uploadThumbnailImageInputRef}
              type="file"
              accept="image/*"
              onChange={handleThumbnailImageUploadChange}
              className="hidden"
            />
            <input
              ref={uploadCustomMusicInputRef}
              type="file"
              accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/x-m4a,audio/*"
              onChange={handleCustomMusicUploadChange}
              className="hidden"
            />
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
                      ? "MP4 Ativo"
                      : `Gerar MP4 (${resolveOptimalVeoDurationSeconds(
                          currentTake.fala_ptbr,
                          veoDurationMode
                        )}s)`}
                  </span>
                </button>
              </div>

              {/* Zero-Credit Manual Video & Image Upload Controls for Current Take */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => triggerUploadVideoForTake(activeTakeIndex)}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-bold text-sky-200 bg-sky-950/70 hover:bg-sky-900/80 border border-sky-400/50 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                  title="Carregar um vídeo MP4/WebM do seu computador para este Take sem gastar créditos"
                >
                  <Upload className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>
                    {currentTake.veoVideoUrl
                      ? `Trocar Vídeo Take 0${currentTake.numero_take} (€0,00)`
                      : `📤 Upload Vídeo Take 0${currentTake.numero_take} (€0,00)`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => triggerUploadImageForTake(activeTakeIndex)}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold text-amber-200 bg-slate-900/90 hover:bg-slate-800 border border-amber-400/35 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                  title="Carregar uma imagem do seu computador para este Take sem gastar créditos"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>🖼️ Upload Imagem (€0,00)</span>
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
            {resumeAfterAuthPending &&
              !buildingFullMedia &&
              !isAssemblingWebm && (
                <button
                  type="button"
                  data-testid="resume-interrupted-batch-btn"
                  onClick={() =>
                    handleBuildCompleteVideoForReview(
                      resumeAfterAuthPending.mode
                    )
                  }
                  className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  Retomar Produção (Take 0
                  {resumeAfterAuthPending.interruptedTake})
                </button>
              )}
          </div>
        )}

        {customUploadNotice && (
          <div className="px-5 py-2.5 bg-emerald-950/70 border-t border-emerald-500/40 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{customUploadNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setCustomUploadNotice(null)}
              className="text-[11px] text-emerald-300 hover:text-white cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Zero-Credit Assembly Line Upload Bar (Upload Custom Videos or Storyboard Images + Apply 30 FPS Studio Finishing) */}
        <div className="px-5 py-3 bg-slate-950/90 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-sky-400" />
              <span>Linha de Montagem Manual (€ 0,00 · Sem Gastar Créditos):</span>
            </span>

            <button
              type="button"
              onClick={() => triggerUploadVideoForTake(activeTakeIndex)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-sky-200 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 rounded-xl transition-all duration-150 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-sky-400" />
              <span>📤 Subir Vídeo (Take 0{currentTake.numero_take})</span>
            </button>

            <button
              type="button"
              onClick={triggerUploadBatchVideos}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 rounded-xl transition-all duration-150 cursor-pointer"
              title="Selecione vários vídeos MP4/WebM de uma vez e o estúdio preenche os Takes 01, 02, 03... automaticamente"
            >
              <Film className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                📂 Subir Vídeos em Lote (01..0{project.takes.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => triggerUploadImageForTake(activeTakeIndex)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 rounded-xl transition-all duration-150 cursor-pointer"
              title="Subir uma imagem estática para este Take (modo Storyboard animado com câmara 3D a € 0,00)"
            >
              <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
              <span>🖼️ Subir Imagem (Take 0{currentTake.numero_take})</span>
            </button>

            <button
              type="button"
              onClick={triggerUploadBatchImages}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-amber-100 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 rounded-xl transition-all duration-150 cursor-pointer"
              title="Selecione várias imagens (.png, .jpg, .webp) de uma vez para preencher o Storyboard completo (Takes 01..0N) sem gastar créditos"
            >
              <ImageIcon className="w-3.5 h-3.5 text-amber-300" />
              <span>
                🗂️ Subir Imagens em Lote · Storyboard (01..0{project.takes.length})
              </span>
            </button>

            <button
              type="button"
              onClick={triggerUploadThumbnailImage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/90 hover:bg-slate-700 border border-white/[0.12] rounded-xl transition-all duration-150 cursor-pointer"
              title="Subir uma imagem personalizada para a Capa (Thumbnail) do vídeo (€ 0,00)"
            >
              <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
              <span>🖼️ Subir Capa</span>
            </button>

            <button
              type="button"
              onClick={triggerUploadCustomMusic}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-fuchsia-200 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-400/45 rounded-xl transition-all duration-150 cursor-pointer"
              title="Subir uma música real (.MP3 / .WAV) do seu computador para tocar como trilha sonora de fundo do episódio (€ 0,00)"
            >
              <Volume2 className="w-3.5 h-3.5 text-fuchsia-300" />
              <span>
                {postConfig.customBgMusicName
                  ? `🎵 ${postConfig.customBgMusicName.slice(0, 18)}...`
                  : "🎵 Subir Música Real (.MP3/.WAV)"}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={preferVeoNativeAudio ? "veo_native" : "wav_multivoice"}
              onChange={(e) =>
                setPreferVeoNativeAudio(e.target.value === "veo_native")
              }
              className="px-2.5 py-1.5 text-[11px] bg-slate-900 border border-white/[0.1] rounded-xl text-slate-200 focus:outline-none focus:border-amber-400 cursor-pointer"
              title="Escolha se o vídeo final usa a voz original que já vem nos vídeos enviados ou a locução PT-BR do estúdio"
            >
              <option value="veo_native">
                🔊 Manter Áudio/Voz Original do Vídeo Enviado (€ 0,00)
              </option>
              <option value="wav_multivoice">
                🎙️ Usar Locução PT-BR do Estúdio nos Takes
              </option>
            </select>

            <button
              type="button"
              onClick={handleApplyAgent7Finishing}
              disabled={isAssemblingWebm || buildingFullMedia}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl shadow-sm transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
            >
              {isAssemblingWebm ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>
                {isAssemblingWebm
                  ? `Editando (${assemblyProgressPct}%)...`
                  : "⚡ Editar & Aplicar Acabamento (30 FPS · € 0,00)"}
              </span>
            </button>
          </div>
        </div>

        {/* Horizontal Timeline of Takes */}
        <div className="px-5 py-3.5 bg-slate-900/90 border-t border-white/[0.08] flex items-center gap-2.5 overflow-x-auto">
          {project.takes.map((take, idx) => {
            const isCurrent = idx === activeTakeIndex;
            return (
              <div
                key={take.numero_take}
                onClick={() => {
                  setIsPlaying(false);
                  setTakeProgress(0);
                  onSelectTake(idx);
                }}
                className={`min-w-[215px] text-left p-3 rounded-xl border transition-all duration-150 shrink-0 cursor-pointer ${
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
                      ? "IMG OK"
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
                <div className="mt-2 pt-1.5 border-t border-white/[0.06] flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        triggerUploadVideoForTake(idx);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-sky-300 bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/35 cursor-pointer"
                      title="Subir vídeo MP4/WebM para este Take (€ 0,00)"
                    >
                      <Upload className="w-2.5 h-2.5" />
                      <span>{take.veoVideoUrl ? "MP4" : "+MP4"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        triggerUploadImageForTake(idx);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-amber-300 bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 cursor-pointer"
                      title="Subir imagem de Storyboard para este Take (€ 0,00)"
                    >
                      <ImageIcon className="w-2.5 h-2.5" />
                      <span>{take.sceneImageUrl ? "Imagem" : "+Imagem"}</span>
                    </button>
                  </div>

                  {(take.veoVideoUrl || take.sceneImageUrl) && (
                    <span className="text-[10px] font-mono text-emerald-400">
                      ✓ Pronto
                    </span>
                  )}
                </div>
              </div>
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
              <span ref={assemblyBottomTextRef}>
                {buildStepText ||
                  "Unindo takes em movimento + áudio + acabamento..."}
              </span>
              <span ref={assemblyBottomPctRef}>{assemblyProgressPct}%</span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                ref={assemblyBottomBarRef}
                className="h-full bg-amber-400"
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
                Trilha Sonora em Música Real (Acústica / MP3):
              </label>
              <div className="flex items-center gap-2">
                {postConfig.bgMusicMood !== "none" && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        playLiveMusicThemeSample(
                          project.id,
                          project.tema,
                          postConfig.bgMusicMood,
                          postConfig.variationSeed || 1,
                          postConfig.customBgMusicUrl,
                          postConfig.bgMusicVolume ?? 1.0
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                      title="Ouvir amostra imediata da trilha em música real selecionada"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Ouvir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => stopLiveMusicThemeSample()}
                      className="text-[10px] text-slate-400 hover:text-rose-300 cursor-pointer"
                      title="Parar prévia da música"
                    >
                      Parar
                    </button>
                  </>
                )}
              </div>
            </div>
            <select
              value={postConfig.bgMusicMood}
              onChange={(e) => {
                const nextMood = e.target.value as any;
                setPostConfig((p) => ({
                  ...p,
                  bgMusicMood: nextMood,
                }));
                if (nextMood === "custom_uploaded_mp3" && !postConfig.customBgMusicUrl) {
                  triggerUploadCustomMusic();
                  return;
                }
                if (nextMood !== "none") {
                  playLiveMusicThemeSample(
                    project.id,
                    project.tema,
                    nextMood,
                    postConfig.variationSeed || 1,
                    postConfig.customBgMusicUrl,
                    postConfig.bgMusicVolume ?? 1.0
                  );
                } else {
                  stopLiveMusicThemeSample();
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

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={triggerUploadCustomMusic}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-fuchsia-200 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-400/40 cursor-pointer"
                title="Carregar um ficheiro MP3 ou WAV do seu computador para usar como trilha sonora real"
              >
                <Upload className="w-3 h-3 text-fuchsia-300" />
                <span>
                  {postConfig.customBgMusicName
                    ? `🎵 ${postConfig.customBgMusicName.slice(0, 20)}`
                    : "🎵 Subir Meu MP3/WAV (€ 0,00)"}
                </span>
              </button>

              <select
                value={String(postConfig.bgMusicVolume ?? 1.0)}
                onChange={(e) => {
                  const nextVol = parseFloat(e.target.value) || 1.0;
                  setPostConfig((p) => ({
                    ...p,
                    bgMusicVolume: nextVol,
                  }));
                }}
                className="px-2 py-1 text-[11px] bg-slate-950/90 border border-white/[0.08] rounded-lg text-slate-300 focus:outline-none focus:border-amber-400 cursor-pointer"
                title="Volume da trilha sonora de fundo"
              >
                <option value="0.5">Vol. Música: 50% (Suave)</option>
                <option value="0.8">Vol. Música: 80%</option>
                <option value="1">Vol. Música: 100% (Padrão)</option>
                <option value="1.3">Vol. Música: 130% (Destaque)</option>
                <option value="1.6">Vol. Música: 160% (Forte)</option>
              </select>
            </div>

            {savedCustomMusic.length > 0 && (
              <div className="mt-1.5 flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400 shrink-0">
                  Salvas:
                </span>
                <select
                  value={postConfig.customBgMusicUrl || ""}
                  onChange={(e) => {
                    const chosenUrl = e.target.value;
                    if (!chosenUrl) return;
                    const found = savedCustomMusic.find(
                      (m) => m.dataUrl === chosenUrl
                    );
                    if (found) {
                      setPostConfig((p) => ({
                        ...p,
                        bgMusicMood: "custom_uploaded_mp3",
                        customBgMusicUrl: found.dataUrl,
                        customBgMusicName: found.name,
                      }));
                      playLiveMusicThemeSample(
                        project.id,
                        project.tema,
                        "custom_uploaded_mp3",
                        postConfig.variationSeed || 1,
                        found.dataUrl,
                        postConfig.bgMusicVolume ?? 1.0
                      );
                    }
                  }}
                  className="w-full px-2 py-1 text-[10px] bg-slate-950/80 border border-fuchsia-400/30 rounded-lg text-fuchsia-200 focus:outline-none cursor-pointer"
                >
                  <option value="">Escolher música MP3 salva...</option>
                  {savedCustomMusic.map((item) => (
                    <option key={item.id} value={item.dataUrl}>
                      🎵 {item.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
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
            <div className="flex items-center justify-between mb-1">
              <label className="block text-slate-400">
                Transição Visual + Som entre Takes (8 Opções):
              </label>
              <button
                type="button"
                onClick={() =>
                  playLiveTransitionSfxSample(
                    postConfig.transitionStyle || "page_turn"
                  )
                }
                className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/10 border border-amber-500/25 transition-colors cursor-pointer"
                title="Ouvir prévia do som desta transição entre takes"
              >
                <Volume2 className="w-3 h-3" />
                Ouvir Efeito
              </button>
            </div>
            <select
              value={postConfig.transitionStyle || "page_turn"}
              onChange={(e) => {
                const val = e.target.value as any;
                setPostConfig((p) => ({
                  ...p,
                  transitionStyle: val,
                }));
                if (soundEffectsEnabled) {
                  playLiveTransitionSfxSample(val);
                }
              }}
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

        {/* Acabamento Broadcast & Identidade Oficial do Canal (Logo Mundo Encantado + Camadas 3D de Estúdio) */}
        <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-amber-500/20 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <img
                src={OFFICIAL_CHANNEL_LOGO_URL}
                alt="Logo Mundo Encantado"
                className="w-8 h-8 rounded-full object-cover ring-2 ring-amber-400/80 shadow-md shrink-0"
              />
              <div>
                <div className="text-xs font-bold text-amber-300">
                  Acabamento de Estúdio & Marca d'Água Oficial ("Mundo Encantado")
                </div>
                <div className="text-[11px] text-slate-400">
                  Logo oficial no vídeo, iluminação volumétrica 3D, tarja de personagens, Card 3D Like/Inscrever-se e Auto-Ducking
                </div>
              </div>
            </div>

            <div className="w-full sm:w-auto min-w-[260px]">
              <select
                value={postConfig.watermarkPosition || "top_right"}
                onChange={(e) =>
                  setPostConfig((p) => ({
                    ...p,
                    watermarkPosition: e.target.value as any,
                  }))
                }
                className="w-full px-3 py-1.5 text-xs bg-slate-900 border border-amber-400/30 rounded-xl text-slate-100 focus:outline-none focus:border-amber-400"
              >
                {WATERMARK_POSITION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-[11px]">
            <button
              type="button"
              onClick={() =>
                setPostConfig((p) => ({
                  ...p,
                  cinematicGodRays: !(p.cinematicGodRays ?? true),
                }))
              }
              className={`px-2.5 py-2 rounded-xl border font-semibold transition-all cursor-pointer text-center ${
                postConfig.cinematicGodRays ?? true
                  ? "bg-amber-500/15 border-amber-400/70 text-amber-200"
                  : "bg-slate-900/80 border-white/[0.07] text-slate-400"
              }`}
            >
              {postConfig.cinematicGodRays ?? true
                ? "☀️ Luz Solar 3D & Vinheta: ON"
                : "Luz Solar 3D: OFF"}
            </button>

            <button
              type="button"
              onClick={() =>
                setPostConfig((p) => ({
                  ...p,
                  characterLowerThird: !(p.characterLowerThird ?? true),
                }))
              }
              className={`px-2.5 py-2 rounded-xl border font-semibold transition-all cursor-pointer text-center ${
                postConfig.characterLowerThird ?? true
                  ? "bg-amber-500/15 border-amber-400/70 text-amber-200"
                  : "bg-slate-900/80 border-white/[0.07] text-slate-400"
              }`}
            >
              {postConfig.characterLowerThird ?? true
                ? "📜 Tarja de Personagem: ON"
                : "Tarja de Personagem: OFF"}
            </button>

            <button
              type="button"
              onClick={() =>
                setPostConfig((p) => ({
                  ...p,
                  animatedCtaCard: !(p.animatedCtaCard ?? true),
                }))
              }
              className={`px-2.5 py-2 rounded-xl border font-semibold transition-all cursor-pointer text-center ${
                postConfig.animatedCtaCard ?? true
                  ? "bg-amber-500/15 border-amber-400/70 text-amber-200"
                  : "bg-slate-900/80 border-white/[0.07] text-slate-400"
              }`}
            >
              {postConfig.animatedCtaCard ?? true
                ? "🔔 Card 3D Like/Inscrever: ON"
                : "Card 3D Final: OFF"}
            </button>

            <button
              type="button"
              onClick={() =>
                setPostConfig((p) => ({
                  ...p,
                  retentionProgressBar: !(p.retentionProgressBar ?? true),
                }))
              }
              className={`px-2.5 py-2 rounded-xl border font-semibold transition-all cursor-pointer text-center ${
                postConfig.retentionProgressBar ?? true
                  ? "bg-amber-500/15 border-amber-400/70 text-amber-200"
                  : "bg-slate-900/80 border-white/[0.07] text-slate-400"
              }`}
            >
              {postConfig.retentionProgressBar ?? true
                ? "⭐ Barra de Retenção: ON"
                : "Barra de Retenção: OFF"}
            </button>

            <button
              type="button"
              onClick={() =>
                setPostConfig((p) => ({
                  ...p,
                  autoMusicDucking: !(p.autoMusicDucking ?? true),
                }))
              }
              className={`px-2.5 py-2 rounded-xl border font-semibold transition-all cursor-pointer text-center ${
                postConfig.autoMusicDucking ?? true
                  ? "bg-emerald-500/15 border-emerald-400/70 text-emerald-200"
                  : "bg-slate-900/80 border-white/[0.07] text-slate-400"
              }`}
            >
              {postConfig.autoMusicDucking ?? true
                ? "🎚️ Auto-Ducking Voz/Música: ON"
                : "Auto-Ducking: OFF"}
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
