import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Copy,
  Check,
  Download,
  Loader2,
  Wand2,
  Youtube,
  Image as ImageIcon,
  LogOut,
  Lock,
  Trash2,
  Settings,
  Upload,
  CheckCircle2,
  RefreshCw,
  Sliders,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import {
  DEFAULT_POST_PRODUCTION,
  FlowTake,
  INITIAL_YOUSTORY_PROJECTS,
  MASCOTE_OFICIAL_PROMPT,
  ModelNumber,
  OFFICIAL_CHANNEL_LOGO_URL,
  PIXAR_THUMBNAILS,
  PostProductionConfig,
  YouStoryProduction,
} from "./data/initialProjects";
import {
  CreditSmartMode,
  ProductionGuardState,
  VideoPreviewPlayer,
} from "./components/VideoPreviewPlayer";
import {
  StudioAuthActionResult,
  StudioLoginScreen,
} from "./components/StudioLoginScreen";
import { StudioSettingsModal } from "./components/StudioSettingsModal";
import { ModelConfigModal } from "./components/ModelConfigModal";
import { ApiCreditBalanceBadge } from "./components/ApiCreditBalanceBadge";
import { FreeCloudQuotaBadge } from "./components/FreeCloudQuotaBadge";
import {
  AnimationVisualStyle,
  CustomModelConfig,
  DEFAULT_MODELS_CONFIG,
  loadCustomModelsConfig,
  ModelSpeechStyle,
  saveCustomModelsConfig,
  SPEECH_STYLE_OPTIONS,
  VISUAL_STYLE_OPTIONS,
} from "./services/modelConfigStorage";
import {
  extractYouTubeVideoId,
  fetchConnectedYouTubeChannel,
  googleYouTubeSignIn,
  initYouTubeAuth,
  logoutYouTube,
  updatePublishedVideoSeoOnYouTube,
  uploadCustomThumbnailToYouTube,
  YouTubeChannelInfo,
} from "./services/youtubeAuth";
import {
  flushScheduledProjectsToDB,
  loadSavedProjectsFromDB,
  ProjectPersistenceResult,
  scheduleSaveProjectsToDB,
  STUDIO_STORAGE_ERROR_EVENT,
} from "./services/projectStorage";
import {
  isCreditDepletionError,
  isRealRenderedThumbnail,
  parseApiJsonResponse,
  revokeObjectUrlSafe,
  STUDIO_SESSION_EXPIRED_EVENT,
  StudioSessionExpiredDetail,
} from "./services/mediaBlobUtils";
import {
  loadDiscordWebhookConfig,
  saveDiscordWebhookConfig,
} from "./services/discordWebhook";

type ActiveBlockTab =
  | "bloco2_roteiro"
  | "bloco1_personagens"
  | "bloco3_locucao"
  | "bloco4_seo"
  | "bloco5_thumbnail"
  | "json_oficial";

const VOICE_OPTIONS = [
  { id: "Puck", label: "Puck — Infantil / Mascote Alegre (PT-BR)" },
  { id: "Zephyr", label: "Zephyr — Infantil / Personagem Jovem (PT-BR)" },
  { id: "Kore", label: "Kore — Narradora Acolhedora & Doce (PT-BR)" },
  { id: "Charon", label: "Charon — Voz Serena & Paterna (PT-BR)" },
  { id: "Fenrir", label: "Fenrir — Aventura & Heróis Bíblicos (PT-BR)" },
];

