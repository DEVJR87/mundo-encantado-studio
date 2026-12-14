import React, { useEffect, useRef, useState } from "react";
import {
  Lock,
  Youtube,
  ArrowRight,
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
  AlertTriangle,
} from "lucide-react";
import {
  OFFICIAL_CHANNEL_LOGO_URL,
  PIXAR_THUMBNAILS,
} from "../data/initialProjects";

export interface StudioAuthActionResult {
  ok: boolean;
  error?: string;
}

interface StudioLoginScreenProps {
  onLoginWithPassword: (password: string) => Promise<StudioAuthActionResult>;
  onLoginWithGoogleYouTube: (
    password: string
  ) => Promise<StudioAuthActionResult>;
  isConnectingGoogle: boolean;
  isSubmittingAuth?: boolean;
  isReauthOverlay?: boolean;
  serverConfigured?: boolean;
  errorMsg: string | null;
}

export const StudioLoginScreen: React.FC<StudioLoginScreenProps> = ({
  onLoginWithPassword,
  onLoginWithGoogleYouTube,
  isConnectingGoogle,
  isSubmittingAuth = false,
  isReauthOverlay = false,
  serverConfigured = true,
  errorMsg,
}) => {
  const [studioPasscode, setStudioPasscode] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submittingLocal, setSubmittingLocal] = useState<boolean>(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const isBusy = isSubmittingAuth || submittingLocal || isConnectingGoogle;

  useEffect(() => {
    passwordInputRef.current?.focus();
  }, [isReauthOverlay]);

  // Trap focus inside the re-authentication overlay and block Escape dismissal
  useEffect(() => {
    if (!isReauthOverlay) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (e.key !== "Tab" || !dialogRef.current) return;

      const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (!active || active === first || !dialogRef.current.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (!active || active === last || !dialogRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isReauthOverlay]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    if (!studioPasscode) {
      setLocalError("Digite a senha de acesso do estúdio.");
      return;
    }

    setLocalError(null);
    setSubmittingLocal(true);
    try {
      const result = await onLoginWithPassword(studioPasscode);
      if (result.ok) {
        setStudioPasscode("");
      } else {
        setLocalError(
          result.error || "Senha de acesso incorreta. Verifique e tente novamente."
        );
      }
    } finally {
      setSubmittingLocal(false);
    }
  };

  const handlePasswordAndYouTube = async () => {
    if (isBusy) return;

    if (!studioPasscode) {
      setLocalError(
        "Por segurança dos seus créditos, digite primeiro a Senha de Acesso do Estúdio acima antes de entrar ou conectar o YouTube."
      );
      passwordInputRef.current?.focus();
      return;
    }

    setLocalError(null);
    setSubmittingLocal(true);
    try {
      const result = await onLoginWithGoogleYouTube(studioPasscode);
      if (result.ok) {
        setStudioPasscode("");
      } else if (result.error) {
        setLocalError(result.error);
      }
    } finally {
      setSubmittingLocal(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role={isReauthOverlay ? "dialog" : undefined}
      aria-modal={isReauthOverlay ? "true" : undefined}
      aria-labelledby="studio-shield-auth-title"
      className="min-h-screen bg-transparent text-slate-100 flex items-center justify-center p-6 selection:bg-amber-400/30 selection:text-amber-200"
    >
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 bg-slate-900/95 backdrop-blur-xl border border-white/[0.1] rounded-3xl overflow-hidden shadow-[0_30px_80px_rgba(0,0,0,0.75)]">
        {/* Left Column: Studio Showcase */}
        <div className="lg:col-span-6 relative flex flex-col justify-between p-8 lg:p-10 bg-slate-950/90 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-amber-400 font-bold text-sm tracking-tight font-display">
              <img
                src={OFFICIAL_CHANNEL_LOGO_URL}
                alt="Logo Mundo Encantado"
                className="w-8 h-8 rounded-full object-cover ring-2 ring-amber-400/80 shadow-md shrink-0"
              />
              <span>MUNDO ENCANTADO · YOUSTORYAI</span>
            </div>

            <h1 className="text-2xl lg:text-3xl font-extrabold text-white tracking-tight leading-tight font-display">
              Estúdio Autônomo de Animação 3D & Publicação no YouTube
            </h1>

            <p className="text-sm text-slate-400 leading-relaxed">
              Produza histórias bíblicas e infantis 100% em Português do Brasil (PT-BR) com personagens em movimento real (Veo MP4), locução infantil multi-voz, SEO viral e postagem direta no seu canal.
            </p>
          </div>

          <div className="my-6 rounded-2xl overflow-hidden border border-white/[0.1] bg-black/95 shadow-2xl">
            <img
              src={PIXAR_THUMBNAILS.jesusAguas}
              alt="Mundo Encantado Studio"
              className="w-full h-48 object-cover"
            />
          </div>

          <div className="space-y-2.5 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-slate-100">Studio Shield Ativo:</strong> Autenticação validada no servidor com cookie HttpOnly assinado.
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-slate-100">Guardião de Créditos:</strong> Nenhuma chamada paga à API ocorre sem sessão autenticada.
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-slate-100">Revisão Humana Obrigatória:</strong> Você assiste e aprova antes de ir ao ar.
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Server-Side Login & YouTube Channel Authentication */}
        <div className="lg:col-span-6 p-8 lg:p-10 flex flex-col justify-center space-y-5 bg-slate-900/75">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-amber-400 uppercase mb-1">
              <Lock className="w-3.5 h-3.5" />
              <span>
                {isReauthOverlay
                  ? "Reautenticação de Sessão Expirada"
                  : "Acesso Exclusivo do Criador"}
              </span>
            </div>
            <h2
              id="studio-shield-auth-title"
              className="text-xl font-bold text-white font-display"
            >
              {isReauthOverlay
                ? "Sessão Expirada — Desbloquear Estúdio"
                : "Entrar no Estúdio Mundo Encantado"}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {isReauthOverlay
                ? "A sua sessão segura expirou. Introduza a senha de administrador para retomar imediatamente o trabalho."
                : "Digite sua senha de administrador validada no servidor para desbloquear o painel e proteger os créditos da API."}
            </p>
          </div>

          {isReauthOverlay && (
            <div className="p-3 bg-emerald-950/60 border border-emerald-500/40 rounded-xl text-xs text-emerald-200 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>Projetos e recursos preservados:</strong> o estúdio e o player permanecem montados em segundo plano e os seus projetos foram gravados no IndexedDB.
              </span>
            </div>
          )}

          {!serverConfigured && (
            <div className="p-3 bg-amber-950/70 border border-amber-500/50 rounded-xl text-xs text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>Studio Shield em modo Fail-Closed:</strong> configure as variáveis{" "}
                <code className="font-mono text-amber-100">
                  STUDIO_ADMIN_PASSWORD_HASH
                </code>{" "}
                e{" "}
                <code className="font-mono text-amber-100">
                  STUDIO_SESSION_SECRET
                </code>{" "}
                no servidor antes de iniciar sessão.
              </span>
            </div>
          )}

          {/* Option 1: Server-Verified Password Access */}
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="studio-admin-password"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Senha de Acesso do Estúdio:
              </label>
              <div className="relative">
                <input
                  id="studio-admin-password"
                  ref={passwordInputRef}
                  type={showPassword ? "text" : "password"}
                  value={studioPasscode}
                  onChange={(e) => {
                    setStudioPasscode(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  disabled={isBusy}
                  placeholder="Digite sua senha de administrador..."
                  autoComplete="current-password"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-950/90 border border-white/[0.1] rounded-xl text-slate-100 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 transition-all duration-150 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={isBusy}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer disabled:opacity-50"
                  title={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {(localError || errorMsg) && (
              <div
                role="alert"
                className="p-3 bg-rose-950/70 border border-rose-500/40 rounded-xl text-xs text-rose-200"
              >
                {localError || errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full flex items-center justify-center gap-2 px-4 py-3.5 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950 font-bold text-xs rounded-xl shadow-[0_6px_20px_rgba(251,191,36,0.25)] transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
            >
              {isSubmittingAuth || submittingLocal ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Validando credenciais no servidor...</span>
                </>
              ) : (
                <>
                  <span>
                    {isReauthOverlay
                      ? "Desbloquear e Continuar"
                      : "Entrar no Estúdio"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {!isReauthOverlay && (
            <>
              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-white/[0.08]"></div>
                <span className="shrink mx-3 text-[11px] font-mono text-slate-500 uppercase">
                  proteção de créditos do servidor ativa
                </span>
                <div className="flex-grow border-t border-white/[0.08]"></div>
              </div>

              {/* Option 2: Server Login FIRST, then Google OAuth + YouTube Channel */}
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handlePasswordAndYouTube}
                  disabled={isBusy}
                  className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-slate-800/90 hover:bg-slate-700/90 text-slate-100 font-semibold text-xs rounded-xl border border-white/[0.09] transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  {isConnectingGoogle ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Conectando Conta Google & Canal YouTube...</span>
                    </>
                  ) : (
                    <>
                      <Youtube className="w-4 h-4 text-rose-500" />
                      <span>Entrar com Senha + Conectar Canal do YouTube</span>
                    </>
                  )}
                </button>
                <p className="text-[11px] text-slate-400 text-center">
                  Acesso blindado no servidor: nenhum visitante externo consegue autenticar-se ou consumir as chaves da API sem validação criptográfica da Senha de Admin.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};


