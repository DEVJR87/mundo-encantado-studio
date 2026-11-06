import { YouStoryProduction } from "../data/initialProjects";
import { isRealRenderedThumbnail } from "./mediaBlobUtils";

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(",");
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : "image/png";
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

const DISCORD_WEBHOOK_URL_KEY = "youstory_discord_webhook_url";
const DISCORD_AUTO_SEND_KEY = "youstory_discord_auto_send";

export interface DiscordWebhookConfig {
  webhookUrl: string;
  autoSendOnVideoReady: boolean;
}

export function loadDiscordWebhookConfig(): DiscordWebhookConfig {
  try {
    return {
      webhookUrl: localStorage.getItem(DISCORD_WEBHOOK_URL_KEY) || "",
      autoSendOnVideoReady:
        localStorage.getItem(DISCORD_AUTO_SEND_KEY) === "true",
    };
  } catch {
    return {
      webhookUrl: "",
      autoSendOnVideoReady: false,
    };
  }
}

export function saveDiscordWebhookConfig(config: DiscordWebhookConfig): void {
  try {
    localStorage.setItem(DISCORD_WEBHOOK_URL_KEY, config.webhookUrl.trim());
    localStorage.setItem(
      DISCORD_AUTO_SEND_KEY,
      String(config.autoSendOnVideoReady)
    );
  } catch {}
}

export function isValidDiscordWebhookUrl(url: string): boolean {
  const clean = (url || "").trim();
  return /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+/i.test(
    clean
  );
}

export async function sendTestMessageToDiscordWebhook(
  webhookUrl: string
): Promise<void> {
  const cleanUrl = webhookUrl.trim();
  if (!isValidDiscordWebhookUrl(cleanUrl)) {
    throw new Error(
      "URL de Webhook inválido. Cole um link começando por https://discord.com/api/webhooks/..."
    );
  }

  const payload = {
    username: "Mundo Encantado · YouStoryAI",
    content:
      "✅ **Conexão de Webhook Testada com Sucesso!** O estúdio **Mundo Encantado (YouStoryAI)** está pronto para enviar os seus vídeos 3D Pixar, capas e pacotes de SEO diretamente para este canal.",
    embeds: [
      {
        title: "🎬 Estúdio Autônomo Mundo Encantado Conectado",
        description:
          "Sempre que gerar um vídeo ou clicar em **Enviar para o Discord**, você receberá aqui:\n• O ficheiro do **Vídeo Final (.webm)** pronto para assistir ou baixar\n• A **Capa 3D Pixar (Thumbnail)**\n• **Título, Descrição, 15 Tags, Hashtags e Link do YouTube**",
        color: 0xf59e0b,
        footer: {
          text: "Mundo Encantado · YouStoryAI Automation Studio",
        },
        timestamp: new Date().toISOString(),
      },
    ],
  };

  const resp = await fetch(cleanUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    throw new Error(
      `O Discord recusou o teste (Código HTTP ${resp.status}). Verifique se o Webhook ainda existe no canal.`
    );
  }
}

