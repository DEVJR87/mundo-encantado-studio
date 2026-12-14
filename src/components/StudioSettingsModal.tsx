import React, { useState } from "react";
import {
  Settings,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Send,
  Loader2,
} from "lucide-react";
import {
  isValidDiscordWebhookUrl,
  sendTestMessageToDiscordWebhook,
} from "../services/discordWebhook";

interface StudioSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionExpiresAt?: number | null;
  isLockingStudio?: boolean;
  autoGenerateThumbnail: boolean;
  onChangeAutoGenerateThumbnail: (val: boolean) => void;
  autoMultiVoice: boolean;
  onChangeAutoMultiVoice: (val: boolean) => void;
  discordWebhookUrl: string;
  onChangeDiscordWebhookUrl: (url: string) => void;
  autoSendDiscord: boolean;
  onChangeAutoSendDiscord: (val: boolean) => void;
  onLockStudio: () => Promise<void> | void;
}

export const StudioSettingsModal: React.FC<StudioSettingsModalProps> = ({
  isOpen,
  onClose,
  sessionExpiresAt = null,
  isLockingStudio = false,
  autoGenerateThumbnail,
  onChangeAutoGenerateThumbnail,
  autoMultiVoice,
  onChangeAutoMultiVoice,
  discordWebhookUrl,
  onChangeDiscordWebhookUrl,
  autoSendDiscord,
  onChangeAutoSendDiscord,
  onLockStudio,
}) => {
  const [testingDiscord, setTestingDiscord] = useState<boolean>(false);
  const [discordStatus, setDiscordStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  if (!isOpen) return null;

  const formattedExpiry = sessionExpiresAt
    ? new Date(sessionExpiresAt).toLocaleString("pt-BR")
    : null;

  const handleTestDiscordWebhook = async () => {
    setDiscordStatus(null);
    if (!isValidDiscordWebhookUrl(discordWebhookUrl)) {
      setDiscordStatus({
        type: "err",
        text: "Cole primeiro um URL de Webhook do Discord válido (https://discord.com/api/webhooks/...).",
      });
      return;
    }
    setTestingDiscord(true);
    try {
      await sendTestMessageToDiscordWebhook(discordWebhookUrl);
      setDiscordStatus({
        type: "ok",
        text: "Mensagem de teste enviada! Verifique o seu canal no Discord.",
      });
    } catch (err: any) {
      setDiscordStatus({
        type: "err",
        text: err?.message || "Erro ao testar Webhook no Discord.",
      });
    } finally {
      setTestingDiscord(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-white/[0.1] rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-mono text-amber-400 uppercase">
              <Settings className="w-3.5 h-3.5" />
              <span>Painel de Controle</span>
            </div>
            <h3 className="text-lg font-bold text-slate-100 mt-0.5 font-display">
              Definições, Discord Webhook & Segurança
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-400 hover:text-white px-2.5 py-1 bg-slate-800/90 border border-white/[0.08] rounded-xl cursor-pointer"
          >
            Fechar
          </button>
        </div>

        {/* Section 1: Discord Webhook Integration */}
        <div className="p-4 bg-slate-950/95 border border-indigo-400/30 rounded-xl space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-indigo-300">
              <Send className="w-4 h-4 text-indigo-400" />
              <span>Integração Discord via Webhook (Vídeo + Capa + SEO)</span>
            </div>
            <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-mono text-[10px]">
              {isValidDiscordWebhookUrl(discordWebhookUrl)
                ? "Webhook Configurado"
                : "Opcional"}
            </span>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Cole abaixo o URL do Webhook do seu canal do Discord. Você poderá enviar o vídeo `.webm`, a capa 3D Pixar e o pacote de SEO em 1 clique ou automaticamente:
          </p>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={discordWebhookUrl}
              onChange={(e) => {
                onChangeDiscordWebhookUrl(e.target.value);
                setDiscordStatus(null);
              }}
              placeholder="https://discord.com/api/webhooks/..."
              className="flex-1 px-3 py-2 bg-slate-900 border border-white/[0.1] rounded-xl text-slate-100 font-mono text-[11px] focus:outline-none focus:border-indigo-400"
            />
            <button
              type="button"
              onClick={handleTestDiscordWebhook}
              disabled={testingDiscord}
              className="px-3.5 py-2 font-semibold text-indigo-200 bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-400/40 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              {testingDiscord ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Testar no Discord</span>
            </button>
          </div>

          <label className="flex items-center justify-between p-2.5 bg-slate-900/90 border border-white/[0.07] rounded-xl cursor-pointer">
            <div>
              <span className="font-medium text-slate-100 block">
                Enviar automaticamente para o Discord ao concluir o vídeo
              </span>
              <span className="text-[11px] text-slate-400">
                Dispara o vídeo `.webm` + Thumbnail 3D + SEO para o Discord assim que a renderização/acabamento terminar.
              </span>
            </div>
            <input
              type="checkbox"
              checked={autoSendDiscord}
              onChange={(e) => onChangeAutoSendDiscord(e.target.checked)}
              className="w-4 h-4 accent-indigo-400"
            />
          </label>

          {discordStatus && (
            <div
              className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                discordStatus.type === "ok"
                  ? "bg-emerald-950/70 border border-emerald-500/40 text-emerald-200"
                  : "bg-rose-950/70 border border-rose-500/40 text-rose-200"
              }`}
            >
              {discordStatus.type === "ok" && (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>{discordStatus.text}</span>
            </div>
          )}
        </div>

        {/* Section 2: Studio Automation Preferences */}
        <div className="pt-3 border-t border-white/[0.08] space-y-3 text-xs">
          <span className="block font-semibold text-slate-200">
            Preferências de Automação & Canal:
          </span>

          <label className="flex items-center justify-between p-3 bg-slate-950/90 border border-white/[0.08] hover:border-white/[0.15] rounded-xl cursor-pointer transition-colors duration-150">
            <div>
              <span className="font-medium text-slate-100 block">
                Gerar Thumbnail 3D Automaticamente
              </span>
              <span className="text-[11px] text-slate-400">
                Renderiza a capa 3D exclusiva da história assim que o roteiro é criado e a envia ao YouTube.
              </span>
            </div>
            <input
              type="checkbox"
              checked={autoGenerateThumbnail}
              onChange={(e) => onChangeAutoGenerateThumbnail(e.target.checked)}
              className="w-4 h-4 accent-amber-400"
            />
          </label>

          <label className="flex items-center justify-between p-3 bg-slate-950/90 border border-white/[0.08] hover:border-white/[0.15] rounded-xl cursor-pointer transition-colors duration-150">
            <div>
              <span className="font-medium text-slate-100 block">
                Multi-Voz Inteligente por Personagem (Sem Repetir Voz)
              </span>
              <span className="text-[11px] text-slate-400">
                Mascote usa voz Puck, crianças da história usam Zephyr, Jesus/Deus usam Charon e Narradora usa Kore.
              </span>
            </div>
            <input
              type="checkbox"
              checked={autoMultiVoice}
              onChange={(e) => onChangeAutoMultiVoice(e.target.checked)}
              className="w-4 h-4 accent-amber-400"
            />
          </label>
        </div>

        {/* Section 3: Studio Shield Server-Side Security Status */}
        <div className="pt-3 border-t border-white/[0.08] space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-emerald-300">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Segurança & Sessão (Studio Shield)</span>
            </div>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
              Servidor · HttpOnly
            </span>
          </div>

          <div className="p-3 bg-slate-950/90 border border-emerald-500/25 rounded-xl space-y-1.5 text-[11px] text-slate-300 leading-relaxed">
            <p>
              A senha de administrador é validada exclusivamente no servidor via{" "}
              <code className="font-mono text-emerald-300">scrypt</code> + cookie{" "}
              <code className="font-mono text-emerald-300">HttpOnly</code> e nunca é armazenada no navegador.
            </p>
            <p className="text-slate-400">
              Para alterar a senha ou invalidar todas as sessões ativas, atualize{" "}
              <code className="font-mono text-slate-200">
                STUDIO_ADMIN_PASSWORD_HASH
              </code>{" "}
              ou{" "}
              <code className="font-mono text-slate-200">
                STUDIO_SESSION_SECRET
              </code>{" "}
              nas Environment Variables da Vercel.
            </p>
            {formattedExpiry && (
              <p className="text-emerald-300/90 font-mono text-[10px] pt-1">
                Sessão atual válida até: {formattedExpiry}
              </p>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
          <button
            type="button"
            disabled={isLockingStudio}
            onClick={async () => {
              await onLockStudio();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-300 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/40 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
          >
            {isLockingStudio ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
            <span>
              {isLockingStudio
                ? "Salvando e Bloqueando..."
                : "Bloquear Estúdio Agora"}
            </span>
          </button>

          <button
            type="button"
            disabled={isLockingStudio}
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-100 bg-slate-800/90 hover:bg-slate-700 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
          >
            Concluído
          </button>
        </div>
      </div>
    </div>
  );
};
