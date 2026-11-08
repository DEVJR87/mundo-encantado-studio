import React, { useState } from "react";
import {
  Lock,
  Sparkles,
  Youtube,
  ArrowRight,
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  OFFICIAL_CHANNEL_LOGO_URL,
  PIXAR_THUMBNAILS,
} from "../data/initialProjects";

interface StudioLoginScreenProps {
  expectedPassword?: string;
  onUnlockStudio: () => void;
  onLoginWithGoogleYouTube: () => Promise<void>;
  isConnectingGoogle: boolean;
  errorMsg: string | null;
}

export const StudioLoginScreen: React.FC<StudioLoginScreenProps> = ({
  expectedPassword = "Gabriel2015.",
  onUnlockStudio,
  onLoginWithGoogleYouTube,
  isConnectingGoogle,
  errorMsg,
}) => {
  const [studioPasscode, setStudioPasscode] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleQuickUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studioPasscode.trim()) {
      setLocalError("Digite a senha de acesso do estúdio.");
      return;
    }
    if (studioPasscode !== expectedPassword) {
      setLocalError("Senha de acesso incorreta. Verifique e tente novamente.");
      return;
    }
    setLocalError(null);
    onUnlockStudio();
  };

  return (
    <div className="min-h-screen bg-transparent text-slate-100 flex items-center justify-center p-6 selection:bg-amber-400/30 selection:text-amber-200">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 bg-slate-900/85 backdrop-blur-xl border border-white/[0.09] rounded-3xl overflow-hidden shadow-[0_30px_80px_rgba(0,0,0,0.65)]">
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
                <strong className="text-slate-100">Vídeo 100% Limpo:</strong> Animação 3D pura sem textos técnicos na imagem.
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-slate-100">Guardião de Créditos:</strong> Cache inteligente e salvamento permanente que nunca gasta créditos duplicados.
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

        {/* Right Column: Login & YouTube Channel Authentication */}
        <div className="lg:col-span-6 p-8 lg:p-10 flex flex-col justify-center space-y-6 bg-slate-900/60">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-amber-400 uppercase mb-1">
              <Lock className="w-3.5 h-3.5" />
              <span>Acesso Exclusivo do Criador</span>
            </div>
            <h2 className="text-xl font-bold text-white font-display">
              Entrar no Estúdio Mundo Encantado
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Digite sua senha de acesso ou conecte sua conta Google do canal para desbloquear o painel.
            </p>
          </div>

          {/* Option 1: Password Access */}
          <form onSubmit={handleQuickUnlock} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Senha de Acesso do Estúdio:
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={studioPasscode}
                  onChange={(e) => {
                    setStudioPasscode(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="Digite sua senha de acesso..."
                  autoComplete="current-password"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-950/90 border border-white/[0.1] rounded-xl text-slate-100 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 transition-all duration-150"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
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

            {(errorMsg || localError) && (
              <div className="p-3 bg-rose-950/70 border border-rose-500/40 rounded-xl text-xs text-rose-200">
                {errorMsg || localError}
              </div>
            )}

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 px-4 py-3.5 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950 font-bold text-xs rounded-xl shadow-[0_6px_20px_rgba(251,191,36,0.25)] transition-all duration-150 active:scale-[0.98] cursor-pointer"
            >
              <span>Entrar no Estúdio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-white/[0.08]"></div>
            <span className="shrink mx-3 text-[11px] font-mono text-slate-500 uppercase">
              proteção de créditos do servidor ativa
            </span>
            <div className="flex-grow border-t border-white/[0.08]"></div>
          </div>

          {/* Option 2: Google OAuth + YouTube Channel Login (Requires Studio Password first) */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                if (studioPasscode !== expectedPassword) {
                  setLocalError(
                    "Por segurança dos seus créditos, digite primeiro a Senha de Acesso do Estúdio acima antes de entrar ou conectar o YouTube."
                  );
                  return;
                }
                setLocalError(null);
                onLoginWithGoogleYouTube();
              }}
              disabled={isConnectingGoogle}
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
              Acesso blindado por senha: nenhum visitante externo consegue entrar ou consumir as chaves do seu servidor sem a sua Senha de Admin.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