export async function sendProjectVideoToDiscordWebhook(params: {
  webhookUrl: string;
  project: YouStoryProduction;
  videoBlob?: Blob | null;
  thumbnailDataUrl?: string | null;
  youtubeUrl?: string;
}): Promise<{ sentVideoFile: boolean }> {
  const cleanUrl = (params.webhookUrl || "").trim();
  if (!isValidDiscordWebhookUrl(cleanUrl)) {
    throw new Error(
      "Configure primeiro um URL de Webhook do Discord válido (https://discord.com/api/webhooks/...)."
    );
  }

  const { project } = params;
  const mainTitle =
    project.seo?.titulos?.[0] || project.titulo_interno || project.tema;
  const ytLink = params.youtubeUrl || project.youtubeUrl || "";
  const totalSec = (project.takes?.length || 0) * 8;

  // Build concise script summary for Discord Embed field (max 1024 chars per field)
  const takesScriptSummary = (project.takes || [])
    .map(
      (t) =>
        `**T0${t.numero_take} (${t.personagem_voz}):** “${t.fala_ptbr}”`
    )
    .join("\n")
    .slice(0, 1000);

  const tagsText = (project.seo?.tags || []).join(", ").slice(0, 1000) || "—";
  const hashtagsText =
    (project.seo?.hashtags || []).join(" ").slice(0, 1000) || "#MundoEncantado";
  const seoDescPreview = (project.seo?.descricao || "")
    .trim()
    .slice(0, 1400);

  const buildPayloadJson = (includeThumbAttachment: boolean, note?: string) => ({
    username: "Mundo Encantado · YouStoryAI",
    content: ytLink
      ? `🎉 **Novo Vídeo Produzido e Publicado!**\n📺 **Assista no YouTube:** ${ytLink}${
          note ? `\n_${note}_` : ""
        }`
      : `🎬 **Novo Vídeo 3D Pixar Pronto no Estúdio Mundo Encantado!**\n📌 **Tema:** ${project.tema}${
          note ? `\n_${note}_` : ""
        }`,
    embeds: [
      {
        title: `✨ ${mainTitle.slice(0, 240)}`,
        url: ytLink || undefined,
        color: 0xf59e0b,
        description: `**Formato:** Modelo ${project.modelo} · Proporção \`${project.proporcao}\` · \`${project.takes.length} Takes (${totalSec}s)\`\n**Status:** ${project.status_revisao}\n\n**📝 Descrição SEO YouTube:**\n${seoDescPreview}`,
        fields: [
          {
            name: "🎙️ Falas PT-BR por Take",
            value: takesScriptSummary || "—",
            inline: false,
          },
          {
            name: "🏷️ 15 Tags Estratégicas (Prontas p/ Copiar)",
            value: `\`${tagsText}\``,
            inline: false,
          },
          {
            name: "#️⃣ Hashtags Virais",
            value: hashtagsText,
            inline: false,
          },
        ],
        ...(includeThumbAttachment
          ? {
              image: {
                url: "attachment://capa-mundo-encantado.png",
              },
            }
          : {}),
        footer: {
          text: "Mundo Encantado · YouStoryAI Studio",
        },
        timestamp: new Date().toISOString(),
      },
    ],
  });

  // Resolve thumbnail blob if available
  const thumbSource = params.thumbnailDataUrl || project.thumbnailUrl;
  const thumbBlob =
    thumbSource && isRealRenderedThumbnail(thumbSource)
      ? dataUrlToBlob(thumbSource)
      : null;

  // Resolve video blob if available
  let videoBlobToUse = params.videoBlob || null;
  if (!videoBlobToUse && project.compiledVideoUrl) {
    try {
      const r = await fetch(project.compiledVideoUrl);
      if (r.ok) {
        videoBlobToUse = await r.blob();
      }
    } catch {}
  }

  // Try sending with the full video file attached first (if under 24MB)
  const MAX_DISCORD_BYTES = 24 * 1024 * 1024;
  if (videoBlobToUse && videoBlobToUse.size <= MAX_DISCORD_BYTES) {
    const formWithVideo = new FormData();
    formWithVideo.append(
      "payload_json",
      JSON.stringify(buildPayloadJson(Boolean(thumbBlob)))
    );
    formWithVideo.append(
      "files[0]",
      videoBlobToUse,
      `mundo-encantado-${project.id}.webm`
    );
    if (thumbBlob) {
      formWithVideo.append("files[1]", thumbBlob, "capa-mundo-encantado.png");
    }

    const resp = await fetch(cleanUrl, {
      method: "POST",
      body: formWithVideo,
    });

    if (resp.ok) {
      return { sentVideoFile: true };
    }

    // If Discord returned 413 (file too large for unboosted server), gracefully fall back to sending Embed + Thumbnail
    if (resp.status !== 413) {
      throw new Error(
        `Falha ao enviar para o Discord (HTTP ${resp.status}). Verifique o URL do Webhook.`
      );
    }
  }

  // Fallback: send Rich SEO Embed + 3D Thumbnail (when video > server upload limit or not yet recorded)
  const formFallback = new FormData();
  const sizeNote = videoBlobToUse
    ? `Nota: O vídeo possui ${(videoBlobToUse.size / (1024 * 1024)).toFixed(
        1
      )}MB (acima do limite de upload deste canal Discord), por isso enviámos o Pacote Completo de SEO + Capa 3D!`
    : undefined;

  formFallback.append(
    "payload_json",
    JSON.stringify(buildPayloadJson(Boolean(thumbBlob), sizeNote))
  );
  if (thumbBlob) {
    formFallback.append("files[0]", thumbBlob, "capa-mundo-encantado.png");
  }

  const fallbackResp = await fetch(cleanUrl, {
    method: "POST",
    body: formFallback,
  });

  if (!fallbackResp.ok) {
    throw new Error(
      `Erro ao enviar pacote para o Discord (HTTP ${fallbackResp.status}).`
    );
  }

  return { sentVideoFile: false };
}