function buildStoryPlaceholderThumbnail(
  tema: string,
  proporcao: "16:9" | "9:16"
): string {
  const w = proporcao === "9:16" ? 720 : 1280;
  const h = proporcao === "9:16" ? 1280 : 720;
  const safeTitle = (tema || "Mundo Encantado")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0f172a"/>
        <stop offset="50%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#020617"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#bg)"/>
    <circle cx="${w / 2}" cy="${h * 0.38}" r="${Math.min(w, h) * 0.22}" fill="#f59e0b" fill-opacity="0.15"/>
    <text x="50%" y="32%" text-anchor="middle" fill="#fbbf24" font-family="sans-serif" font-weight="900" font-size="${
      proporcao === "9:16" ? 46 : 54
    }">MUNDO ENCANTADO</text>
    <text x="50%" y="50%" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-weight="700" font-size="${
      proporcao === "9:16" ? 28 : 32
    }">${safeTitle.slice(0, 42)}</text>
    <text x="50%" y="56%" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-weight="600" font-size="${
      proporcao === "9:16" ? 24 : 28
    }">${safeTitle.slice(42, 85)}</text>
    <text x="50%" y="72%" text-anchor="middle" fill="#34d399" font-family="monospace" font-weight="700" font-size="22">Renderizando Capa 3D Pixar Exclusiva...</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export default function App() {
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [hasAuthenticatedOnce, setHasAuthenticatedOnce] =
    useState<boolean>(false);
  const [sessionExpiredOverlay, setSessionExpiredOverlay] =
    useState<boolean>(false);
  const [studioShieldConfigured, setStudioShieldConfigured] =
    useState<boolean>(true);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [authErrorMsg, setAuthErrorMsg] = useState<string | null>(null);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState<boolean>(false);
  const [isLockingStudio, setIsLockingStudio] = useState<boolean>(false);
  const [manualLockActive, setManualLockActive] = useState<boolean>(false);
  const [lockConfirmModalOpen, setLockConfirmModalOpen] =
    useState<boolean>(false);
  const [storageWarningMsg, setStorageWarningMsg] = useState<string | null>(
    null
  );
  const [playerGuardState, setPlayerGuardState] =
    useState<ProductionGuardState>({
      isBusy: false,
      busyLabel: null,
      hasInMemoryCompiledBlob: false,
    });
  const lockInFlightRef = useRef<boolean>(false);

  const [projects, setProjects] = useState<YouStoryProduction[]>(
    INITIAL_YOUSTORY_PROJECTS
  );
  const [dbLoaded, setDbLoaded] = useState<boolean>(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    INITIAL_YOUSTORY_PROJECTS[0].id
  );
  const [activeTab, setActiveTab] = useState<ActiveBlockTab>("bloco2_roteiro");
  const [activeTakeIndex, setActiveTakeIndex] = useState<number>(0);
  const [creditMode, setCreditMode] = useState<CreditSmartMode>(() => {
    try {
      const saved = localStorage.getItem("youstory_credit_mode");
      if (
        saved === "storyboard_3d" ||
        saved === "smart_hybrid" ||
        saved === "veo_full"
      ) {
        return saved;
      }
    } catch {}
    return "storyboard_3d";
  });
  const [autoMultiVoice, setAutoMultiVoice] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("youstory_auto_multivoice");
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // YouTube OAuth Connection State
  const [youtubeToken, setYoutubeToken] = useState<string | null>(null);
  const [channelInfo, setChannelInfo] = useState<YouTubeChannelInfo | null>(
    null
  );
  const [isConnectingYouTube, setIsConnectingYouTube] =
    useState<boolean>(false);

  // Generator Inputs
  const [selectedModelo, setSelectedModelo] = useState<ModelNumber>(5);
  const [temaInput, setTemaInput] = useState<string>("");
  const [estiloNarracao, setEstiloNarracao] = useState<
    ModelSpeechStyle | "auto_modelo"
  >("auto_modelo");
  const [estiloVisual, setEstiloVisual] =
    useState<AnimationVisualStyle>("disney_pixar_3d");
  const [youtubeReferenceUrl, setYoutubeReferenceUrl] = useState<string>("");
  const [isAnalyzingYoutubeRef, setIsAnalyzingYoutubeRef] =
    useState<boolean>(false);
  const [youtubeRefAnalysis, setYoutubeRefAnalysis] = useState<{
    videoId: string;
    url: string;
    title: string;
    authorName: string;
    thumbnailUrl: string;
    isShorts: boolean;
    tema_sugerido_ptbr: string;
    resumo_adaptacao_historia_ptbr?: string;
    estilo_narracao_sugerido: ModelSpeechStyle;
    modelo_sugerido: number;
    proporcao_sugerida: string;
    takes_sugeridos?: number;
    formula_viral_resumo: string;
    instrucao_clonagem_estilo: string;
  } | null>(null);
  const [ytCustomProporcao, setYtCustomProporcao] = useState<"9:16" | "16:9">(
    "9:16"
  );
  const [ytCustomTakesCount, setYtCustomTakesCount] = useState<number>(6);
  const [ytAdaptationNotes, setYtAdaptationNotes] = useState<string>("");
  const [modoVozModelo1, setModoVozModelo1] = useState<string>(
    "Modo C (100% Diálogo)"
  );
  const [opcaoModelo5, setOpcaoModelo5] = useState<string>(
    "Opção 2 (Em Primeira Pessoa / Lip-Sync)"
  );
  const [selectedVoice, setSelectedVoice] = useState<string>("Puck");

  // Agent 1 Viral Idea Finder State
  const [viralIdeas, setViralIdeas] = useState<
    Array<{
      tema: string;
      gancho_curioso: string;
      personagem_principal: string;
      potencial_viral: string;
    }>
  >([]);
  const [seenIdeaThemes, setSeenIdeaThemes] = useState<string[]>([]);
  const [isLoadingIdeas, setIsLoadingIdeas] = useState<boolean>(false);

  const [autoGenerateThumbnail, setAutoGenerateThumbnail] = useState<boolean>(
    () => {
      try {
        return localStorage.getItem("youstory_auto_thumb") === "true";
      } catch {
        return false;
      }
    }
  );
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [showModelConfigModal, setShowModelConfigModal] =
    useState<boolean>(false);
  const [modelsConfig, setModelsConfig] = useState<
    Record<ModelNumber, CustomModelConfig>
  >(() => loadCustomModelsConfig());
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState<string>(
    () => loadDiscordWebhookConfig().webhookUrl
  );
  const [autoSendDiscord, setAutoSendDiscord] = useState<boolean>(
    () => loadDiscordWebhookConfig().autoSendOnVideoReady
  );

  // Autonomous Pipeline State
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [activeAgentIndex, setActiveAgentIndex] = useState<number>(0);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isRenderingThumb, setIsRenderingThumb] = useState<boolean>(false);
  const [isBoostingSeo, setIsBoostingSeo] = useState<boolean>(false);
  const [isUpdatingYoutubeSeo, setIsUpdatingYoutubeSeo] =
    useState<boolean>(false);
  const [seoYoutubeStatus, setSeoYoutubeStatus] = useState<string | null>(null);
  const [isUploadingThumbOnly, setIsUploadingThumbOnly] =
    useState<boolean>(false);
  const [thumbUploadStatus, setThumbUploadStatus] = useState<string | null>(
    null
  );
  const [creditAlertMsg, setCreditAlertMsg] = useState<string | null>(null);
  const [showCreditAlertBanner, setShowCreditAlertBanner] =
    useState<boolean>(true);

  const inspectResultForCreditAlert = (status: number, result: any) => {
    const errText = String(result?.error || "");
    if (isCreditDepletionError(status, result)) {
      setCreditAlertMsg(
        errText ||
          "⚠️ Saldo de Créditos da API Google Gemini esgotado (Erro 402/429). Recarregue os créditos em aistudio.google.com/billing ou adicione novas chaves no Vercel."
      );
      setShowCreditAlertBanner(true);
    }
  };

  // Load saved productions (including generated Veo MP4s, 3D scenes & WAVs) from IndexedDB on startup
  useEffect(() => {
    let mounted = true;
    loadSavedProjectsFromDB().then((saved) => {
      if (!mounted) return;
      if (saved !== null) {
        setProjects(saved);
        setSelectedProjectId(saved[0]?.id || "");
      }
      setDbLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const projectsRef = useRef<YouStoryProduction[]>(projects);
  const dbLoadedRef = useRef<boolean>(dbLoaded);
  const hasAuthenticatedOnceRef = useRef<boolean>(hasAuthenticatedOnce);

  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  useEffect(() => {
    dbLoadedRef.current = dbLoaded;
  }, [dbLoaded]);

  useEffect(() => {
    hasAuthenticatedOnceRef.current = hasAuthenticatedOnce;
  }, [hasAuthenticatedOnce]);

  // Listen for background IndexedDB quota/abort failures so they are never silently ignored
  useEffect(() => {
    const handleStorageError = (evt: Event) => {
      const detail = (evt as CustomEvent<ProjectPersistenceResult>).detail;
      if (!detail || detail.ok) return;
      setStorageWarningMsg(
        detail.quotaExceeded
          ? "⚠️ Limite de armazenamento local (IndexedDB) atingido: os recursos gerados permanecem preservados em memória nesta aba. Exporte o vídeo .WebM ou liberte espaço antes de fechar o navegador."
          : `⚠️ Falha ao gravar no IndexedDB (${
              detail.error || "transação interrompida"
            }). Os seus projetos permanecem preservados em memória nesta aba.`
      );
    };
    window.addEventListener(STUDIO_STORAGE_ERROR_EVENT, handleStorageError);
    return () => {
      window.removeEventListener(
        STUDIO_STORAGE_ERROR_EVENT,
        handleStorageError
      );
    };
  }, []);

  // Serialized asynchronous IndexedDB flush (verifies tx.oncomplete / tx.onabort / QuotaExceededError)
  const persistProjectsNow =
    useCallback(async (): Promise<ProjectPersistenceResult> => {
      if (!dbLoadedRef.current) {
        return {
          ok: false,
          quotaExceeded: false,
          aborted: false,
          transientBlobProjectIds: [],
          error: "IndexedDB ainda em carregamento inicial.",
        };
      }
      const res = await flushScheduledProjectsToDB(projectsRef.current);
      if (res.ok) {
        setStorageWarningMsg(null);
      }
      return res;
    }, []);

  // Remove legacy insecure localStorage keys and verify real server session on startup
  useEffect(() => {
    try {
      localStorage.removeItem("youstory_studio_password");
      localStorage.removeItem("youstory_studio_unlocked");
    } catch {}

    let active = true;
    (async () => {
      try {
        const resp = await fetch("/api/auth/session", {
          method: "GET",
          credentials: "same-origin",
        });
        const data = await resp.json().catch(() => ({}));
        if (!active) return;

        if (resp.status === 503 || data?.configured === false) {
          setStudioShieldConfigured(false);
          setIsAuthenticated(false);
          setAuthErrorMsg(
            data?.error ||
              "Studio Shield não configurado no servidor (STUDIO_ADMIN_PASSWORD_HASH / STUDIO_SESSION_SECRET)."
          );
          return;
        }

        setStudioShieldConfigured(true);
        if (resp.ok && data?.authenticated === true) {
          setIsAuthenticated(true);
          setHasAuthenticatedOnce(true);
          setSessionExpiredOverlay(false);
          setSessionExpiresAt(
            typeof data.expiresAt === "number" ? data.expiresAt : null
          );
          setAuthErrorMsg(null);
        } else {
          setIsAuthenticated(false);
          setSessionExpiresAt(null);
        }
      } catch {
        if (!active) return;
        setIsAuthenticated(false);
        setAuthErrorMsg(
          "Não foi possível verificar a sessão no servidor. Tente novamente."
        );
      } finally {
        if (active) setAuthChecking(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Listen for 401/503 auth failures from protected /api/youstory/* routes and show non-destructive overlay
  useEffect(() => {
    const handleSessionExpiredEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<StudioSessionExpiredDetail>).detail;
      void persistProjectsNow();

      if (detail?.code === "STUDIO_SHIELD_MISCONFIGURED") {
        setStudioShieldConfigured(false);
      }
      setIsAuthenticated(false);
      setSessionExpiresAt(null);
      setAuthErrorMsg(
        detail?.message ||
          "A sua sessão do estúdio expirou. Introduza a senha de administrador para continuar."
      );
      if (hasAuthenticatedOnceRef.current) {
        setManualLockActive(false);
        setSessionExpiredOverlay(true);
      }
    };

    window.addEventListener(
      STUDIO_SESSION_EXPIRED_EVENT,
      handleSessionExpiredEvent
    );
    return () => {
      window.removeEventListener(
        STUDIO_SESSION_EXPIRED_EVENT,
        handleSessionExpiredEvent
      );
    };
  }, [persistProjectsNow]);

  // Automatically persist all projects & media to IndexedDB with 650ms debounce to avoid UI lag while typing
  useEffect(() => {
    if (!dbLoaded) return;
    scheduleSaveProjectsToDB(projects, 650);
  }, [projects, dbLoaded]);

  useEffect(() => {
    const unsubscribe = initYouTubeAuth(
      async (_user, token) => {
        setYoutubeToken(token);
        const ch = await fetchConnectedYouTubeChannel(token);
        if (ch) setChannelInfo(ch);
      },
      () => {
        setYoutubeToken(null);
        setChannelInfo(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handlePasswordLogin = async (
    password: string
  ): Promise<StudioAuthActionResult> => {
    setIsSubmittingAuth(true);
    setAuthErrorMsg(null);
    try {
      const resp = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await resp.json().catch(() => ({}));

      if (resp.status === 503 || data?.configured === false) {
        setStudioShieldConfigured(false);
        const msg =
          data?.error ||
          "Studio Shield não configurado no servidor. Defina STUDIO_ADMIN_PASSWORD_HASH e STUDIO_SESSION_SECRET.";
        setAuthErrorMsg(msg);
        return { ok: false, error: msg };
      }

      if (!resp.ok || !data?.authenticated) {
        const msg =
          data?.error ||
          "Senha de acesso incorreta. Verifique e tente novamente.";
        setAuthErrorMsg(msg);
        return { ok: false, error: msg };
      }

      setStudioShieldConfigured(true);
      setIsAuthenticated(true);
      setHasAuthenticatedOnce(true);
      setManualLockActive(false);
      setSessionExpiredOverlay(false);
      setSessionExpiresAt(
        typeof data.expiresAt === "number" ? data.expiresAt : null
      );
      setAuthErrorMsg(null);
      return { ok: true };
    } catch {
      const msg = "Falha de comunicação com o servidor ao validar a senha.";
      setAuthErrorMsg(msg);
      return { ok: false, error: msg };
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const activeStudioOperationLabel: string | null =
    playerGuardState.busyLabel ||
    (isGenerating
      ? "Geração completa de roteiro (Agentes 1 a 6) em andamento"
      : isRenderingThumb
      ? "Renderização de Thumbnail 3D em andamento"
      : isBoostingSeo
      ? "Otimização de Super SEO em andamento"
      : isUpdatingYoutubeSeo
      ? "Atualização de SEO no YouTube em andamento"
      : isUploadingThumbOnly
      ? "Envio de Thumbnail para o YouTube em andamento"
      : isAnalyzingYoutubeRef
      ? "Análise de vídeo de referência do YouTube em andamento"
      : isLoadingIdeas
      ? "Pesquisa de ideias virais (Agente 1) em andamento"
      : null);

  // Executes non-destructive manual lock: flushes IndexedDB, revokes server cookie via POST /api/auth/logout,
  // and locks UI via opaque inert overlay WITHOUT unmounting VideoPreviewPlayer or losing assembledVideoBlob / blob: URLs.
  const executeNonDestructiveManualLock = async () => {
    if (lockInFlightRef.current) return;
    lockInFlightRef.current = true;
    setIsLockingStudio(true);
    setLockConfirmModalOpen(false);

    let logoutFailedMsg: string | null = null;
    try {
      const persistRes = await persistProjectsNow();
      if (!persistRes.ok && dbLoadedRef.current) {
        setStorageWarningMsg(
          persistRes.quotaExceeded
            ? "⚠️ Quota do IndexedDB atingida ao bloquear: projetos e vídeo compilado permanecem preservados em memória nesta aba."
            : `⚠️ Aviso IndexedDB: ${
                persistRes.error || "gravação não confirmada"
              }. Recursos preservados em memória nesta aba.`
        );
      }

      try {
        const logoutResp = await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "same-origin",
        });
        if (!logoutResp.ok) {
          logoutFailedMsg =
            "Aviso: o estúdio foi bloqueado localmente, mas o servidor devolveu um erro ao encerrar o cookie de sessão.";
        }
      } catch {
        logoutFailedMsg =
          "Aviso: estúdio bloqueado localmente, mas não foi possível confirmar o logout no servidor por falha de rede.";
      }
    } finally {
      setIsAuthenticated(false);
      setSessionExpiresAt(null);
      setManualLockActive(true);
      setSessionExpiredOverlay(true);
      setAuthErrorMsg(logoutFailedMsg);
      setShowSettingsModal(false);
      setShowModelConfigModal(false);
      setIsLockingStudio(false);
      lockInFlightRef.current = false;
    }
  };

  const handleLockStudio = async () => {
    if (lockInFlightRef.current || isLockingStudio) return;
    if (activeStudioOperationLabel) {
      setShowSettingsModal(false);
      setLockConfirmModalOpen(true);
      return;
    }
    await executeNonDestructiveManualLock();
  };

  // Connects YouTube OAuth ONLY — never bypasses or unlocks Studio Shield server session
  const handleConnectYouTube = async () => {
    setIsConnectingYouTube(true);
    setGenerationError(null);
    try {
      const res = await googleYouTubeSignIn();
      if (res) {
        setYoutubeToken(res.accessToken);
        const ch = await fetchConnectedYouTubeChannel(res.accessToken);
        if (ch) setChannelInfo(ch);
      }
    } catch (err: any) {
      setGenerationError(
        err.message || "Não foi possível conectar ao canal do YouTube."
      );
    } finally {
      setIsConnectingYouTube(false);
    }
  };

  // Login screen option: validates server password FIRST, then optionally connects YouTube
  const handleLoginAndConnectYouTube = async (
    password: string
  ): Promise<StudioAuthActionResult> => {
    const loginRes = await handlePasswordLogin(password);
    if (!loginRes.ok) {
      return loginRes;
    }
    await handleConnectYouTube();
    return { ok: true };
  };

  const handleDisconnectYouTube = async () => {
    await logoutYouTube();
    setYoutubeToken(null);
    setChannelInfo(null);
  };

  const currentProject =
    projects.find((p) => p.id === selectedProjectId) ||
    projects[0] ||
    INITIAL_YOUSTORY_PROJECTS[0];

  const handleDeleteProject = (projectIdToDelete: string) => {
    setProjects((prev) => {
      const target = prev.find((p) => p.id === projectIdToDelete);
      if (target) {
        revokeObjectUrlSafe(target.compiledVideoUrl);
        revokeObjectUrlSafe(target.thumbnailUrl);
        revokeObjectUrlSafe(target.postProduction?.customBgMusicUrl);
        target.takes.forEach((t) => {
          revokeObjectUrlSafe(t.sceneImageUrl);
          revokeObjectUrlSafe(t.veoVideoUrl);
          revokeObjectUrlSafe(t.audioUrl);
        });
      }
      const remaining = prev.filter((p) => p.id !== projectIdToDelete);
      if (selectedProjectId === projectIdToDelete) {
        setSelectedProjectId(remaining[0]?.id || "");
        setActiveTakeIndex(0);
      }
      return remaining;
    });
    setConfirmDeleteId(null);
  };

  const handleClearTakeMedia = (takeIndex: number) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== currentProject.id) return proj;
        revokeObjectUrlSafe(proj.compiledVideoUrl);
        const updatedTakes = proj.takes.map((t, idx) => {
          if (idx !== takeIndex) return t;
          revokeObjectUrlSafe(t.sceneImageUrl);
          revokeObjectUrlSafe(t.veoVideoUrl);
          revokeObjectUrlSafe(t.audioUrl);
          return {
            ...t,
            sceneImageUrl: undefined,
            veoVideoUrl: undefined,
            audioUrl: undefined,
          };
        });
        return {
          ...proj,
          takes: updatedTakes,
          compiledVideoUrl: undefined,
        };
      })
    );
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleUpdateTakeAudio = (takeIndex: number, audioUrl: string) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== currentProject.id) return proj;
        const updatedTakes = proj.takes.map((t, idx) => {
          if (idx !== takeIndex) return t;
          if (t.audioUrl && t.audioUrl !== audioUrl) {
            revokeObjectUrlSafe(t.audioUrl);
          }
          return { ...t, audioUrl };
        });
        return { ...proj, takes: updatedTakes };
      })
    );
  };

  const handleUpdateTakeImage = (takeIndex: number, sceneImageUrl: string) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== currentProject.id) return proj;
        const updatedTakes = proj.takes.map((t, idx) => {
          if (idx !== takeIndex) return t;
          if (t.sceneImageUrl && t.sceneImageUrl !== sceneImageUrl) {
            revokeObjectUrlSafe(t.sceneImageUrl);
          }
          return { ...t, sceneImageUrl };
        });
        return { ...proj, takes: updatedTakes };
      })
    );
  };

  const handleUpdateTakeVeoVideo = (takeIndex: number, veoVideoUrl: string) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== currentProject.id) return proj;
        const updatedTakes = proj.takes.map((t, idx) => {
          if (idx !== takeIndex) return t;
          if (t.veoVideoUrl && t.veoVideoUrl !== veoVideoUrl) {
            revokeObjectUrlSafe(t.veoVideoUrl);
          }
          return { ...t, veoVideoUrl };
        });
        return { ...proj, takes: updatedTakes };
      })
    );
  };

  // Zero-credit local take speech & prompt editor (auto-syncs PT-BR speech inside prompt_veo_en for Veo 3.1 lip-sync)
  const handleUpdateTakeText = (
    takeIndex: number,
    updates: { fala_ptbr?: string; prompt_veo_en?: string }
  ) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== currentProject.id) return proj;
        const updatedTakes = proj.takes.map((t, idx) => {
          if (idx !== takeIndex) return t;
          const nextFala =
            updates.fala_ptbr !== undefined ? updates.fala_ptbr : t.fala_ptbr;
          let nextPrompt =
            updates.prompt_veo_en !== undefined
              ? updates.prompt_veo_en
              : t.prompt_veo_en;

          if (
            updates.fala_ptbr !== undefined &&
            updates.prompt_veo_en === undefined
          ) {
            const cleanSpeech = nextFala.replace(/"/g, "'");
            const sayingRegex =
              /(saying in Brazilian Portuguese(?:\s*\(PT-BR\))?\s*:\s*)(["“'])([\s\S]*?)(["”'])/i;
            if (sayingRegex.test(nextPrompt)) {
              nextPrompt = nextPrompt.replace(
                sayingRegex,
                `$1"${cleanSpeech}"`
              );
            } else if (t.fala_ptbr && nextPrompt.includes(t.fala_ptbr)) {
              nextPrompt = nextPrompt.replace(t.fala_ptbr, cleanSpeech);
            } else if (t.tipo_audio === "lip_sync") {
              nextPrompt = `${nextPrompt.replace(
                /[.\s]+$/,
                ""
              )}, saying in Brazilian Portuguese (PT-BR): "${cleanSpeech}"`;
            }
          }

          const speechChanged = nextFala !== t.fala_ptbr;
          return {
            ...t,
            fala_ptbr: nextFala,
            prompt_veo_en: nextPrompt,
            audioUrl: speechChanged ? undefined : t.audioUrl,
          };
        });
        return { ...proj, takes: updatedTakes };
      })
    );
  };

  const handleUpdateCompiledVideo = (
    compiledVideoUrl: string,
    postProduction?: PostProductionConfig
  ) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== currentProject.id) return proj;
        if (
          proj.compiledVideoUrl &&
          proj.compiledVideoUrl !== compiledVideoUrl
        ) {
          revokeObjectUrlSafe(proj.compiledVideoUrl);
        }
        return {
          ...proj,
          compiledVideoUrl,
          postProduction: postProduction || proj.postProduction,
          status_revisao: "Vídeo Editado · Pronto p/ Postar",
        };
      })
    );
  };

  const handleApplyAiEditedProject = (
    updatedTakes: Partial<FlowTake>[],
    postConfig: PostProductionConfig
  ) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== currentProject.id) return proj;
        const mergedTakes = proj.takes.map((oldTake, idx) => {
          const found =
            updatedTakes?.find(
              (u) => u.numero_take === oldTake.numero_take
            ) || updatedTakes?.[idx];
          if (!found) return oldTake;
          const speechChanged = found.fala_ptbr !== oldTake.fala_ptbr;
          return {
            ...oldTake,
            personagem_voz: found.personagem_voz || oldTake.personagem_voz,
            tipo_audio: found.tipo_audio || oldTake.tipo_audio,
            prompt_veo_en: found.prompt_veo_en || oldTake.prompt_veo_en,
            fala_ptbr: found.fala_ptbr || oldTake.fala_ptbr,
            audioUrl: speechChanged ? undefined : oldTake.audioUrl,
          };
        });
        return {
          ...proj,
          takes: mergedTakes,
          postProduction: postConfig,
          status_revisao: "Vídeo Editado · Pronto p/ Postar",
        };
      })
    );
  };

  const handleMarkPublished = (youtubeUrl: string) => {
    setProjects((prev) =>
      prev.map((proj) =>
        proj.id === currentProject.id
          ? {
              ...proj,
              status_revisao: "Publicado no YouTube",
              youtubeUrl,
            }
          : proj
      )
    );
  };

  const handleRenderRealThumbnail = async (targetProj?: YouStoryProduction) => {
    const projToRender = targetProj || currentProject;
    if (!projToRender?.thumbnail?.prompt_en) return;
    if (isRenderingThumb) return;
    setIsRenderingThumb(true);
    setGenerationError(null);
    setThumbUploadStatus(null);
    try {
      const response = await fetch("/api/youstory/render-image", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptEn: projToRender.thumbnail.prompt_en,
          aspectRatio:
            projToRender.thumbnail.aspect_ratio || projToRender.proporcao,
          isThumbnail: true,
          coverTitlePtbr: projToRender.thumbnail.titulo_capa_ptbr,
          tema: projToRender.tema,
          animationStyle: estiloVisual,
        }),
      });
      const result = await parseApiJsonResponse(response);
      if (!response.ok || !result.imageUrl) {
        inspectResultForCreditAlert(response.status, result);
        throw new Error(
          result.error || "Não foi possível renderizar a Thumbnail 3D Pixar."
        );
      }
      setCreditAlertMsg(null);
      setProjects((prev) =>
        prev.map((proj) =>
          proj.id === projToRender.id
            ? { ...proj, thumbnailUrl: result.imageUrl }
            : proj
        )
      );
      setThumbUploadStatus(
        "Thumbnail 3D Pixar exclusiva gerada e salva com sucesso!"
      );
    } catch (err: any) {
      const msg = err.message || "Erro ao gerar Thumbnail.";
      inspectResultForCreditAlert(0, { error: msg });
      setGenerationError(msg);
      setThumbUploadStatus(`Erro: ${msg}`);
    } finally {
      setIsRenderingThumb(false);
    }
  };

  // Auto-heal any project that still has the wrong static placeholder thumbnail (e.g. Davi e Golias on a non-Davi story)
  useEffect(() => {
    if (!dbLoaded || !currentProject) return;
    const isDaviStory =
      currentProject.tema.toLowerCase().includes("davi") ||
      currentProject.tema.toLowerCase().includes("golias");
    const hasWrongDaviThumb =
      !isDaviStory &&
      currentProject.thumbnailUrl === PIXAR_THUMBNAILS.daviGolias;

    if (hasWrongDaviThumb) {
      const cleanPlaceholder = buildStoryPlaceholderThumbnail(
        currentProject.tema,
        currentProject.proporcao
      );
      setProjects((prev) =>
        prev.map((p) =>
          p.id === currentProject.id
            ? { ...p, thumbnailUrl: cleanPlaceholder }
            : p
        )
      );
    }
  }, [currentProject.id, dbLoaded]);

  // Agent 1: Search 6 Fresh Non-Repeating Viral Kids Biblical/Moral Topics in PT-BR tailored to the selected Model
  const handleDiscoverViralIdeas = async () => {
    setIsLoadingIdeas(true);
    setGenerationError(null);
    try {
      const activeCfg = modelsConfig[selectedModelo];
      const existingProjectTopics = projects.flatMap((p) => [
        p.tema,
        p.titulo_interno,
        ...(p.personagens || [])
          .map((c) => c.nome)
          .filter((n) => !n.toLowerCase().includes("mascote")),
      ]);
      const excludeTopics = Array.from(
        new Set([
          ...existingProjectTopics,
          ...seenIdeaThemes,
          ...viralIdeas.map((i) => i.tema),
          ...viralIdeas.map((i) => i.personagem_principal),
        ])
      ).slice(-45);

      const response = await fetch("/api/youstory/ideas", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelo: selectedModelo,
          categoria:
            "Histórias Bíblicas, Milagres de Jesus e Curiosidades Infantis",
          customModelConfig:
            activeCfg?.isCustomized ||
            activeCfg?.isCustomCreated ||
            selectedModelo > 5
              ? activeCfg
              : undefined,
          excludeTopics,
        }),
      });
      const result = await parseApiJsonResponse(response);
      if (!response.ok || !result.success) {
        inspectResultForCreditAlert(response.status, result);
        throw new Error(
          result.error || "Erro ao buscar sugestões virais. Tente novamente."
        );
      }
      setCreditAlertMsg(null);
      if (Array.isArray(result.ideas)) {
        setViralIdeas(result.ideas);
        const newThemes = result.ideas.flatMap((i: any) => [
          i.tema,
          i.personagem_principal,
        ]);
        setSeenIdeaThemes((prev) =>
          Array.from(new Set([...prev, ...newThemes])).slice(-50)
        );
      }
    } catch (err: any) {
      const msg =
        err?.message || "Erro ao buscar sugestões virais. Tente novamente.";
      inspectResultForCreditAlert(0, { error: msg });
      setGenerationError(msg);
    } finally {
      setIsLoadingIdeas(false);
    }
  };

  const handleAnalyzeYoutubeReference = async () => {
    const cleanUrl = youtubeReferenceUrl.trim();
    if (!cleanUrl) {
      setGenerationError(
        "Cole um link de vídeo ou Short do YouTube no campo de referência antes de analisar."
      );
      return;
    }
    setIsAnalyzingYoutubeRef(true);
    setGenerationError(null);
    try {
      const response = await fetch("/api/youstory/analyze-youtube-reference", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          youtubeUrl: cleanUrl,
          temaOpcional: temaInput.trim(),
        }),
      });
      const result = await parseApiJsonResponse(response);
      if (!response.ok || !result.success || !result.reference) {
        inspectResultForCreditAlert(response.status, result);
        throw new Error(
          result.error || "Não foi possível analisar o link do YouTube."
        );
      }
      setCreditAlertMsg(null);
      const ref = result.reference;
      setYoutubeRefAnalysis(ref);
      const detectedProp: "9:16" | "16:9" =
        ref.proporcao_sugerida === "9:16" || ref.isShorts ? "9:16" : "16:9";
      setYtCustomProporcao(detectedProp);
      setYtCustomTakesCount(
        Number(ref.takes_sugeridos) >= 3
          ? Number(ref.takes_sugeridos)
          : detectedProp === "9:16"
          ? 6
          : 12
      );
      setYtAdaptationNotes(
        ref.resumo_adaptacao_historia_ptbr || ref.formula_viral_resumo || ""
      );
      if (ref.tema_sugerido_ptbr) {
        setTemaInput(ref.tema_sugerido_ptbr);
      }
      if (detectedProp === "9:16" && selectedModelo <= 3) {
        setSelectedModelo((ref.modelo_sugerido === 5 ? 5 : 4) as ModelNumber);
      } else if (detectedProp === "16:9" && (selectedModelo === 4 || selectedModelo === 5)) {
        setSelectedModelo(1);
      }
      if (
        ref.estilo_narracao_sugerido &&
        SPEECH_STYLE_OPTIONS.some((s) => s.id === ref.estilo_narracao_sugerido)
      ) {
        setEstiloNarracao(ref.estilo_narracao_sugerido);
      }
    } catch (err: any) {
      const msg =
        err?.message || "Erro ao analisar o link de referência do YouTube.";
      inspectResultForCreditAlert(0, { error: msg });
      setGenerationError(msg);
    } finally {
      setIsAnalyzingYoutubeRef(false);
    }
  };

  // 1-Click Autonomous Pipeline
  const handleGenerateProduction = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTema = temaInput.trim();
    const cleanYtUrl = youtubeReferenceUrl.trim();
    if (!cleanTema && !cleanYtUrl) {
      setGenerationError(
        "Por favor, digite o Tema da História, cole um Link de Referência do YouTube ou clique em 'Sugerir Ideias Virais (Agente 1)' antes de criar o roteiro."
      );
      return;
    }

    setIsGenerating(true);
    setGenerationError(null);
    setActiveAgentIndex(1);

    const stepInterval = setInterval(() => {
      setActiveAgentIndex((prev) => (prev < 7 ? prev + 1 : prev));
    }, 1400);

    try {
      const activeCfg = modelsConfig[selectedModelo];
      const response = await fetch("/api/youstory/generate", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tema: cleanTema,
          modelo: selectedModelo,
          estiloNarracao,
          estiloVisual,
          modoVoz: modoVozModelo1,
          opcaoModelo5,
          youtubeReferenceUrl: cleanYtUrl || undefined,
          youtubeReferenceAnalysis: cleanYtUrl ? youtubeRefAnalysis : undefined,
          youtubeCustomProporcao: cleanYtUrl ? ytCustomProporcao : undefined,
          youtubeCustomTakesCount: cleanYtUrl ? ytCustomTakesCount : undefined,
          youtubeAdaptationNotes: cleanYtUrl
            ? ytAdaptationNotes.trim()
            : undefined,
          customModelConfig: activeCfg,
        }),
      });

      const result = await parseApiJsonResponse(response);
      if (!response.ok || !result.success) {
        inspectResultForCreditAlert(response.status, result);
        throw new Error(
          result.error ||
            "Alta demanda temporária na API. A retentativa automática está ativa, clique novamente."
        );
      }
      setCreditAlertMsg(null);

      const d = result.data;
      const resolvedTema = String(
        result.resolvedTema || cleanTema || d?.seo?.titulos?.[0] || "Mundo Encantado"
      ).trim();
      if (!cleanTema && resolvedTema) {
        setTemaInput(resolvedTema);
      }
      const targetProporcao: "16:9" | "9:16" =
        d.proporcao === "9:16" ? "9:16" : "16:9";

      // Generate the real 3D Pixar Thumbnail FIRST so the new project NEVER uses another video's cover!
      let initialThumbUrl = buildStoryPlaceholderThumbnail(
        resolvedTema,
        targetProporcao
      );
      if (autoGenerateThumbnail && d.thumbnail?.prompt_en) {
        try {
          setActiveAgentIndex(6);
          const thumbResp = await fetch("/api/youstory/render-image", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              promptEn: d.thumbnail.prompt_en,
              aspectRatio: d.thumbnail.aspect_ratio || targetProporcao,
              isThumbnail: true,
              coverTitlePtbr: d.thumbnail.titulo_capa_ptbr,
              tema: resolvedTema,
              animationStyle: estiloVisual,
            }),
          });
          const thumbJson = await parseApiJsonResponse(thumbResp);
          if (thumbResp.ok && thumbJson?.imageUrl) {
            initialThumbUrl = thumbJson.imageUrl;
          }
        } catch {}
      }

      const activeSpeechOption = SPEECH_STYLE_OPTIONS.find(
        (opt) =>
          opt.id ===
          (estiloNarracao === "auto_modelo"
            ? result.effectiveSpeechStyle || activeCfg?.estiloFala
            : estiloNarracao)
      );

      const newProd: YouStoryProduction = {
        id: `youstory-${Date.now()}`,
        tema: resolvedTema,
        titulo_interno: d.seo?.titulos?.[0] || resolvedTema,
        modelo: (d.modelo as ModelNumber) || selectedModelo,
        proporcao: targetProporcao,
        modo_voz_escolhido:
          activeSpeechOption?.shortLabel ||
          (selectedModelo === 5 ? opcaoModelo5 : modoVozModelo1),
        createdAt: "Agora · Em Revisão",
        status_revisao: "Aguardando Revisão",
        postProduction: DEFAULT_POST_PRODUCTION,
        thumbnailUrl: initialThumbUrl,
        personagens: d.personagens || [],
        takes: d.takes || [],
        seo: d.seo || {
          titulos: [resolvedTema],
          descricao: "",
          tags: [],
          hashtags: [],
        },
        thumbnail: d.thumbnail || {
          aspect_ratio: targetProporcao,
          prompt_en: "",
          ideia_visual_ptbr: "",
        },
      };

      setProjects((prev) => [newProd, ...prev]);
      setSelectedProjectId(newProd.id);
      setActiveTakeIndex(0);
      setTemaInput("");
      setActiveTab("bloco2_roteiro");
    } catch (err: any) {
      setGenerationError(
        err.message ||
          "Erro ao gerar pacote. Tente novamente (sistema anti-503 ativo)."
      );
    } finally {
      clearInterval(stepInterval);
      setIsGenerating(false);
      setActiveAgentIndex(0);
    }
  };

  const handleBoostProjectSeo = async () => {
    if (isBoostingSeo) return;
    setIsBoostingSeo(true);
    setGenerationError(null);
    try {
      const response = await fetch("/api/youstory/regenerate-seo", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tema: currentProject.tema,
          proporcao: currentProject.proporcao,
          takes: currentProject.takes.map((t) => ({
            numero_take: t.numero_take,
            fala_ptbr: t.fala_ptbr,
          })),
        }),
      });
      const result = await parseApiJsonResponse(response);
      if (!response.ok || !result.success || !result.seo) {
        inspectResultForCreditAlert(response.status, result);
        throw new Error(result.error || "Não foi possível turbinar o SEO.");
      }
      setCreditAlertMsg(null);
      setProjects((prev) =>
        prev.map((proj) =>
          proj.id === currentProject.id
            ? {
                ...proj,
                seo: result.seo,
                titulo_interno: result.seo.titulos?.[0] || proj.titulo_interno,
              }
            : proj
        )
      );
    } catch (err: any) {
      const msg = err.message || "Falha ao turbinar SEO.";
      inspectResultForCreditAlert(0, { error: msg });
      setGenerationError(msg);
    } finally {
      setIsBoostingSeo(false);
    }
  };

  const handleUploadThumbnailToPublishedVideo = async () => {
    if (isUploadingThumbOnly) return;
    setThumbUploadStatus(null);
    setIsUploadingThumbOnly(true);
    try {
      let token = youtubeToken;
      if (!token) {
        const res = await googleYouTubeSignIn();
        if (res) {
          token = res.accessToken;
          setYoutubeToken(token);
        }
      }
      if (!token) {
        throw new Error("Conecte sua conta do YouTube primeiro.");
      }

      let thumbUrlToUse = currentProject.thumbnailUrl;
      if (
        !isRealRenderedThumbnail(thumbUrlToUse) &&
        currentProject.thumbnail?.prompt_en
      ) {
        const renderResp = await fetch("/api/youstory/render-image", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            promptEn: currentProject.thumbnail.prompt_en,
            aspectRatio:
              currentProject.thumbnail.aspect_ratio || currentProject.proporcao,
            isThumbnail: true,
          }),
        });
        const renderJson = await parseApiJsonResponse(renderResp);
        if (renderResp.ok && renderJson.imageUrl) {
          thumbUrlToUse = renderJson.imageUrl;
          setProjects((prev) =>
            prev.map((proj) =>
              proj.id === currentProject.id
                ? { ...proj, thumbnailUrl: renderJson.imageUrl }
                : proj
            )
          );
        }
      }

      const vidId = extractYouTubeVideoId(currentProject.youtubeUrl || "");
      if (!vidId) {
        throw new Error(
          "Publique o vídeo no YouTube primeiro para vincular a capa ao ID do vídeo."
        );
      }

      const upRes = await uploadCustomThumbnailToYouTube(
        token,
        vidId,
        thumbUrlToUse
      );
      if (!upRes.uploaded) {
        throw new Error(
          upRes.reason || "O YouTube recusou o envio da capa neste momento."
        );
      }
      setThumbUploadStatus(
        "Thumbnail 3D enviada e aplicada com sucesso ao seu vídeo no YouTube!"
      );
    } catch (err: any) {
      setThumbUploadStatus(`Erro: ${err.message}`);
    } finally {
      setIsUploadingThumbOnly(false);
    }
  };

  const handleUpdateSeoOnPublishedVideo = async () => {
    if (isUpdatingYoutubeSeo) return;
    setSeoYoutubeStatus(null);
    setIsUpdatingYoutubeSeo(true);
    try {
      let token = youtubeToken;
      if (!token) {
        const res = await googleYouTubeSignIn();
        if (res) {
          token = res.accessToken;
          setYoutubeToken(token);
        }
      }
      if (!token) {
        throw new Error("Conecte sua conta do YouTube primeiro.");
      }

      const vidId = extractYouTubeVideoId(currentProject.youtubeUrl || "");
      if (!vidId) {
        throw new Error(
          "Publique o vídeo no YouTube primeiro para atualizar o SEO."
        );
      }

      const titleToUse =
        currentProject.seo.titulos?.[0] ||
        currentProject.titulo_interno ||
        currentProject.tema;
      const updateRes = await updatePublishedVideoSeoOnYouTube({
        accessToken: token,
        videoId: vidId,
        title: titleToUse,
        description: currentProject.seo.descricao,
        tags: currentProject.seo.tags || [],
        hashtags: currentProject.seo.hashtags || [],
      });

      if (!updateRes.updated) {
        throw new Error(
          updateRes.reason || "Não foi possível atualizar o SEO no YouTube."
        );
      }

      setSeoYoutubeStatus(
        "Título, Descrição, Capítulos e 15 Tags atualizados ao vivo no seu vídeo do YouTube!"
      );
    } catch (err: any) {
      setSeoYoutubeStatus(`Erro: ${err.message}`);
    } finally {
      setIsUpdatingYoutubeSeo(false);
    }
  };

  const officialJsonPayload = {
    modelo: currentProject.modelo,
    proporcao: currentProject.proporcao,
    personagens: currentProject.personagens.map((p) => ({
      nome: p.nome,
      prompt_fisico_en: p.prompt_fisico_en,
      perfil_voz_ptbr: p.perfil_voz_ptbr,
    })),
    takes: currentProject.takes.map((t) => ({
      numero_take: t.numero_take,
      duracao_segundos: 8,
      tipo_audio: t.tipo_audio,
      prompt_veo_en: t.prompt_veo_en,
      fala_ptbr: t.fala_ptbr,
    })),
    seo: {
      titulos: currentProject.seo.titulos,
      descricao: currentProject.seo.descricao,
      tags: currentProject.seo.tags,
      hashtags: currentProject.seo.hashtags,
    },
    thumbnail: {
      aspect_ratio: currentProject.thumbnail.aspect_ratio,
      titulo_capa_ptbr: currentProject.thumbnail.titulo_capa_ptbr,
      prompt_en: currentProject.thumbnail.prompt_en,
      ideia_visual_ptbr: currentProject.thumbnail.ideia_visual_ptbr,
    },
  };

  const handleDownloadOfficialJson = () => {
    const blob = new Blob([JSON.stringify(officialJsonPayload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mundo-encantado-modelo-${currentProject.modelo}-${currentProject.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
          <p className="text-xs font-mono text-slate-400 uppercase tracking-wider">
            Verificando sessão segura do Studio Shield...
          </p>
        </div>
      </div>
    );
  }

  // Cold start: never mount Studio workspace before a valid server session is confirmed
  if (!isAuthenticated && !hasAuthenticatedOnce) {
    return (
      <StudioLoginScreen
        onLoginWithPassword={handlePasswordLogin}
        onLoginWithGoogleYouTube={handleLoginAndConnectYouTube}
        isConnectingGoogle={isConnectingYouTube}
        isSubmittingAuth={isSubmittingAuth}
        serverConfigured={studioShieldConfigured}
        errorMsg={authErrorMsg || generationError}
      />
    );
  }

  return (
    <>
    <div
      inert={sessionExpiredOverlay || undefined}
      aria-hidden={sessionExpiredOverlay || undefined}
      className="min-h-screen bg-transparent text-slate-100 flex flex-col selection:bg-amber-400/30 selection:text-amber-200"
    >
      {/* Top Bar Contract: 3 Zones separated by gap-8 */}
      <header className="flex items-center justify-between gap-8 px-6 py-3.5 border-b border-white/[0.07] bg-slate-950/85 backdrop-blur-xl sticky top-0 z-30 shadow-[0_4px_24px_rgba(0,0,0,0.4)]">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab("bloco2_roteiro");
          }}
          className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-200 bg-clip-text text-transparent whitespace-nowrap shrink-0 font-display transition-opacity duration-150 hover:opacity-90"
        >
          <img
            src={OFFICIAL_CHANNEL_LOGO_URL}
            alt="Logo Mundo Encantado"
            className="w-8 h-8 rounded-full object-cover ring-2 ring-amber-400/80 shadow-[0_0_12px_rgba(251,191,36,0.45)] shrink-0"
          />
          <span>Mundo Encantado · YouStoryAI</span>
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <button
            onClick={() => setActiveTab("bloco2_roteiro")}
            className={`hover:text-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "bloco2_roteiro"
                ? "text-white font-semibold underline underline-offset-8 decoration-amber-400 decoration-2"
                : ""
            }`}
          >
            1. Vídeo & Estúdio
          </button>
          <button
            onClick={() => setActiveTab("bloco1_personagens")}
            className={`hover:text-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "bloco1_personagens"
                ? "text-white font-semibold underline underline-offset-8 decoration-amber-400 decoration-2"
                : ""
            }`}
          >
            2. Personagens 3D
          </button>
          <button
            onClick={() => setActiveTab("bloco3_locucao")}
            className={`hover:text-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "bloco3_locucao"
                ? "text-white font-semibold underline underline-offset-8 decoration-amber-400 decoration-2"
                : ""
            }`}
          >
            3. Locuções PT-BR
          </button>
          <button
            onClick={() => setActiveTab("bloco4_seo")}
            className={`hover:text-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "bloco4_seo"
                ? "text-white font-semibold underline underline-offset-8 decoration-amber-400 decoration-2"
                : ""
            }`}
          >
            4. SEO YouTube
          </button>
          <button
            onClick={() => setActiveTab("bloco5_thumbnail")}
            className={`hover:text-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "bloco5_thumbnail"
                ? "text-white font-semibold underline underline-offset-8 decoration-amber-400 decoration-2"
                : ""
            }`}
          >
            5. Capa (Thumbnail)
          </button>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {creditAlertMsg && (
            <button
              type="button"
              onClick={() => setShowCreditAlertBanner((v) => !v)}
              title="Alerta: Sem Créditos na API Google Gemini (Clique para ver detalhes ou recarregar)"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-rose-200 bg-rose-950/90 hover:bg-rose-900/90 border border-rose-500/60 rounded-xl shadow-[0_0_20px_rgba(244,63,94,0.35)] animate-pulse transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Sem Créditos API</span>
            </button>
          )}

          {youtubeToken ? (
            <button
              onClick={handleDisconnectYouTube}
              className="px-3.5 py-2 text-xs font-semibold text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 hover:bg-emerald-900/50 rounded-xl transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {channelInfo ? `Canal: ${channelInfo.title}` : "YouTube Conectado"}
            </button>
          ) : (
            <button
              onClick={handleConnectYouTube}
              disabled={isConnectingYouTube}
              className="px-3.5 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl shadow-[0_4px_14px_rgba(251,191,36,0.25)] transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isConnectingYouTube ? "Conectando..." : "Conectar YouTube"}
            </button>
          )}

          <FreeCloudQuotaBadge isAuthenticated={isAuthenticated} />

          <ApiCreditBalanceBadge />

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            title="Definições & Senha do Estúdio"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
          >
            <Settings className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">Definições</span>
          </button>

          <button
            type="button"
            disabled={isLockingStudio}
            onClick={handleLockStudio}
            title="Sair / Bloquear Estúdio (Preserva recursos em memória)"
            className="p-2 text-xs text-slate-400 hover:text-slate-100 bg-slate-900/90 hover:bg-slate-800 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
          >
            {isLockingStudio ? (
              <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
            ) : (
              <Lock className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {storageWarningMsg && (
        <div
          data-testid="studio-storage-warning-banner"
          className="bg-amber-950/90 border-b border-amber-500/40 px-6 py-2.5 backdrop-blur-md"
        >
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100">
            <span>{storageWarningMsg}</span>
            <button
              type="button"
              onClick={() => setStorageWarningMsg(null)}
              className="px-2.5 py-1 bg-amber-900/60 hover:bg-amber-800/70 text-amber-200 rounded-lg cursor-pointer"
            >
              Ocultar
            </button>
          </div>
        </div>
      )}

      {/* Top Credit Depletion Alert Banner */}
      {creditAlertMsg && showCreditAlertBanner && (
        <div className="bg-rose-950/90 border-b border-rose-500/40 px-6 py-3 backdrop-blur-md">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-rose-100">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-medium leading-relaxed">
                {creditAlertMsg}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="https://aistudio.google.com/billing"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg transition-colors duration-150"
              >
                <span>Recarregar Créditos no Google AI Studio</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setShowCreditAlertBanner(false)}
                className="px-2.5 py-1.5 bg-rose-900/60 hover:bg-rose-800/70 text-rose-200 rounded-lg transition-colors duration-150 cursor-pointer"
              >
                Ocultar Aviso
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main 1440px Workspace */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12">
        {/* Left Sidebar: YouTube Channel Card + Review Queue + Voice */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-white/[0.07] p-5 flex flex-col justify-between gap-6 bg-slate-950/50 backdrop-blur-md">
          <div className="space-y-6">
            <div className="p-4 bg-slate-900/75 border border-white/[0.08] rounded-2xl space-y-3 shadow-lg shadow-black/25">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-100 flex items-center gap-1.5">
                  <Youtube className="w-4 h-4 text-rose-500" />
                  <span>Canal YouTube</span>
                </span>
                <span className="font-mono text-[11px] text-emerald-400">
                  {youtubeToken ? "Conectado" : "Desconectado"}
                </span>
              </div>

              {youtubeToken ? (
                <div className="space-y-2 text-xs">
                  <p className="text-slate-100 font-semibold">
                    {channelInfo?.title || "Conta Google Autorizada"}
                  </p>
                  {channelInfo && (
                    <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {channelInfo.subscriberCount} inscritos ·{" "}
                      {channelInfo.videoCount} vídeos
                    </p>
                  )}
                  <button
                    onClick={handleDisconnectYouTube}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-400 transition-colors duration-150 cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Trocar conta do YouTube</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Conecte a conta do seu canal (ex: startsrole@gmail.com) para publicar com 1 clique.
                  </p>
                  <button
                    onClick={handleConnectYouTube}
                    disabled={isConnectingYouTube}
                    className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all duration-150 active:scale-[0.98] cursor-pointer"
                  >
                    <span>Conectar Conta do YouTube</span>
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Voz Padrão de Locução PT-BR
                </label>
                <select
                  value={selectedVoice}
                  onChange={(e) => setSelectedVoice(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs bg-slate-900/90 border border-white/[0.08] rounded-xl text-slate-100 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 transition-all duration-150"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() =>
                  setAutoMultiVoice((v) => {
                    const next = !v;
                    try {
                      localStorage.setItem(
                        "youstory_auto_multivoice",
                        String(next)
                      );
                    } catch {}
                    return next;
                  })
                }
                className={`w-full text-left p-3 rounded-xl border text-xs transition-all duration-150 cursor-pointer ${
                  autoMultiVoice
                    ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-300 shadow-[0_0_20px_-6px_rgba(16,185,129,0.2)]"
                    : "bg-slate-900/60 border-white/[0.07] text-slate-400 hover:border-white/[0.14]"
                }`}
              >
                <div className="flex items-center justify-between font-semibold">
                  <span>Multi-Voz por Personagem</span>
                  <span className="font-mono text-[10px] uppercase">
                    {autoMultiVoice ? "Ativado" : "Desativado"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                  Mascote usa voz infantil (Puck), Jesus/Narrador usa voz serena (Charon/Kore) automaticamente.
                </p>
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold text-slate-200 tracking-wide">
                  Meus Vídeos ({projects.length})
                </h2>
                <span className="text-xs font-mono text-amber-400 tabular-nums">
                  100% PT-BR
                </span>
              </div>

              <div className="space-y-2.5">
                {projects.length === 0 && (
                  <div className="p-4 rounded-2xl bg-slate-900/40 border border-white/[0.07] text-center space-y-1">
                    <p className="text-xs font-semibold text-slate-300">
                      Lista Limpa (0 Vídeos)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Crie uma nova história no Passo 1 ao lado para começar.
                    </p>
                  </div>
                )}
                {projects.map((proj) => {
                  const isSelected = proj.id === currentProject.id;
                  const isConfirming = confirmDeleteId === proj.id;
                  return (
                    <div
                      key={proj.id}
                      className={`w-full p-3.5 rounded-xl border transition-all duration-150 ${
                        isSelected
                          ? "bg-gradient-to-r from-amber-500/15 via-slate-900/95 to-slate-900/90 border-amber-400/75 shadow-[0_6px_24px_-6px_rgba(251,191,36,0.22)]"
                          : "bg-slate-900/45 border-white/[0.07] hover:border-white/[0.15] hover:bg-slate-900/80"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProjectId(proj.id);
                            setActiveTakeIndex(0);
                          }}
                          className="flex-1 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1 font-mono tabular-nums">
                            <span className="text-amber-400 font-semibold">
                              Modelo {proj.modelo}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{proj.proporcao}</span>
                            <span aria-hidden="true">·</span>
                            <span>{proj.takes.length * 8}s</span>
                          </div>
                          <p className="text-xs font-semibold text-slate-100 line-clamp-2 leading-snug">
                            {proj.tema}
                          </p>
                          <p className="text-[11px] text-emerald-400 mt-1.5 font-mono truncate">
                            {proj.status_revisao}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(
                              isConfirming ? null : proj.id
                            );
                          }}
                          title="Eliminar este vídeo"
                          className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg transition-colors duration-150 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {isConfirming && (
                        <div className="mt-2.5 pt-2.5 border-t border-white/[0.08] flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-rose-300 font-medium">
                            Eliminar este vídeo?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 bg-slate-800 text-slate-300 rounded-md hover:bg-slate-700 cursor-pointer"
                            >
                              Não
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProject(proj.id)}
                              className="px-2 py-1 bg-rose-600 text-white font-semibold rounded-md hover:bg-rose-500 cursor-pointer"
                            >
                              Sim, Eliminar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.07] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">
                Mascote Oficial Fixo
              </span>
              <button
                onClick={() =>
                  handleCopy(MASCOTE_OFICIAL_PROMPT, "mascote-prompt")
                }
                className="text-amber-400 hover:text-amber-300 font-medium cursor-pointer"
              >
                {copiedKey === "mascote-prompt" ? "Copiado!" : "Copiar Prompt"}
              </button>
            </div>
            <p className="text-[11px] font-mono text-slate-400 line-clamp-2">
              {MASCOTE_OFICIAL_PROMPT}
            </p>
          </div>
        </aside>

        {/* Right Main Content Area */}
        <main className="lg:col-span-9 p-6 lg:p-8 space-y-8">
          {/* PASSO 1: CRIAR NOVA HISTÓRIA EM 1 CLIQUE */}
          <section className="bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl p-6 lg:p-7 space-y-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="text-[11px] font-mono font-bold tracking-wider text-amber-400 uppercase">
                  Passo 1 · Criar Nova Produção
                </span>
                <h1 className="text-xl lg:text-2xl font-bold text-white tracking-tight font-display mt-0.5">
                  Gerador Autônomo 1-Clique · Mundo Encantado
                </h1>
              </div>

              <button
                type="button"
                onClick={handleDiscoverViralIdeas}
                disabled={isLoadingIdeas}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/35 hover:border-amber-400/60 rounded-xl shadow-[0_0_20px_-6px_rgba(251,191,36,0.25)] transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isLoadingIdeas ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5" />
                )}
                <span>
                  {isLoadingIdeas
                    ? "Consultando Gemini Flash (6 Temas em Alta)..."
                    : viralIdeas.length > 0
                    ? "Sortear +6 Ideias Virais Inéditas (Agente 1)"
                    : "Sugerir 6 Ideias Virais em Alta (Agente 1)"}
                </span>
              </button>
            </div>

            {viralIdeas.length > 0 && (
              <div className="p-4 bg-slate-950/90 border border-white/[0.08] rounded-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                  <span className="font-semibold text-emerald-400">
                    🔥 {viralIdeas.length} Temas Inéditos em Alta no YouTube (Zero Repetição dos Vídeos Já Criados):
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Clique em qualquer cartão para preencher o tema automaticamente
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {viralIdeas.map((idea, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setTemaInput(idea.tema)}
                      className="text-left p-3.5 rounded-xl bg-slate-900/90 hover:bg-slate-800/90 border border-white/[0.07] hover:border-amber-400/60 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer flex flex-col justify-between shadow-md"
                    >
                      <div>
                        <div className="flex items-center justify-between text-[11px] text-amber-400 font-mono tabular-nums mb-1">
                          <span>
                            Ideia 0{idx + 1} · {idea.personagem_principal}
                          </span>
                          <span>Usar tema →</span>
                        </div>
                        <p className="text-xs font-bold text-slate-100 leading-snug">
                          {idea.tema}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                          Gancho: “{idea.gancho_curioso}”
                        </p>
                      </div>
                      {idea.potencial_viral && (
                        <p className="text-[10px] text-emerald-400/90 mt-2.5 pt-2 border-t border-white/[0.06]">
                          📈 {idea.potencial_viral}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Official + Custom Gem Models Selector Grid */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <label className="block text-xs font-medium text-slate-300">
                  Escolha o Formato do Vídeo (Modelos & Gems Editáveis):
                </label>
                <button
                  type="button"
                  onClick={() => setShowModelConfigModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-amber-300 hover:text-amber-200 bg-slate-950/90 hover:bg-slate-800 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                >
                  <Sliders className="w-3 h-3 text-amber-400" />
                  <span>
                    Editar Competência (Gem), Takes & Criar Novos Modelos (Modelo{" "}
                    {selectedModelo}:{" "}
                    {(modelsConfig[selectedModelo]?.takesCount || 5) * 8}s)
                  </span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {Object.values(modelsConfig)
                  .sort((a, b) => a.id - b.id)
                  .map((cfg) => {
                    const isActive = selectedModelo === cfg.id;
                    const displayTitle =
                      cfg.nome.split("·")[1]?.trim() || cfg.nome;
                    return (
                      <button
                        key={cfg.id}
                        type="button"
                        onClick={() => setSelectedModelo(cfg.id)}
                        className={`text-left p-3.5 rounded-xl border transition-all duration-150 cursor-pointer flex flex-col justify-between ${
                          isActive
                            ? "bg-gradient-to-b from-amber-400/15 to-amber-500/5 border-amber-400 text-white shadow-[0_0_24px_-4px_rgba(251,191,36,0.22)]"
                            : "bg-slate-950/85 border-white/[0.07] text-slate-400 hover:border-white/[0.16] hover:bg-slate-900/80 hover:-translate-y-0.5"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
                            <span
                              className={
                                isActive
                                  ? "text-amber-400 font-bold"
                                  : "text-slate-300"
                              }
                            >
                              MODELO {cfg.id}
                            </span>
                            <span className="text-[11px]">{cfg.proporcao}</span>
                          </div>
                          <p className="text-xs font-semibold text-slate-100 leading-snug">
                            {displayTitle}
                          </p>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-2.5 font-mono tabular-nums flex items-center justify-between">
                          <span>
                            {cfg.takesCount} Takes ({cfg.takesCount * 8}s)
                          </span>
                          {cfg.isCustomCreated ? (
                            <span className="text-[10px] text-emerald-400">
                              Novo Gem
                            </span>
                          ) : cfg.isCustomized ? (
                            <span className="text-[10px] text-amber-400">
                              Gem Editado
                            </span>
                          ) : null}
                        </p>
                      </button>
                    );
                  })}
              </div>
            </div>

            <form onSubmit={handleGenerateProduction} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Tema da História (em PT-BR):
                  </label>
                  <input
                    type="text"
                    value={temaInput}
                    onChange={(e) => setTemaInput(e.target.value)}
                    placeholder="Ex: Jesus andou nas águas / A Arca de Noé / (ou deixe em branco ao usar Link do YouTube)..."
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-950/90 border border-white/[0.09] rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 transition-all duration-150"
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Tipo de Narração / Estilo de Fala:
                  </label>
                  <select
                    value={estiloNarracao}
                    onChange={(e) =>
                      setEstiloNarracao(
                        e.target.value as ModelSpeechStyle | "auto_modelo"
                      )
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-950/90 border border-white/[0.09] rounded-xl text-slate-100 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 transition-all duration-150"
                  >
                    <option value="auto_modelo">
                      ✨ Padrão do Modelo {selectedModelo} (
                      {SPEECH_STYLE_OPTIONS.find(
                        (s) =>
                          s.id ===
                          (modelsConfig[selectedModelo]?.estiloFala ||
                            "lip_sync_1a_pessoa")
                      )?.shortLabel || "Automático"}
                      )
                    </option>
                    {SPEECH_STYLE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                    {
                      SPEECH_STYLE_OPTIONS.find(
                        (s) =>
                          s.id ===
                          (estiloNarracao === "auto_modelo"
                            ? modelsConfig[selectedModelo]?.estiloFala ||
                              "lip_sync_1a_pessoa"
                            : estiloNarracao)
                      )?.description
                    }
                  </p>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-amber-300 mb-1.5">
                    Estilo Visual Infantil (Pixar, Cocomelon, 2D...):
                  </label>
                  <select
                    value={estiloVisual}
                    onChange={(e) =>
                      setEstiloVisual(e.target.value as AnimationVisualStyle)
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-950/90 border border-amber-400/35 rounded-xl text-slate-100 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 transition-all duration-150"
                  >
                    {VISUAL_STYLE_OPTIONS.map((vOpt) => (
                      <option key={vOpt.id} value={vOpt.id}>
                        {vOpt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                    {
                      VISUAL_STYLE_OPTIONS.find((v) => v.id === estiloVisual)
                        ?.description
                    }
                  </p>
                </div>
              </div>

              {/* YouTube Reference Video / Model Link Box */}
              <div className="p-3.5 rounded-xl bg-slate-950/75 border border-white/[0.08] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                    <Youtube className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>
                      Inspirar em Link de Vídeo / Short do YouTube (Usar como Modelo de Estilo & Ritmo — Opcional):
                    </span>
                  </label>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Engenharia Reversa Criativa · 100% Original
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={youtubeReferenceUrl}
                    onChange={(e) => {
                      setYoutubeReferenceUrl(e.target.value);
                      if (!e.target.value.trim()) {
                        setYoutubeRefAnalysis(null);
                      }
                    }}
                    placeholder="Cole aqui o link de qualquer vídeo ou Short do YouTube (ex: https://www.youtube.com/watch?v=... ou /shorts/...)"
                    className="flex-1 px-3.5 py-2 text-xs bg-slate-900/95 border border-white/[0.09] rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 transition-all duration-150"
                  />

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleAnalyzeYoutubeReference}
                      disabled={
                        isAnalyzingYoutubeRef || !youtubeReferenceUrl.trim()
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 rounded-xl transition-all duration-150 active:scale-[0.98] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      {isAnalyzingYoutubeRef ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Analisando Vídeo...</span>
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-3.5 h-3.5" />
                          <span>Analisar Vídeo Modelo</span>
                        </>
                      )}
                    </button>

                    {youtubeReferenceUrl.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setYoutubeReferenceUrl("");
                          setYoutubeRefAnalysis(null);
                        }}
                        className="px-2.5 py-2 text-xs text-slate-400 hover:text-rose-300 bg-slate-900 border border-white/[0.08] rounded-xl cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                </div>

                {youtubeRefAnalysis && (
                  <div className="p-3.5 rounded-xl bg-slate-900/95 border border-emerald-500/40 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row items-start gap-3">
                      {youtubeRefAnalysis.thumbnailUrl && (
                        <img
                          src={youtubeRefAnalysis.thumbnailUrl}
                          alt={youtubeRefAnalysis.title}
                          className="w-28 h-16 object-cover rounded-lg border border-white/[0.1] shrink-0"
                        />
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px] font-bold">
                            ✓ VÍDEO MODELO ATIVO
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 font-mono text-[10px] font-bold">
                            {ytCustomProporcao === "9:16"
                              ? "📱 SHORT VERTICAL (9:16)"
                              : "📺 LONGO HORIZONTAL (16:9)"}{" "}
                            · {ytCustomTakesCount} TAKES (
                            {ytCustomTakesCount * 8}s)
                          </span>
                          <span className="text-[11px] text-slate-400 truncate">
                            Canal: {youtubeRefAnalysis.authorName}
                          </span>
                        </div>
                        <p className="font-bold text-slate-100 truncate">
                          Ref: {youtubeRefAnalysis.title}
                        </p>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {youtubeRefAnalysis.formula_viral_resumo}
                        </p>
                      </div>
                    </div>

                    {/* Direct Controls to Customize Aspect Ratio, Takes Count & Story Adaptation */}
                    <div className="pt-2.5 border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                      <div className="md:col-span-5 space-y-2">
                        <div>
                          <span className="block text-[11px] text-slate-400 font-medium mb-1">
                            Formato do Vídeo (Ajustar se desejar):
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setYtCustomProporcao("9:16");
                                if (ytCustomTakesCount > 8) {
                                  setYtCustomTakesCount(6);
                                }
                              }}
                              className={`flex-1 px-2.5 py-1.5 rounded-lg font-mono text-[11px] border transition-colors cursor-pointer ${
                                ytCustomProporcao === "9:16"
                                  ? "bg-amber-400 text-slate-950 border-amber-400 font-bold"
                                  : "bg-slate-950 text-slate-300 border-white/[0.1] hover:border-white/[0.2]"
                              }`}
                            >
                              📱 Short 9:16
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setYtCustomProporcao("16:9");
                                if (ytCustomTakesCount < 8) {
                                  setYtCustomTakesCount(12);
                                }
                              }}
                              className={`flex-1 px-2.5 py-1.5 rounded-lg font-mono text-[11px] border transition-colors cursor-pointer ${
                                ytCustomProporcao === "16:9"
                                  ? "bg-amber-400 text-slate-950 border-amber-400 font-bold"
                                  : "bg-slate-950 text-slate-300 border-white/[0.1] hover:border-white/[0.2]"
                              }`}
                            >
                              📺 Longo 16:9
                            </button>
                          </div>
                        </div>

                        <div>
                          <span className="block text-[11px] text-slate-400 font-medium mb-1">
                            Duração ({ytCustomTakesCount} Takes ={" "}
                            {ytCustomTakesCount * 8}s):
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {[5, 6, 8, 12, 15].map((tCount) => (
                              <button
                                key={tCount}
                                type="button"
                                onClick={() => setYtCustomTakesCount(tCount)}
                                className={`px-2 py-1 rounded-lg font-mono text-[10px] border transition-colors cursor-pointer ${
                                  ytCustomTakesCount === tCount
                                    ? "bg-emerald-400 text-slate-950 border-emerald-400 font-bold"
                                    : "bg-slate-950 text-slate-400 border-white/[0.08] hover:text-white"
                                }`}
                              >
                                {tCount}t ({tCount * 8}s)
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="md:col-span-7 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] text-slate-300 font-medium">
                            Adaptação da História (O que a IA vai criar baseado neste vídeo):
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setTemaInput(
                                youtubeRefAnalysis.tema_sugerido_ptbr
                              )
                            }
                            className="text-[10px] text-amber-400 hover:text-amber-300 font-medium cursor-pointer"
                          >
                            Restaurar Tema Sugerido
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={ytAdaptationNotes}
                          onChange={(e) => setYtAdaptationNotes(e.target.value)}
                          placeholder="Descreva como quer adaptar a história deste vídeo (ou mantenha o resumo sugerido pela IA)..."
                          className="w-full p-2 text-[11px] bg-slate-950/90 border border-white/[0.1] rounded-lg text-slate-100 focus:outline-none focus:border-amber-400/80 leading-relaxed"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <p className="text-xs text-slate-400">
                  Controlo Total: Cria primeiro apenas o <strong className="text-slate-200">Roteiro, Falas PT-BR e SEO</strong>. A renderização (Storyboard 3D ou Veo) só inicia após a sua confirmação no Passo 2.
                </p>

                <button
                  type="submit"
                  disabled={isGenerating}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl shadow-[0_6px_20px_rgba(251,191,36,0.25)] transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        Gerando Roteiro & Takes (Etapa {activeAgentIndex}/7)...
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {youtubeReferenceUrl.trim()
                          ? `Criar Roteiro Baseado no Vídeo (${ytCustomProporcao} · ${
                              ytCustomTakesCount * 8
                            }s)`
                          : `Criar Roteiro & História (Modelo ${selectedModelo})`}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {generationError && (
                <div className="p-3.5 bg-rose-950/60 border border-rose-500/40 rounded-xl text-xs text-rose-200">
                  {generationError}
                </div>
              )}
            </form>
          </section>

          {projects.length === 0 ? (
            <div className="bg-slate-900/80 border border-white/[0.08] rounded-2xl p-10 text-center space-y-3 shadow-xl">
              <Sparkles className="w-8 h-8 text-amber-400 mx-auto" />
              <h2 className="text-base font-bold text-slate-100 font-display">
                Nenhum Vídeo em Revisão no Momento
              </h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Todos os vídeos anteriores foram eliminados. Digite um tema ou clique em &ldquo;Sugerir Ideias Virais (Agente 1)&rdquo; acima no Passo 1 para criar um novo vídeo!
              </p>
            </div>
          ) : (
            <>
              {/* ACTIVE PRODUCTION HEADER & CLEAN TAB SWITCHER */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums mb-1">
                    <span className="text-amber-400 font-semibold">
                      MODELO {currentProject.modelo}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Proporção {currentProject.proporcao}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {currentProject.takes.length} Takes ({currentProject.takes.length * 8}s)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400">
                      {currentProject.status_revisao}
                    </span>
                  </div>
                  <h2 className="text-lg lg:text-xl font-bold text-white tracking-tight font-display">
                    {currentProject.tema}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-950/90 border border-white/[0.08] rounded-xl shadow-inner">
                  <button
                    onClick={() => setActiveTab("bloco2_roteiro")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === "bloco2_roteiro"
                        ? "bg-amber-400 text-slate-950 font-bold shadow-sm"
                        : "text-slate-400 hover:text-slate-100"
                    }`}
                  >
                    1. Vídeo & Roteiro ({currentProject.takes.length})
                  </button>
                  <button
                    onClick={() => setActiveTab("bloco1_personagens")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === "bloco1_personagens"
                        ? "bg-amber-400 text-slate-950 font-bold shadow-sm"
                        : "text-slate-400 hover:text-slate-100"
                    }`}
                  >
                    2. Personagens ({currentProject.personagens.length})
                  </button>
                  <button
                    onClick={() => setActiveTab("bloco3_locucao")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === "bloco3_locucao"
                        ? "bg-amber-400 text-slate-950 font-bold shadow-sm"
                        : "text-slate-400 hover:text-slate-100"
                    }`}
                  >
                    3. Falas PT-BR
                  </button>
                  <button
                    onClick={() => setActiveTab("bloco4_seo")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === "bloco4_seo"
                        ? "bg-amber-400 text-slate-950 font-bold shadow-sm"
                        : "text-slate-400 hover:text-slate-100"
                    }`}
                  >
                    4. SEO YouTube
                  </button>
                  <button
                    onClick={() => setActiveTab("bloco5_thumbnail")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === "bloco5_thumbnail"
                        ? "bg-amber-400 text-slate-950 font-bold shadow-sm"
                        : "text-slate-400 hover:text-slate-100"
                    }`}
                  >
                    5. Capa (Thumbnail)
                  </button>
                  <button
                    onClick={() => setActiveTab("json_oficial")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === "json_oficial"
                        ? "bg-amber-400 text-slate-950 font-bold shadow-sm"
                        : "text-slate-400 hover:text-slate-100"
                    }`}
                  >
                    JSON
                  </button>
                </div>
              </div>

              {/* ABA 1: ESTÚDIO DE VÍDEO LIMPO + ROTEIRO DE TAKES */}
              {activeTab === "bloco2_roteiro" && (
                <div className="space-y-8">
                  <VideoPreviewPlayer
                    project={currentProject}
                    activeTakeIndex={activeTakeIndex}
                    onSelectTake={setActiveTakeIndex}
                    onUpdateTakeAudio={handleUpdateTakeAudio}
                    onUpdateTakeImage={handleUpdateTakeImage}
                    onUpdateTakeVeoVideo={handleUpdateTakeVeoVideo}
                    onUpdateTakeText={handleUpdateTakeText}
                    onUpdateCompiledVideo={handleUpdateCompiledVideo}
                    onApplyAiEditedProject={handleApplyAiEditedProject}
                    onMarkPublished={handleMarkPublished}
                    onUpdateThumbnailUrl={(newUrl) =>
                      setProjects((prev) =>
                        prev.map((p) =>
                          p.id === currentProject.id
                            ? { ...p, thumbnailUrl: newUrl }
                            : p
                        )
                      )
                    }
                    onRegenerateToken={async () => {
                      const res = await googleYouTubeSignIn();
                      if (res) {
                        setYoutubeToken(res.accessToken);
                        return res.accessToken;
                      }
                      return null;
                    }}
                    selectedVoice={selectedVoice}
                    autoMultiVoice={autoMultiVoice}
                    onDeleteProject={() => handleDeleteProject(currentProject.id)}
                    onClearTakeMedia={handleClearTakeMedia}
                    youtubeAccessToken={youtubeToken}
                    onRequestYouTubeLogin={handleConnectYouTube}
                    creditMode={creditMode}
                    onChangeCreditMode={setCreditMode}
                    discordWebhookUrl={discordWebhookUrl}
                    autoSendDiscord={autoSendDiscord}
                    onChangeDiscordWebhookUrl={(url: string) => {
                      setDiscordWebhookUrl(url);
                      saveDiscordWebhookConfig({
                        webhookUrl: url,
                        autoSendOnVideoReady: autoSendDiscord,
                      });
                    }}
                    onCreditAlert={(msg) => {
                      setCreditAlertMsg(msg);
                      if (msg) setShowCreditAlertBanner(true);
                    }}
                    onProductionGuardStateChange={setPlayerGuardState}
                    animationStyle={estiloVisual}
                  />

                  <div className="bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl overflow-hidden shadow-xl">
                    <div className="px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="text-base font-bold text-slate-100 font-display">
                          Roteiro Completo de Takes ({currentProject.takes.length} Takes de 8s)
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Prompts em inglês com descrição física completa dos personagens + falas em PT-BR.
                        </p>
                      </div>

                      <button
                        onClick={() =>
                          handleCopy(
                            currentProject.takes
                              .map(
                                (t) =>
                                  `TAKE 0${t.numero_take} (${t.duracao_segundos}s | ${t.tipo_audio})\nPROMPT VEO (EN): ${t.prompt_veo_en}\nFALA (PT-BR): "${t.fala_ptbr}"`
                              )
                              .join("\n\n---\n\n"),
                            "all-takes-veo"
                          )
                        }
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                      >
                        {copiedKey === "all-takes-veo" ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Todos os Takes Copiados!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar Todos os Takes</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="divide-y divide-white/[0.06]">
                      {currentProject.takes.map((take, idx) => (
                        <div
                          key={take.numero_take}
                          className="p-6 hover:bg-slate-950/50 transition-colors duration-150 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-mono tabular-nums">
                              <span className="text-amber-400 font-bold">
                                TAKE 0{take.numero_take}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-300">
                                {take.duracao_segundos}s
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-400">
                                {take.personagem_voz}
                              </span>
                            </div>

                            <div className="flex items-center gap-3">
                              <button
                                onClick={() =>
                                  handleCopy(
                                    take.prompt_veo_en,
                                    `take-veo-${take.numero_take}`
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800/90 hover:bg-slate-700 border border-white/[0.07] text-slate-200 rounded-lg transition-colors duration-150 cursor-pointer"
                              >
                                {copiedKey === `take-veo-${take.numero_take}` ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span>Copiado!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3 text-amber-400" />
                                    <span>Copiar Prompt EN</span>
                                  </>
                                )}
                              </button>

                              <button
                                onClick={() => {
                                  setActiveTakeIndex(idx);
                                  window.scrollTo({ top: 250, behavior: "smooth" });
                                }}
                                className="text-amber-400 hover:text-amber-300 font-medium cursor-pointer"
                              >
                                Selecionar no Monitor →
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <div>
                              <span className="block text-[11px] font-mono text-amber-400 mb-1">
                                Fala PT-BR (Editável · €0,00 · Sincroniza com o Prompt Veo abaixo):
                              </span>
                              <textarea
                                rows={2}
                                value={take.fala_ptbr}
                                onChange={(e) =>
                                  handleUpdateTakeText(idx, {
                                    fala_ptbr: e.target.value,
                                  })
                                }
                                className="w-full p-2.5 bg-slate-950/90 border border-white/[0.09] hover:border-amber-400/50 focus:border-amber-400 focus:outline-none rounded-xl text-sm text-slate-100 font-medium leading-relaxed resize-y"
                              />
                            </div>

                            <div>
                              <span className="block text-[11px] font-mono text-slate-400 mb-1">
                                Prompt Visual Veo (EN):
                              </span>
                              <textarea
                                rows={3}
                                value={take.prompt_veo_en}
                                onChange={(e) =>
                                  handleUpdateTakeText(idx, {
                                    prompt_veo_en: e.target.value,
                                  })
                                }
                                className="w-full p-3 bg-slate-950/90 border border-white/[0.07] hover:border-emerald-400/40 focus:border-emerald-400 focus:outline-none rounded-xl text-xs font-mono text-emerald-300 leading-relaxed resize-y"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ABA 2: FICHA DE PERSONAGENS E VOZES */}
              {activeTab === "bloco1_personagens" && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-100 font-display">
                      Ficha de Personagens e Vozes (Consistência Visual 3D Pixar)
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Prompts físicos fixos repetidos em todos os takes para manter os personagens idênticos.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {currentProject.personagens.map((char, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl p-5 space-y-3 flex flex-col justify-between shadow-lg"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-amber-400 font-display">
                              {char.nome}
                            </span>
                            <button
                              onClick={() =>
                                handleCopy(char.prompt_fisico_en, `char-${idx}`)
                              }
                              className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedKey === `char-${idx}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {copiedKey === `char-${idx}`
                                  ? "Copiado!"
                                  : "Copiar Prompt EN"}
                              </span>
                            </button>
                          </div>

                          <div className="p-3.5 bg-slate-950/90 border border-white/[0.07] rounded-xl text-xs font-mono text-emerald-300 leading-relaxed">
                            {char.prompt_fisico_en}
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-white/[0.07] text-xs text-slate-300">
                          <span className="text-slate-400">
                            Perfil de Voz PT-BR:{" "}
                          </span>
                          {char.perfil_voz_ptbr}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ABA 3: BLOCOS DE LOCUÇÃO SEPARADOS */}
              {activeTab === "bloco3_locucao" && (
                <div className="bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl p-6 space-y-5 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-100 font-display">
                        Blocos de Locução Separados (100% PT-BR)
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Texto limpo em Português do Brasil separado por take e personagem.
                      </p>
                    </div>

                    <button
                      onClick={() =>
                        handleCopy(
                          currentProject.takes
                            .map(
                              (t) =>
                                `Take 0${t.numero_take} (${t.personagem_voz}): ${t.fala_ptbr}`
                            )
                            .join("\n\n"),
                          "clean-voiceover"
                        )
                      }
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                    >
                      {copiedKey === "clean-voiceover" ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Locuções Copiadas!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar Todas as Falas PT-BR</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {currentProject.takes.map((t, idx) => (
                      <div
                        key={t.numero_take}
                        className="p-4 bg-slate-950/90 border border-white/[0.07] hover:border-white/[0.14] rounded-xl flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors duration-150"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-amber-400">
                            <span>Take 0{t.numero_take} (8s)</span>
                            <span aria-hidden="true">·</span>
                            <span>{t.personagem_voz}</span>
                            <span className="text-emerald-400">· Editável (€0,00)</span>
                          </div>
                          <textarea
                            rows={2}
                            value={t.fala_ptbr}
                            onChange={(e) =>
                              handleUpdateTakeText(idx, {
                                fala_ptbr: e.target.value,
                              })
                            }
                            className="w-full p-2.5 bg-slate-900/90 border border-white/[0.09] hover:border-amber-400/50 focus:border-amber-400 focus:outline-none rounded-xl text-sm text-slate-100 leading-relaxed resize-y"
                          />
                        </div>

                        <button
                          onClick={() =>
                            handleCopy(t.fala_ptbr, `fala-only-${t.numero_take}`)
                          }
                          className="text-xs text-slate-400 hover:text-amber-300 shrink-0 cursor-pointer pt-1"
                        >
                          {copiedKey === `fala-only-${t.numero_take}`
                            ? "Copiada!"
                            : "Copiar Fala"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ABA 4: PACOTE DE SEO PREMIUM PT-BR */}
              {activeTab === "bloco4_seo" && (
                <div className="bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl p-6 space-y-6 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-100 font-display">
                        Pacote de Super SEO Viral Infantil (100% PT-BR)
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Títulos de alto CTR, descrição estruturada com capítulos (00:00), hashtags e 15 tags enviadas automaticamente ao YouTube.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleBoostProjectSeo}
                        disabled={isBoostingSeo}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                      >
                        {isBoostingSeo ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Turbinando SEO com IA...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Turbinar Super SEO Viral com IA</span>
                          </>
                        )}
                      </button>

                      {currentProject.youtubeUrl && (
                        <button
                          type="button"
                          onClick={handleUpdateSeoOnPublishedVideo}
                          disabled={isUpdatingYoutubeSeo}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                        >
                          {isUpdatingYoutubeSeo ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Atualizando no YouTube...</span>
                            </>
                          ) : (
                            <>
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Atualizar SEO no Vídeo do YouTube</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {seoYoutubeStatus && (
                    <div
                      className={`p-3.5 rounded-xl text-xs border flex items-center gap-2 ${
                        seoYoutubeStatus.startsWith("Erro")
                          ? "bg-rose-950/70 border-rose-500/40 text-rose-200"
                          : "bg-emerald-950/70 border-emerald-500/40 text-emerald-200"
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{seoYoutubeStatus}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <span className="block text-xs font-medium text-slate-400">
                      3 Títulos Magnéticos em PT-BR (O 1º é usado na postagem):
                    </span>
                    {currentProject.seo.titulos.map((tit, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 bg-slate-950/90 border border-white/[0.07] rounded-xl flex items-center justify-between gap-4"
                      >
                        <span className="text-sm font-semibold text-slate-100">
                          0{idx + 1}. {tit}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const reordered = [
                                  tit,
                                  ...currentProject.seo.titulos.filter(
                                    (_, i) => i !== idx
                                  ),
                                ];
                                setProjects((prev) =>
                                  prev.map((p) =>
                                    p.id === currentProject.id
                                      ? {
                                          ...p,
                                          seo: { ...p.seo, titulos: reordered },
                                        }
                                      : p
                                  )
                                );
                              }}
                              className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
                            >
                              Usar como Principal
                            </button>
                          )}
                          <button
                            onClick={() => handleCopy(tit, `seo-tit-${idx}`)}
                            className="text-xs text-amber-400 hover:text-amber-300 cursor-pointer"
                          >
                            {copiedKey === `seo-tit-${idx}` ? "Copiado!" : "Copiar"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-medium">
                        Descrição Completa Otimizada (com Capítulos & Hashtags):
                      </span>
                      <button
                        onClick={() =>
                          handleCopy(currentProject.seo.descricao, "seo-desc")
                        }
                        className="text-amber-400 hover:text-amber-300 cursor-pointer"
                      >
                        {copiedKey === "seo-desc" ? "Copiada!" : "Copiar Descrição"}
                      </button>
                    </div>
                    <pre className="p-4 bg-slate-950/90 border border-white/[0.07] rounded-xl text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                      {currentProject.seo.descricao}
                    </pre>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-medium">
                        15 Tags de Alto Volume de Busca ({currentProject.seo.tags.length} tags):
                      </span>
                      <button
                        onClick={() =>
                          handleCopy(
                            currentProject.seo.tags.join(", "),
                            "seo-15-tags"
                          )
                        }
                        className="text-amber-400 hover:text-amber-300 cursor-pointer"
                      >
                        {copiedKey === "seo-15-tags"
                          ? "Tags Copiadas!"
                          : "Copiar 15 Tags"}
                      </button>
                    </div>
                    <div className="p-3.5 bg-slate-950/90 border border-white/[0.07] rounded-xl text-xs font-mono text-slate-300 leading-relaxed">
                      {currentProject.seo.tags.join(", ")}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-medium">
                        Hashtags Oficiais (Incluídas Automaticamente no Envio):
                      </span>
                      <button
                        onClick={() =>
                          handleCopy(
                            currentProject.seo.hashtags.join(" "),
                            "seo-hashtags"
                          )
                        }
                        className="text-amber-400 hover:text-amber-300 cursor-pointer"
                      >
                        {copiedKey === "seo-hashtags"
                          ? "Copiadas!"
                          : "Copiar Hashtags"}
                      </button>
                    </div>
                    <div className="p-3.5 bg-slate-950/90 border border-white/[0.07] rounded-xl text-xs font-mono text-amber-400">
                      {currentProject.seo.hashtags.join("  ")}
                    </div>
                  </div>
                </div>
              )}

              {/* ABA 5: THUMBNAIL (SEPARADA DAS CENAS DO VÍDEO) */}
              {activeTab === "bloco5_thumbnail" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl p-6 space-y-5 shadow-xl">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-100 font-display">
                          Capa Exclusiva do Vídeo · Thumbnail ({currentProject.thumbnail.aspect_ratio})
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Gerada automaticamente para cada história e comprimida (&lt;1 MB JPEG) para envio direto ao YouTube.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => handleRenderRealThumbnail(currentProject)}
                          disabled={isRenderingThumb}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                        >
                          {isRenderingThumb ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Renderizando Capa 3D...</span>
                            </>
                          ) : (
                            <>
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>Gerar Nova Thumbnail 3D</span>
                            </>
                          )}
                        </button>

                        {currentProject.youtubeUrl && (
                          <button
                            type="button"
                            onClick={handleUploadThumbnailToPublishedVideo}
                            disabled={isUploadingThumbOnly}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-500/50 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                          >
                            {isUploadingThumbOnly ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Enviando Capa ao YouTube...</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>Enviar Capa para o Vídeo no YouTube</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {thumbUploadStatus && (
                      <div
                        className={`p-3.5 rounded-xl text-xs border ${
                          thumbUploadStatus.startsWith("Erro:")
                            ? "bg-rose-950/60 border-rose-500/40 text-rose-200"
                            : "bg-emerald-950/60 border-emerald-500/40 text-emerald-200"
                        }`}
                      >
                        {thumbUploadStatus}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="block text-xs text-amber-400 font-semibold">
                        Título Chamativo 3D na Placa de Madeira da Capa (PT-BR):
                      </label>
                      <input
                        type="text"
                        value={
                          currentProject.thumbnail.titulo_capa_ptbr ||
                          currentProject.tema.toUpperCase()
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          setProjects((prev) =>
                            prev.map((p) =>
                              p.id === currentProject.id
                                ? {
                                    ...p,
                                    thumbnail: {
                                      ...p.thumbnail,
                                      titulo_capa_ptbr: val,
                                    },
                                  }
                                : p
                            )
                          );
                        }}
                        placeholder="Ex: SANSÃO: O HOMEM MAIS FORTE DA BÍBLIA!"
                        className="w-full px-3.5 py-2.5 bg-slate-950/90 border border-amber-500/40 rounded-xl text-sm font-bold text-amber-300 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all duration-150"
                      />
                      <p className="text-[11px] text-slate-400">
                        Padrão Oficial em 3 Zonas: 1) Topo com logo 3D &quot;MUNDO ENCANTADO&quot; + Mascote fazendo joinha · 2) Centro com Herói + Mascote admirado · 3) Base com placa de madeira e este título em letras 3D amarelas e brancas com contorno vermelho.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400 font-medium">
                          Prompt da Thumbnail (Inglês):
                        </span>
                        <button
                          onClick={() =>
                            handleCopy(
                              currentProject.thumbnail.prompt_en,
                              "thumb-prompt-en"
                            )
                          }
                          className="text-amber-400 hover:text-amber-300 cursor-pointer"
                        >
                          {copiedKey === "thumb-prompt-en"
                            ? "Prompt Copiado!"
                            : "Copiar Prompt EN"}
                        </button>
                      </div>
                      <div className="p-4 bg-slate-950/90 border border-white/[0.07] rounded-xl text-xs font-mono text-emerald-300 leading-relaxed">
                        {currentProject.thumbnail.prompt_en}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-xs text-slate-400 font-medium">
                        Ideia Visual da Capa (PT-BR):
                      </span>
                      <div className="p-4 bg-slate-950/90 border border-white/[0.07] rounded-xl text-sm text-slate-200 leading-relaxed">
                        {currentProject.thumbnail.ideia_visual_ptbr}
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl p-6 space-y-4 shadow-xl">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-slate-100 font-display">
                        Prévia da Thumbnail ({currentProject.thumbnail.aspect_ratio})
                      </h3>
                      <a
                        href={currentProject.thumbnailUrl}
                        download={`thumbnail-${currentProject.id}.png`}
                        className="text-xs font-semibold text-amber-400 hover:text-amber-300"
                      >
                        Baixar Capa
                      </a>
                    </div>
                    <div className="relative rounded-xl overflow-hidden border border-white/[0.1] bg-black/95 flex items-center justify-center min-h-[260px] shadow-2xl">
                      <img
                        src={currentProject.thumbnailUrl}
                        alt={currentProject.tema}
                        referrerPolicy="no-referrer"
                        className={
                          currentProject.proporcao === "9:16"
                            ? "max-h-[400px] w-auto object-contain"
                            : "w-full aspect-video object-cover"
                        }
                      />
                      {isRenderingThumb && (
                        <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center gap-2 p-4 text-center">
                          <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
                          <span className="text-xs font-semibold text-amber-300">
                            Gerando Capa 3D Pixar Exclusiva desta História...
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ABA JSON OFICIAL */}
              {activeTab === "json_oficial" && (
                <div className="bg-slate-900/80 backdrop-blur-md border border-white/[0.08] rounded-2xl p-6 space-y-4 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-100 font-display">
                        JSON Estruturado Oficial
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Pacote completo da produção em formato JSON.
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={() =>
                          handleCopy(
                            JSON.stringify(officialJsonPayload, null, 2),
                            "official-json"
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-100 bg-slate-800/90 hover:bg-slate-700 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                      >
                        {copiedKey === "official-json" ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>JSON Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-amber-400" />
                            <span>Copiar JSON</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={handleDownloadOfficialJson}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar .JSON</span>
                      </button>
                    </div>
                  </div>

                  <pre className="p-4 bg-slate-950/90 border border-white/[0.07] rounded-xl text-xs font-mono text-emerald-300 overflow-x-auto max-h-[540px] leading-relaxed">
                    {JSON.stringify(officialJsonPayload, null, 2)}
                  </pre>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <StudioSettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        sessionExpiresAt={sessionExpiresAt}
        isLockingStudio={isLockingStudio}
        autoGenerateThumbnail={autoGenerateThumbnail}
        onChangeAutoGenerateThumbnail={(val: boolean) => {
          setAutoGenerateThumbnail(val);
          try {
            localStorage.setItem("youstory_auto_thumb", String(val));
          } catch {}
        }}
        autoMultiVoice={autoMultiVoice}
        onChangeAutoMultiVoice={(val: boolean) => setAutoMultiVoice(val)}
        discordWebhookUrl={discordWebhookUrl}
        onChangeDiscordWebhookUrl={(url: string) => {
          setDiscordWebhookUrl(url);
          saveDiscordWebhookConfig({
            webhookUrl: url,
            autoSendOnVideoReady: autoSendDiscord,
          });
        }}
        autoSendDiscord={autoSendDiscord}
        onChangeAutoSendDiscord={(val: boolean) => {
          setAutoSendDiscord(val);
          saveDiscordWebhookConfig({
            webhookUrl: discordWebhookUrl,
            autoSendOnVideoReady: val,
          });
        }}
        onLockStudio={handleLockStudio}
      />

      <ModelConfigModal
        isOpen={showModelConfigModal}
        onClose={() => setShowModelConfigModal(false)}
        initialModelId={selectedModelo}
        modelsConfig={modelsConfig}
        onSaveModelConfig={(modelId, updated) => {
          const next = { ...modelsConfig, [modelId]: updated };
          setModelsConfig(next);
          saveCustomModelsConfig(next);
        }}
        onResetModelConfig={(modelId) => {
          if (!DEFAULT_MODELS_CONFIG[modelId]) return;
          const next = {
            ...modelsConfig,
            [modelId]: { ...DEFAULT_MODELS_CONFIG[modelId] },
          };
          setModelsConfig(next);
          saveCustomModelsConfig(next);
        }}
        onDeleteCustomModel={(modelId) => {
          if (modelId <= 5) return;
          const next = { ...modelsConfig };
          delete next[modelId];
          setModelsConfig(next);
          saveCustomModelsConfig(next);
          if (selectedModelo === modelId) {
            setSelectedModelo(5);
          }
        }}
        onSelectActiveModel={(modelId) => {
          setSelectedModelo(modelId);
        }}
      />
    </div>

    {lockConfirmModalOpen && !sessionExpiredOverlay && (
      <div
        data-testid="studio-lock-confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-lock-confirm-title"
        className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      >
        <div className="bg-slate-900 border border-amber-400/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3
                id="studio-lock-confirm-title"
                className="text-sm font-bold text-white font-display"
              >
                Operação Ativa em Andamento — Confirmar Bloqueio?
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Está em curso:{" "}
                <strong className="text-amber-300">
                  {activeStudioOperationLabel || "Operação de produção"}
                </strong>
                .
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Se bloquear agora, a sessão será encerrada imediatamente no servidor (novas chamadas à API serão recusadas), mas o player e os recursos já gerados em memória permanecerão preservados sob a tela de bloqueio.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              data-testid="cancel-manual-lock-btn"
              autoFocus
              onClick={() => setLockConfirmModalOpen(false)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-100 bg-slate-800 hover:bg-slate-700 border border-white/[0.1] rounded-xl cursor-pointer"
            >
              Aguardar Operação (Cancelar)
            </button>
            <button
              type="button"
              data-testid="confirm-manual-lock-btn"
              disabled={isLockingStudio}
              onClick={executeNonDestructiveManualLock}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-100 bg-rose-700/80 hover:bg-rose-600 border border-rose-400/40 rounded-xl cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Bloquear Sessão Mesmo Assim</span>
            </button>
          </div>
        </div>
      </div>
    )}

    {sessionExpiredOverlay && (
      <div
        data-testid="studio-reauth-overlay"
        data-lock-reason={manualLockActive ? "manual" : "expired"}
        className={`fixed inset-0 z-[100] overflow-y-auto ${
          manualLockActive
            ? "bg-slate-950"
            : "bg-slate-950/92 backdrop-blur-md"
        }`}
      >
        {(manualLockActive || storageWarningMsg) && (
          <div className="max-w-5xl mx-auto px-6 pt-5 space-y-2">
            {manualLockActive && (
              <div
                data-testid="manual-lock-status-banner"
                className="p-3 bg-slate-900 border border-emerald-500/40 rounded-xl text-xs text-emerald-200 flex items-center gap-2.5"
              >
                <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  <strong>Estúdio Bloqueado Manualmente:</strong> sessão encerrada no servidor (APIs protegidas). O player, os projetos e qualquer vídeo montado em memória permanecem preservados nesta aba para retomar após login.
                </span>
              </div>
            )}
            {storageWarningMsg && (
              <div
                data-testid="overlay-storage-warning"
                className="p-3 bg-amber-950/80 border border-amber-500/50 rounded-xl text-xs text-amber-200"
              >
                {storageWarningMsg}
              </div>
            )}
          </div>
        )}
        <StudioLoginScreen
          onLoginWithPassword={handlePasswordLogin}
          onLoginWithGoogleYouTube={handleLoginAndConnectYouTube}
          isConnectingGoogle={isConnectingYouTube}
          isSubmittingAuth={isSubmittingAuth}
          isReauthOverlay
          serverConfigured={studioShieldConfigured}
          errorMsg={authErrorMsg}
        />
      </div>
    )}
    </>
  );
}
