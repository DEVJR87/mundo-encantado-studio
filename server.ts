import express from "express";
import path from "path";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

import {
  loadPersistentMediaCache,
  scheduleSavePersistentMediaCache,
  scheduleSavePersistentVeoCache,
} from "./src/services/serverDiskCache";
import {
  configureTrustProxy,
  handleAuthLoginPost,
  handleAuthLogoutPost,
  handleAuthSessionGet,
  rateLimitApiGeneral,
  rateLimitApiVeo,
  rateLimitLoginMiddleware,
  requireStudioAuth,
  requireTrustedOrigin,
  studioApiErrorHandler,
  studioSecurityHeaders,
} from "./server/studioShield";
import { handleFreeCloudQuotaGet } from "./server/freeCloudGuardian";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable("x-powered-by");
configureTrustProxy(app);
app.use(studioSecurityHeaders);

// Studio Shield Authentication Endpoints (fail-closed, scrypt async, HttpOnly signed cookie)
app.get("/api/auth/session", handleAuthSessionGet);
app.post(
  "/api/auth/login",
  requireTrustedOrigin,
  rateLimitLoginMiddleware,
  express.json({ limit: "4kb" }),
  handleAuthLoginPost
);
app.post("/api/auth/logout", requireTrustedOrigin, handleAuthLogoutPost);

// Protect ALL /api/youstory/* routes BEFORE JSON body parsing and BEFORE any paid API call
app.use(
  "/api/youstory",
  requireTrustedOrigin,
  requireStudioAuth,
  rateLimitApiGeneral
);

// Free Cloud Guardian — Read-only authenticated ZeroGPU quota diagnostic (ZERO video generations, ZERO paid calls)
app.get("/api/youstory/free-cloud/quota", handleFreeCloudQuotaGet);

// Per-route JSON parsers (applied strictly AFTER authentication & rate-limiting)
const jsonLimitSmall = express.json({ limit: "64kb" });
const jsonLimitStandard = express.json({ limit: "256kb" });
const jsonLimitGenerate = express.json({ limit: "512kb" });
const jsonLimitVeo = express.json({ limit: "10mb" });
const jsonLimitProjectMedia = express.json({ limit: "50mb" });

// Smart Persistent + In-Memory Asset Cache (Zero duplicate credit consumption for identical prompts/speeches)
const ttsCache = new Map<string, string>();
const imageCache = new Map<string, string>();
const veoVideoCache = new Map<string, string>();
loadPersistentMediaCache(ttsCache, imageCache, veoVideoCache);

// Smart Multi-Key Pool & Automatic Failover Rotation (handles 402 Depleted Credits & 429 Quota Limits)
const exhaustedKeyCooldownUntil = new Map<string, number>();
let roundRobinKeyIndex = 0;

function getGeminiApiKeyPool(): string[] {
  const rawSources = [
    process.env.GEMINI_API_KEYS,
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY_5,
    process.env.GEMINI_API_KEY_6,
    process.env.GEMINI_API_KEY_7,
    process.env.GEMINI_API_KEY_8,
    process.env.GEMINI_API_KEY_9,
    process.env.GEMINI_API_KEY_10,
  ];

  const pool: string[] = [];
  for (const raw of rawSources) {
    if (!raw || typeof raw !== "string") continue;
    const parts = raw
      .split(/[,;\n\r]+/)
      .map((s) => s.trim().replace(/^["']|["']$/g, ""))
      .filter(
        (s) =>
          s.length > 10 &&
          s !== "MY_GEMINI_API_KEY" &&
          !pool.includes(s)
      );
    pool.push(...parts);
  }

  if (pool.length === 0 && process.env.GEMINI_API_KEY) {
    pool.push(process.env.GEMINI_API_KEY.trim());
  }
  return pool;
}

function getOrderedCandidateKeys(): string[] {
  const pool = getGeminiApiKeyPool();
  if (pool.length <= 1) return pool;

  const now = Date.now();
  const active: string[] = [];
  const coolingDown: string[] = [];

  for (let i = 0; i < pool.length; i++) {
    const idx = (roundRobinKeyIndex + i) % pool.length;
    const key = pool[idx];
    const cooldownUntil = exhaustedKeyCooldownUntil.get(key) || 0;
    if (cooldownUntil > now) {
      coolingDown.push(key);
    } else {
      active.push(key);
    }
  }

  return [...active, ...coolingDown];
}

function markKeyExhaustedIfNeeded(apiKey: string, errorMessage: string): boolean {
  const msg = errorMessage || "";
  const isDepleted402 =
    msg.includes("402") ||
    msg.toLowerCase().includes("prepayment credits are depleted");
  const isQuotaOrAuthError =
    isDepleted402 ||
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("quota") ||
    msg.includes("API_KEY_INVALID") ||
    msg.includes("403");

  if (isQuotaOrAuthError && apiKey) {
    // Cooldown: 30 minutes for 402 (depleted balance), 90 seconds for 429 rate limit
    const cooldownMs = isDepleted402 ? 30 * 60 * 1000 : 90 * 1000;
    exhaustedKeyCooldownUntil.set(apiKey, Date.now() + cooldownMs);
    roundRobinKeyIndex = (roundRobinKeyIndex + 1) % Math.max(1, getGeminiApiKeyPool().length);
    return true;
  }
  return false;
}

function getGenAIClient(specificApiKey?: string) {
  const chosenKey =
    specificApiKey || getOrderedCandidateKeys()[0] || process.env.GEMINI_API_KEY;
  return new GoogleGenAI({
    apiKey: chosenKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Helper: Resilient Gemini call with Multi-Key Rotation (402/429 failover) & automatic public Gemini API fallback for Vercel
async function generateWithResilience(params: {
  primaryModel: string;
  fallbackModel?: string;
  contents: any;
  config?: any;
  maxRetries?: number;
}) {
  const candidateKeys = getOrderedCandidateKeys();
  const keysToTry = candidateKeys.length > 0 ? candidateKeys : [""];

  const baseModels = params.fallbackModel
    ? [params.primaryModel, params.fallbackModel]
    : [params.primaryModel];

  // Ensure external deployments (Vercel) using standard GEMINI_API_KEY seamlessly fall back to public Gemini 2.5 models
  const isTtsCall = params.primaryModel.includes("tts");
  const isImageCall =
    params.primaryModel.includes("image") ||
    params.primaryModel.includes("banana");
  const publicFallbackModel = isTtsCall
    ? "gemini-2.5-flash-preview-tts"
    : isImageCall
    ? "gemini-2.5-flash-image"
    : "gemini-2.5-flash";

  const modelsToTry = Array.from(
    new Set([...baseModels, publicFallbackModel])
  );
  const maxRetries = params.maxRetries ?? 2;

  let lastError: any = null;

  for (const apiKey of keysToTry) {
    const ai = getGenAIClient(apiKey || undefined);
    let keyExhausted = false;

    for (const modelName of modelsToTry) {
      if (keyExhausted) break;

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: params.contents,
            config: params.config,
          });
          return response;
        } catch (err: any) {
          lastError = err;
          const msg = String(err?.message || "");

          // If this API key is out of credits (402), do not waste time trying other models on the same depleted key
          const isDepleted402 =
            msg.includes("402") ||
            msg.toLowerCase().includes("prepayment credits are depleted");
          if (isDepleted402) {
            markKeyExhaustedIfNeeded(apiKey, msg);
            keyExhausted = true;
            break;
          }

          // If this API key is rate-limited (429) and we have more keys in the pool, switch to next key immediately!
          if (
            keysToTry.length > 1 &&
            markKeyExhaustedIfNeeded(apiKey, msg)
          ) {
            keyExhausted = true;
            break;
          }

          // If a model has limit: 0 or 404 on the current tier, do NOT retry the same model; move to next model immediately
          if (
            msg.includes("limit: 0") ||
            msg.includes("404") ||
            msg.includes("NOT_FOUND")
          ) {
            break;
          }

          const isTransient =
            msg.includes("503") ||
            msg.includes("UNAVAILABLE") ||
            msg.includes("429") ||
            msg.includes("overloaded") ||
            msg.includes("high demand");

          if (isTransient && attempt < maxRetries) {
            const waitMs = msg.includes("429") ? 4500 * attempt : attempt * 1500;
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }
          break;
        }
      }
    }
  }

  throw lastError;
}

function formatApiErrorResponse(
  error: any,
  defaultMessage: string
): { status: number; body: { error: string; creditDepleted?: boolean } } {
  const raw = String(error?.message || "");
  const is402 =
    raw.includes("402") ||
    raw.toLowerCase().includes("prepayment credits are depleted");
  if (is402) {
    return {
      status: 402,
      body: {
        error:
          "⚠️ Saldo de Créditos Esgotado na Google API (Código 402): Recarregue o seu saldo no Google AI Studio ou adicione uma chave com créditos em GEMINI_API_KEY_1.",
        creditDepleted: true,
      },
    };
  }
  const is429 =
    raw.includes("429") ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.toLowerCase().includes("quota");
  if (is429) {
    return {
      status: 429,
      body: {
        error:
          "⏳ Limite de velocidade por minuto da API atingido (Código 429). Aguarde cerca de 15 segundos e continue do próximo take.",
        creditDepleted: false,
      },
    };
  }
  return {
    status: 500,
    body: {
      error: raw || defaultMessage,
    },
  };
}

const MASCOTE_PROMPT_FIXO =
  '3D Pixar/Disney animation style, cute 6-year-old boy with voluminous messy dark brown curly hair, big expressive brown eyes, rosy cheeks, wide joyful smile, wearing a bright yellow t-shirt with an orange collar and the colorful 3D text logo "Mundo Encantado" printed on the chest, warm cinematic lighting, vibrant colors, 8k';

function resolveVisualStyleDirective(rawStyle?: string): {
  id: string;
  labelPtbr: string;
  styleTagEn: string;
  mascotPromptEn: string;
  sceneFinishEn: string;
} {
  switch (rawStyle) {
    case "cocomelon_nursery_3d":
      return {
        id: "cocomelon_nursery_3d",
        labelPtbr:
          "🍉 Estilo Cocomelon / Little Baby Bum (3D Infantil Colorido & Musical)",
        styleTagEn:
          "Cocomelon and Little Baby Bum 3D preschool nursery animation style, cute chubby toddler proportions, oversized glossy round eyes, ultra-bright saturated primary colors, soft cheerful nursery lighting",
        mascotPromptEn:
          'Cocomelon 3D preschool nursery animation style, cute chubby 5-year-old boy with big round head, voluminous dark brown curly hair, oversized glossy brown eyes, rosy cheeks, wide cheerful smile, wearing a bright yellow t-shirt with an orange collar and the colorful text logo "Mundo Encantado" on the chest, bright primary colors, 8k',
        sceneFinishEn:
          "Pure Cocomelon 3D preschool nursery animation scene frame, ultra-bright cheerful colors, strictly no floating titles in the sky, no speech bubbles, no text or subtitles on screen.",
      };
    case "bluey_2d_cartoon":
      return {
        id: "bluey_2d_cartoon",
        labelPtbr: "🎨 Desenho 2D TV Infantil (Estilo Bluey / Peppa)",
        styleTagEn:
          "Modern charming 2D children's TV cartoon illustration style inspired by Bluey, clean friendly vector shapes, soft pastel and warm vibrant colors, expressive 2D character animation",
        mascotPromptEn:
          'Modern 2D children\'s TV cartoon style, cute 6-year-old boy with messy dark brown curly hair, big expressive brown eyes, rosy cheeks, wide joyful smile, wearing a bright yellow t-shirt with an orange collar and the colorful logo "Mundo Encantado" on the chest, clean 2D vector lines, warm pastel and vibrant colors',
        sceneFinishEn:
          "Pure 2D children's TV cartoon illustration scene frame, clean friendly vector art, strictly no floating titles in the sky, no speech bubbles, no text or subtitles on screen.",
      };
    case "watercolor_storybook":
      return {
        id: "watercolor_storybook",
        labelPtbr: "📖 Livro de Histórias Aquarela Mágica (Storybook)",
        styleTagEn:
          "Enchanted children's storybook watercolor and gouache illustration style, hand-painted soft brush textures, warm golden fairy-tale glow, gentle expressive characters",
        mascotPromptEn:
          'Enchanted children\'s storybook watercolor and gouache illustration style, cute 6-year-old boy with dark brown curly hair, big expressive brown eyes, rosy cheeks, wearing a bright yellow t-shirt with the colorful logo "Mundo Encantado" on the chest, warm golden fairy-tale glow, hand-painted textures',
        sceneFinishEn:
          "Pure enchanted children's storybook watercolor illustration scene frame, hand-painted textures, strictly no floating titles in the sky, no speech bubbles, no text or subtitles on screen.",
      };
    case "claymation_stopmotion":
      return {
        id: "claymation_stopmotion",
        labelPtbr: "🧶 Massinha 3D / Stop-Motion (Estilo Claymation)",
        styleTagEn:
          "Charming Aardman-inspired 3D claymation stop-motion animation style, handcrafted soft plasticine clay and felt textures, miniature diorama set lighting, adorable tactile characters",
        mascotPromptEn:
          '3D claymation stop-motion animation style, handcrafted plasticine clay cute 6-year-old boy with sculpted dark brown curly hair, big expressive brown eyes, rosy cheeks, wearing a bright yellow t-shirt with the colorful logo "Mundo Encantado" on the chest, warm miniature studio lighting, 8k',
        sceneFinishEn:
          "Pure 3D claymation stop-motion diorama scene frame, handcrafted plasticine and felt textures, strictly no floating titles in the sky, no speech bubbles, no text or subtitles on screen.",
      };
    case "superbook_anime_2d":
      return {
        id: "superbook_anime_2d",
        labelPtbr: "✨ Anime Bíblico Infantil (Estilo Superbook 2D)",
        styleTagEn:
          "Superbook-inspired vibrant 2D Christian adventure animation style, crisp cel-shaded linework, glowing celestial light effects, expressive heroic children's anime aesthetics",
        mascotPromptEn:
          'Superbook-inspired vibrant 2D adventure animation style, cute 6-year-old boy with voluminous dark brown curly hair, big shining brown eyes, joyful smile, wearing a bright yellow t-shirt with an orange collar and the colorful logo "Mundo Encantado" on the chest, crisp cel-shaded 2D art, glowing rim light',
        sceneFinishEn:
          "Pure Superbook-inspired 2D adventure animation scene frame, crisp cel-shaded linework, strictly no floating titles in the sky, no speech bubbles, no text or subtitles on screen.",
      };
    case "disney_pixar_3d":
    default:
      return {
        id: "disney_pixar_3d",
        labelPtbr: "🎬 Disney / Pixar 3D Cinematográfico (Padrão Oficial)",
        styleTagEn:
          "3D Pixar/Disney animation style, warm cinematic lighting, vibrant colors",
        mascotPromptEn: MASCOTE_PROMPT_FIXO,
        sceneFinishEn:
          "Pure 3D Pixar movie scene frame, strictly no floating titles in the sky, no speech bubbles, no text or subtitles on screen.",
      };
  }
}

function deriveImpactCoverTitlePtbr(
  tema: string,
  rawCoverTitle?: string
): string {
  const cleanRaw = (rawCoverTitle || "").trim();
  if (cleanRaw.length >= 4) {
    const upper = cleanRaw.toUpperCase();
    return upper.endsWith("!") || upper.endsWith("?") ? upper : `${upper}!`;
  }
  const cleanTema = (tema || "HISTÓRIA BÍBLICA INCRÍVEL")
    .replace(/#shorts/gi, "")
    .replace(/\|.*$/g, "")
    .trim();
  const words = cleanTema.split(/\s+/).filter(Boolean).slice(0, 7).join(" ");
  const upper = words.toUpperCase();
  return upper.endsWith("!") || upper.endsWith("?") ? upper : `${upper}!`;
}

function enforceOfficial3ZonePosterPrompt(
  rawPromptEn: string,
  coverTitlePtbr: string,
  aspectRatio: "16:9" | "9:16",
  animationStyle?: string
): string {
  const aspectPrefix =
    aspectRatio === "9:16"
      ? "Vertical 9:16 aspect ratio"
      : "16:9 widescreen aspect ratio";
  const visualCfg = resolveVisualStyleDirective(animationStyle);
  const safeTitle = coverTitlePtbr.replace(/"/g, "'").trim();
  const cleanScene = (rawPromptEn || "")
    .replace(/^Vertical 9:16 aspect ratio,?\s*/i, "")
    .replace(/^16:9 widescreen aspect ratio,?\s*/i, "")
    .trim();

  const hasWoodenSignTitle =
    cleanScene.toLowerCase().includes("wooden") &&
    cleanScene.toUpperCase().includes(safeTitle);

  if (hasWoodenSignTitle && cleanScene.includes("MUNDO ENCANTADO")) {
    return `${aspectPrefix}, ${visualCfg.styleTagEn}, ${cleanScene}`;
  }

  return `${aspectPrefix}, ${visualCfg.styleTagEn}, movie poster masterpiece, vibrant high-CTR composition divided into 3 clear visual zones: (1) TOP ZONE: at the top of the bright sky among fluffy white clouds and glowing golden stars, the giant colorful 3D text logo "MUNDO ENCANTADO" (bold yellow "MUNDO" on top, rainbow multicolor "ENCANTADO" below with strong outline) with a cute 6-year-old boy with voluminous dark brown curly hair and a yellow t-shirt peeking playfully from the top-left cloud giving a cheerful thumbs-up gesture; (2) CENTER ZONE: ${cleanScene}, while in the lower-right foreground the cute curly-haired mascot boy in a bright yellow t-shirt looks up at the main biblical character in wide-eyed amazement with both hands on his cheeks; (3) BOTTOM ZONE: at the bottom foreground, a rustic wooden plank sign board featuring the giant, ultra-legible 3D block title "${safeTitle}" in glossy golden-yellow and white 3D letters with a thick vibrant red 3D outline, warm golden rim lighting, ultra vibrant colors, 8k`;
}

const VIRAL_YOUTUBE_ANGLES_POOL = [
  "Animais Incríveis da Bíblia em Missões de Deus (ex: a jumentinha que falou, corvos alimentando o profeta, o peixe com a moeda na boca, camelos de Rebeca)",
  "Crianças e Bebês Corajosos da Bíblia (ex: o menino Samuel ouvindo a voz de Deus à noite, o bebê Moisés no cestinho do Nilo, a menina que ajudou Naamã, o jovem José dos sonhos)",
  "Milagres Surpreendentes da Natureza e do Céu (ex: o dia em que o Sol parou no céu com Josué, a carruagem de fogo de Elias, o machado que flutuou na água com Eliseu, a sarça ardente)",
  "Encontros com Anjos Brilhantes e Livramentos Noturnos (ex: a escada até o céu no sonho de Jacó, o anjo que abriu os portões da prisão para Pedro, os 3 jovens na fornalha com o quarto homem celestial)",
  "Vitórias Impossíveis Sem Usar Espada (ex: as muralhas de Jericó caindo ao som das trombetas, Gideão e as 300 tochas acesas, o coral de Josafá que venceu a batalha cantando)",
  "Heroínas e Mulheres de Fé da Bíblia (ex: a corajosa Rainha Ester no palácio real, a viúva cujo azeite nunca acabava na botija, Rute no campo de trigo, Mirian cuidando do irmãozinho)",
  "Milagres Emocionantes de Jesus com Amigos e Famílias (ex: os 4 amigos que abriram o telhado para descer o paralítico, o cego Bartimeu vendo as cores pela 1ª vez, a pesca que encheu dois barcos, a filha de Jairo)",
  "Parábolas Visuais de Jesus que as Crianças Amam (ex: a ovelhinha fujona que o Bom Pastor buscou na chuva, a casa na rocha vs a casa na areia, o tesouro escondido no campo, o Bom Samaritano)",
  "Grandes Viagens, Tempestades e Aventuras Bíblicas (ex: o maná docinho que caía do céu como neve no deserto, a água saindo da rocha seca no deserto, o naufrágio de Paulo na ilha de Malta)",
];

// Endpoint 1: Agente 1 — Caçador de 6 Histórias Virais em Alta no YouTube Brasil (Gemini Flash + Anti-Repetição)
app.post("/api/youstory/ideas", jsonLimitStandard, async (req, res) => {
  try {
    const {
      modelo = 1,
      categoria = "Histórias Bíblicas e Milagres",
      customModelConfig,
      excludeTopics = [],
    } = req.body;

    const modelNum = Number(modelo) || 5;

    // Pick 3 random viral angles on every click so Gemini Flash never gets stuck in the same loop
    const shuffledAngles = [...VIRAL_YOUTUBE_ANGLES_POOL]
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    const forbiddenList = Array.isArray(excludeTopics)
      ? excludeTopics
          .map((t) => String(t || "").trim())
          .filter(Boolean)
          .slice(0, 50)
      : [];

    let modelSpecificRule = "";
    if (
      customModelConfig &&
      (customModelConfig.conceitoInstrucao || customModelConfig.gemCompetencia)
    ) {
      const totalSec = (Number(customModelConfig.takesCount) || 6) * 8;
      modelSpecificRule = `REGRA DO MODELO ${modelNum} (${
        customModelConfig.nome || `Modelo ${modelNum}`
      } | Duração: ${totalSec} segundos / ${
        customModelConfig.takesCount
      } takes de 8s | Proporção ${customModelConfig.proporcao || "9:16"}):
- Conceito Obrigatório: ${customModelConfig.conceitoInstrucao || ""}
${
  customModelConfig.gemCompetencia
    ? `- COMPETÊNCIA (GEM DO MODELO):\n${customModelConfig.gemCompetencia}`
    : ""
}`;
    } else if (modelNum === 1) {
      modelSpecificRule = `MODELO 1 (História Bíblica ou Moral Completa | 16:9 | 15 Takes):
Sugira 6 grandes histórias bíblicas ou parábolas diferentes entre si, com forte arco de superação, milagre visual em 3D e lição moral para crianças.`;
    } else if (modelNum === 2) {
      modelSpecificRule = `MODELO 2 (Vlog de Personagem Bíblico em 1ª Pessoa | 16:9 | 12 Takes):
Sugira 6 ideias inéditas onde um personagem bíblico conta a sua aventura em 1ª pessoa estilo Vlog Selfie olhando para a câmara no meio do acontecimento.`;
    } else if (modelNum === 3) {
      modelSpecificRule = `MODELO 3 (Mensagem de Fé / Oração Infantil | 16:9 | 12 Takes):
Sugira 6 ideias acolhedoras e variadas de orações infantis, proteção dos anjos da guarda, gratidão pela família, coragem na escola ou histórias de paz antes de dormir.`;
    } else if (modelNum === 4) {
      modelSpecificRule = `MODELO 4 (Relato de Personagem Bíblico em 1ª Pessoa / Short Viral | 9:16 | 6 Takes = 48 segundos, máximo < 50s):
Sugira 6 ideias inéditas onde UM PERSONAGEM BÍBLICO marcante fala diretamente em 1ª pessoa ("Eu sou [Nome]: Como vivi...") revelando um momento decisivo ou milagre extraordinário da Bíblia.`;
    } else {
      modelSpecificRule = `MODELO 5 (Curiosidades Bíblicas Express | 9:16 | 5 Takes = 40 segundos):
Sugira 6 curiosidades bíblicas rápidas, surpreendentes e de altíssimo CTR que começam com "Você sabia que...?", "Por que...?" ou "O segredo de..." sobre fatos extraordinários da Bíblia.`;
    }

    const systemInstruction = `Você é o Agente 1 (Analista de Tendências do YouTube Shorts/Kids e Caçador de Histórias Virais) do canal infantil "Mundo Encantado (YouStoryAI)" (público de 2 a 8 anos).
Sua missão é gerar EXATAMENTE 6 ideias inéditas de vídeos que estão a bombar em retenção e cliques (CTR) no YouTube Brasil, em Português do Brasil (PT-BR) natural e infantil.
REGRA DE OURO ANTI-REPETIÇÃO:
- NUNCA repita os mesmos 3 ou 4 personagens batidos se eles estiverem na lista de exclusão.
- Explore toda a riqueza do Antigo e do Novo Testamento (profetas, reis, rainhas, crianças da Bíblia, animais, anjos, milagres no deserto, parábolas e objetos sagrados).
- PROIBIDO usar termos de Portugal. Use sempre vocabulário brasileiro acolhedor e magnético.`;

    const prompt = `Gere EXATAMENTE 6 temas virais INÉDITOS e bem diferentes entre si para o YouTube, obedecendo rigorosamente a esta regra de modelo:
${modelSpecificRule}

Categoria base: "${categoria}".
Neste sorteio (#${Date.now() % 10000}), inspire-se especialmente nestes 3 ângulos de alto engajamento no YouTube:
1) ${shuffledAngles[0]}
2) ${shuffledAngles[1]}
3) ${shuffledAngles[2]}

${
  forbiddenList.length > 0
    ? `PROIBIDO SUGERIR QUALQUER HISTÓRIA OU PERSONAGEM PRINCIPAL QUE JÁ ESTEJA NESTA LISTA DE TEMAS JÁ USADOS/ VISTOS:\n- ${forbiddenList.join(
        "\n- "
      )}\nEscolha outros personagens e acontecimentos bíblicos totalmente diferentes dos listados acima!`
    : ""
}

Para cada uma das 6 ideias inéditas, retorne:
- "tema": O título/tema super chamativo pronto para produzir no formato do Modelo ${modelNum}.
- "gancho_curioso": A primeira frase falada nos primeiros 3 segundos (Take 01) para explodir o CTR e prender a retenção.
- "personagem_principal": Nome do personagem bíblico principal.
- "potencial_viral": Por que esse tema está em alta e gera altíssimo CTR no YouTube Brasil.`;

    const response = await generateWithResilience({
      primaryModel: "gemini-3.1-flash-lite",
      fallbackModel: "gemini-3.8-flash",
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 1.05,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              tema: { type: Type.STRING },
              gancho_curioso: { type: Type.STRING },
              personagem_principal: { type: Type.STRING },
              potencial_viral: { type: Type.STRING },
            },
            required: [
              "tema",
              "gancho_curioso",
              "personagem_principal",
              "potencial_viral",
            ],
          },
        },
      },
    });

    const ideas = JSON.parse((response.text ?? "[]").trim());
    return res.json({ success: true, ideas });
  } catch (error: any) {
    console.error("Erro ao buscar ideias:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Não foi possível buscar sugestões agora. Tente novamente em instantes."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});

// Helper to parse any YouTube link (watch, shorts, youtu.be, embed) and fetch public oEmbed metadata
function extractYouTubeInfo(rawUrl: string): {
  videoId: string | null;
  isShorts: boolean;
  canonicalWatchUrl: string;
} {
  const clean = String(rawUrl || "").trim();
  const isShorts = /\/shorts\//i.test(clean);
  const match = clean.match(
    /(?:youtube\.com\/(?:watch\?.*v=|shorts\/|embed\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  const videoId = match?.[1] || null;
  const canonicalWatchUrl = videoId
    ? `https://www.youtube.com/watch?v=${videoId}`
    : clean;
  return { videoId, isShorts, canonicalWatchUrl };
}

async function fetchYouTubeOembedMetadata(rawUrl: string): Promise<{
  videoId: string | null;
  isShorts: boolean;
  canonicalWatchUrl: string;
  title: string;
  authorName: string;
  thumbnailUrl: string;
}> {
  const { videoId, isShorts: urlHasShorts, canonicalWatchUrl } =
    extractYouTubeInfo(rawUrl);
  let isShorts = urlHasShorts;
  let title = "";
  let authorName = "";
  let thumbnailUrl = videoId
    ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    : "";

  if (videoId) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const [oembedResp, shortsProbeResp] = await Promise.all([
        fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(
            canonicalWatchUrl
          )}&format=json`,
          { signal: controller.signal }
        ).catch(() => null),
        !isShorts
          ? fetch(`https://www.youtube.com/shorts/${videoId}`, {
              method: "HEAD",
              redirect: "manual",
              headers: {
                "User-Agent":
                  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
              },
              signal: controller.signal,
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
      clearTimeout(timeout);

      if (oembedResp && oembedResp.ok) {
        const meta: any = await oembedResp.json();
        title = String(meta?.title || "").trim();
        authorName = String(meta?.author_name || "").trim();
        if (meta?.thumbnail_url) {
          thumbnailUrl = String(meta.thumbnail_url);
        }
        if (
          Number(meta?.height) > Number(meta?.width) ||
          /#shorts|\bshorts\b/i.test(title)
        ) {
          isShorts = true;
        }
      }

      // YouTube returns HTTP 200 on /shorts/{id} ONLY when the video is genuinely a Short (16:9 videos return 303 redirect to /watch)
      if (shortsProbeResp && shortsProbeResp.status === 200) {
        isShorts = true;
      }
    } catch {}
  }

  return {
    videoId,
    isShorts,
    canonicalWatchUrl,
    title,
    authorName,
    thumbnailUrl,
  };
}

function buildSpeechStyleDirective(
  effectiveStyle: string,
  tema: string,
  takesCount: number,
  totalSeconds: number
): {
  isPureNarration: boolean;
  styleRuleText: string;
  take01RuleText: string;
  lastTakeRuleText: string;
  closingPromptRuleText: string;
} {
  const penultimateTake = Math.max(2, takesCount - 1);
  const isPureNarration = effectiveStyle === "narracao_100_pura";

  if (effectiveStyle === "narracao_100_pura") {
    return {
      isPureNarration: true,
      styleRuleText:
        "MODO ESCOLHIDO: 📖 100% APENAS NARRAÇÃO PURA (CONTADOR DE HISTÓRIAS DO INÍCIO AO FIM — ZERO PERSONAGENS FALANDO EM CENA). Em TODOS os takes (do Take 01 até ao Último Take), defina obrigatoriamente 'tipo_audio': 'voice_over' e 'personagem_voz': 'Narrador Contador de Histórias'. NENHUM personagem abre a boca para falar na tela: inclua sempre 'no speaking, expressive facial reactions and cinematic 3D action' nos prompts visuais em inglês (PROIBIDO colocar 'saying in Brazilian Portuguese' no prompt_veo_en).",
      take01RuleText: `- TAKE 01 (00s-08s | ABERTURA NARRADA): O Narrador Contador de Histórias abre em off ('voice_over') com um gancho fascinante e envolvente sobre "${tema}", enquanto o Mascote Oficial e o cenário principal aparecem em movimento 3D expressivo sem falar ('no speaking').`,
      lastTakeRuleText: `- TAKE 0${takesCount} (${
        penultimateTake * 8
      }s-${totalSeconds}s | ENCERRAMENTO NARRADO + BOTÕES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da história sorrindo, acenando e apontando para os botões 3D de LIKE e INSCREVER-SE sem falar ('no speaking'), enquanto o Narrador Contador de Histórias faz o convite carinhoso em off ('voice_over') para deixar o like e inscrever-se no canal.`,
      closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descrição física completa do personagem principal da história] stands next to him smiling and waving, no speaking, expressive joyful facial reactions"`,
    };
  }

  if (effectiveStyle === "narracao_oracao_suave") {
    return {
      isPureNarration: false,
      styleRuleText:
        "MODO ESCOLHIDO: 🙏 NARRAÇÃO POÉTICA & ORAÇÃO GUIADA EM OFF ('voice_over'). Nos takes centrais (Take 02 até o Penúltimo Take), os personagens NÃO falam ('no speaking, peaceful and emotional facial expressions'), 'tipo_audio' = 'voice_over', 'personagem_voz' = 'Narrador Contador de Histórias', com locução serena, acolhedora e devocional conduzindo a história e a oração infantil.",
      take01RuleText: `- TAKE 01 (00s-08s | GANCHO ACOLHEDOR): O Mascote Oficial abre o vídeo acolhendo a criança com carinho sobre "${tema}" (lip_sync).`,
      lastTakeRuleText: `- TAKE 0${takesCount} (${
        penultimateTake * 8
      }s-${totalSeconds}s | CHAMADA FINAL CTA + BOTÕES 3D): O Mascote Oficial aparece lado a lado com o personagem principal sorrindo e apontando para os botões 3D de LIKE e INSCREVER-SE (lip_sync).`,
      closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descrição física completa do personagem principal da história] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""`,
    };
  }

  if (effectiveStyle === "voice_over_narrador") {
    return {
      isPureNarration: false,
      styleRuleText:
        "MODO ESCOLHIDO: 🎙️ NARRAÇÃO EM OFF DA HISTÓRIA + MASCOTE NA ABERTURA E FINAL. Nos takes centrais da história (Take 02 até o Penúltimo Take), os personagens NÃO falam ('no speaking, expressive facial reactions and cinematic 3D action'), 'tipo_audio' = 'voice_over', 'personagem_voz' = 'Narrador Contador de Histórias', e a história é contada integralmente por um Narrador em off. Apenas no Take 01 e no Último Take o Mascote Oficial fala diretamente para a câmara ('lip_sync').",
      take01RuleText: `- TAKE 01 (00s-08s | GANCHO DE ALTO CTR): O Mascote Oficial abre o vídeo com uma pergunta ou revelação magnética sobre "${tema}" que prende a criança nos primeiros 3 segundos (lip_sync).`,
      lastTakeRuleText: `- TAKE 0${takesCount} (${
        penultimateTake * 8
      }s-${totalSeconds}s | CHAMADA FINAL CTA + BOTÕES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da história sorrindo e apontando para os botões 3D de LIKE e INSCREVER-SE, pedindo o like e a inscrição (lip_sync).`,
      closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descrição física completa do personagem principal da história] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""`,
    };
  }

  if (effectiveStyle === "lip_sync_1a_pessoa") {
    return {
      isPureNarration: false,
      styleRuleText:
        "MODO ESCOLHIDO: 🗣️ 1ª PESSOA (O PRÓPRIO PERSONAGEM CONTA A SUA HISTÓRIA / LIP-SYNC). Nos takes do meio (Take 02 até o Penúltimo Take), o próprio personagem bíblico olha diretamente para a câmara em 1ª pessoa ('Eu sou...') e relata a sua aventura falando em PT-BR ('talking directly to camera, saying in Brazilian Portuguese (PT-BR): \"...\"', 'tipo_audio' = 'lip_sync').",
      take01RuleText: `- TAKE 01 (00s-08s | GANCHO DE ALTO CTR): O Mascote Oficial abre o vídeo apresentando o convidado bíblico ou fazendo uma pergunta irresistível sobre "${tema}" (lip_sync).`,
      lastTakeRuleText: `- TAKE 0${takesCount} (${
        penultimateTake * 8
      }s-${totalSeconds}s | CHAMADA FINAL CTA + BOTÕES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da história sorrindo e apontando para os botões 3D de LIKE e INSCREVER-SE, pedindo o like e a inscrição (lip_sync).`,
      closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descrição física completa do personagem principal da história] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""`,
    };
  }

  if (effectiveStyle === "dialogo_100_personagens") {
    return {
      isPureNarration: false,
      styleRuleText:
        "MODO ESCOLHIDO: 🎭 100% DIÁLOGO VIVO DOS PERSONAGENS (LIP-SYNC EM TODOS OS TAKES). Todos os takes são conduzidos pelas falas diretas e expressivas dos personagens da história em cena ('saying in Brazilian Portuguese (PT-BR): \"...\"', 'tipo_audio' = 'lip_sync').",
      take01RuleText: `- TAKE 01 (00s-08s | GANCHO DE ALTO CTR): O Mascote Oficial abre o vídeo com uma pergunta ou revelação magnética sobre "${tema}" que prende a criança nos primeiros 3 segundos (lip_sync).`,
      lastTakeRuleText: `- TAKE 0${takesCount} (${
        penultimateTake * 8
      }s-${totalSeconds}s | CHAMADA FINAL CTA + BOTÕES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da história sorrindo e apontando para os botões 3D de LIKE e INSCREVER-SE, pedindo o like e a inscrição (lip_sync).`,
      closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descrição física completa do personagem principal da história] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""`,
    };
  }

  // Default: dialogo_misto
  return {
    isPureNarration: false,
    styleRuleText:
      "MODO ESCOLHIDO: 🎬 MISTO CINEMATOGRÁFICO (NARRADOR EM OFF + DIÁLOGO DOS PERSONAGENS). Combine takes narrados em off ('voice_over', 'no speaking') para situar a história com takes onde os personagens falam diretamente nos momentos mais emocionantes ('lip_sync').",
    take01RuleText: `- TAKE 01 (00s-08s | GANCHO DE ALTO CTR): O Mascote Oficial abre o vídeo com uma pergunta ou revelação magnética sobre "${tema}" que prende a criança nos primeiros 3 segundos (lip_sync).`,
    lastTakeRuleText: `- TAKE 0${takesCount} (${
      penultimateTake * 8
    }s-${totalSeconds}s | CHAMADA FINAL CTA + BOTÕES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da história sorrindo e apontando para os botões 3D de LIKE e INSCREVER-SE, pedindo o like e a inscrição (lip_sync).`,
    closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descrição física completa do personagem principal da história] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""`,
  };
}

// Endpoint 1.5: Analisador de Vídeo de Referência do YouTube (Engenharia Reversa Criativa)
app.post("/api/youstory/analyze-youtube-reference", jsonLimitSmall, async (req, res) => {
  try {
    const { youtubeUrl, temaOpcional = "" } = req.body;
    const cleanUrl = String(youtubeUrl || "").trim();
    if (!cleanUrl) {
      return res.status(400).json({
        success: false,
        error: "Cole um link válido de vídeo ou Short do YouTube.",
      });
    }

    const meta = await fetchYouTubeOembedMetadata(cleanUrl);
    if (!meta.videoId) {
      return res.status(400).json({
        success: false,
        error:
          "Não foi possível identificar o ID do vídeo neste link do YouTube. Use um link como youtube.com/watch?v=... ou youtube.com/shorts/...",
      });
    }

    const analysisSchema = {
      type: Type.OBJECT,
      properties: {
        tema_sugerido_ptbr: { type: Type.STRING },
        resumo_adaptacao_historia_ptbr: { type: Type.STRING },
        estilo_narracao_sugerido: {
          type: Type.STRING,
          description:
            "narracao_100_pura, voice_over_narrador, narracao_oracao_suave, lip_sync_1a_pessoa, dialogo_misto, ou dialogo_100_personagens",
        },
        modelo_sugerido: { type: Type.INTEGER },
        proporcao_sugerida: { type: Type.STRING },
        takes_sugeridos: { type: Type.INTEGER },
        formula_viral_resumo: { type: Type.STRING },
        instrucao_clonagem_estilo: { type: Type.STRING },
      },
      required: [
        "tema_sugerido_ptbr",
        "resumo_adaptacao_historia_ptbr",
        "estilo_narracao_sugerido",
        "modelo_sugerido",
        "proporcao_sugerida",
        "takes_sugeridos",
        "formula_viral_resumo",
        "instrucao_clonagem_estilo",
      ],
    };

    const promptText = `Você é o Diretor Criativo do canal infantil cristão 3D Pixar "Mundo Encantado (YouStoryAI)" (público 2 a 8 anos, 100% PT-BR).
Analise este vídeo de referência do YouTube:
- Link: ${meta.canonicalWatchUrl} (${
      meta.isShorts
        ? "Detectado como YouTube Shorts Vertical 9:16"
        : "Vídeo do YouTube"
    })
- Título Original Detectado: "${meta.title || "Vídeo de Referência YouTube"}"
- Canal de Origem: "${meta.authorName || "Canal YouTube"}"
${
  temaOpcional
    ? `- Tema solicitado pelo utilizador para adaptar com esta referência: "${temaOpcional}"`
    : ""
}

Sua tarefa é fazer uma Engenharia Reversa Criativa (sem plágio) para criarmos uma versão 100% original e inédita no universo 3D Pixar do Mundo Encantado adaptada à HISTÓRIA, TEMA, FORMATO e ESTILO NARRATIVO deste vídeo:
1. "tema_sugerido_ptbr": O tema central da história adaptado em PT-BR (ex: se o vídeo é "Jesus loves the kids | Let the little children come to me", sugira "Jesus e o Abraço das Crianças: Deixai Vir a Mim os Pequeninos", ou adapte para "${temaOpcional}" se foi informado).
2. "resumo_adaptacao_historia_ptbr": Descreva em 1 a 2 frases em PT-BR o arco da história que vamos criar (como começa, o momento mais emocionante da cena e a lição de amor/fé) para o utilizador poder editar se quiser.
3. "estilo_narracao_sugerido": Escolha entre "narracao_100_pura" (100% apenas narrador contando a história), "voice_over_narrador" (narrador na história + mascote), "narracao_oracao_suave" (oração/devocional em off), "lip_sync_1a_pessoa" (personagem falando em 1ª pessoa), "dialogo_misto" ou "dialogo_100_personagens".
4. "proporcao_sugerida": Se for um Short ou vídeo curto vertical, retorne OBRIGATORIAMENTE "9:16". Caso seja um filme longo horizontal, retorne "16:9".
5. "takes_sugeridos": Se for Short ("9:16"), retorne 6 (48 segundos) ou 5 (40 segundos). Se for horizontal longo ("16:9"), retorne 12 ou 15.
6. "modelo_sugerido": Se "9:16", retorne 4 (Short Narrativo 48s) ou 5 (Short Curiosidade 40s). NUNCA sugira Modelo 1 para um Short 9:16! Se "16:9", retorne 1, 2 ou 3.
7. "formula_viral_resumo": Explique em 2 frases curtas (PT-BR) como funciona o gancho, a emoção visual e o ritmo deste vídeo.
8. "instrucao_clonagem_estilo": Diretrizes detalhadas para o nosso Roteirista criar uma história parecida com a deste vídeo (mesmo clima emocional, tipo de cenas, ritmo e lição), adaptada ao universo 3D Pixar do Mundo Encantado.`;

    const response = await generateWithResilience({
      primaryModel: "gemini-3.1-flash-lite",
      fallbackModel: "gemini-3.8-flash",
      contents: promptText,
      config: {
        responseMimeType: "application/json",
        responseSchema: analysisSchema,
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim());
    const finalIsShorts =
      meta.isShorts || parsed.proporcao_sugerida === "9:16";
    const finalProporcao: "9:16" | "16:9" = finalIsShorts ? "9:16" : "16:9";
    const finalTakes = finalIsShorts
      ? parsed.takes_sugeridos === 5
        ? 5
        : 6
      : Number(parsed.takes_sugeridos) >= 8
      ? Number(parsed.takes_sugeridos)
      : 12;
    const finalModelo = finalIsShorts
      ? parsed.modelo_sugerido === 5
        ? 5
        : 4
      : parsed.modelo_sugerido >= 1 && parsed.modelo_sugerido <= 3
      ? parsed.modelo_sugerido
      : 1;

    return res.json({
      success: true,
      reference: {
        videoId: meta.videoId,
        url: meta.canonicalWatchUrl,
        title: meta.title || parsed.tema_sugerido_ptbr || "Vídeo de Referência",
        authorName: meta.authorName || "YouTube",
        thumbnailUrl: meta.thumbnailUrl,
        isShorts: finalIsShorts,
        ...parsed,
        proporcao_sugerida: finalProporcao,
        takes_sugeridos: finalTakes,
        modelo_sugerido: finalModelo,
      },
    });
  } catch (error: any) {
    console.error("Erro ao analisar link do YouTube:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Não foi possível analisar o link do YouTube agora. Tente novamente."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});

// Endpoint 2: Motor Central de Produção (Agentes 1 a 6) -> Entrega os 5 Blocos + JSON Oficial
app.post("/api/youstory/generate", jsonLimitGenerate, async (req, res) => {
  try {
    const {
      tema: rawTema,
      modelo = 5,
      estiloNarracao = "auto_modelo",
      estiloVisual = "disney_pixar_3d",
      modoVoz = "Modo C (100% Diálogo)",
      opcaoModelo5 = "Opção 2 (Em Primeira Pessoa / Lip-Sync)",
      youtubeReferenceUrl = "",
      youtubeReferenceAnalysis = null,
      youtubeCustomProporcao,
      youtubeCustomTakesCount,
      youtubeAdaptationNotes = "",
      customModelConfig,
    } = req.body;

    const effectiveVisualStyle = resolveVisualStyleDirective(
      estiloVisual && estiloVisual !== "auto_modelo"
        ? estiloVisual
        : customModelConfig?.estiloVisual || "disney_pixar_3d"
    );

    let tema = String(rawTema || "").trim();
    const cleanYtUrl = String(youtubeReferenceUrl || "").trim();
    let ytMeta: Awaited<ReturnType<typeof fetchYouTubeOembedMetadata>> | null =
      null;

    if (cleanYtUrl) {
      ytMeta = await fetchYouTubeOembedMetadata(cleanYtUrl);
      if (!tema) {
        tema =
          String(youtubeReferenceAnalysis?.tema_sugerido_ptbr || "").trim() ||
          (ytMeta.title
            ? `História Inspirada em: ${ytMeta.title}`
            : "História Bíblica Infantil Inspirada em Referência do YouTube");
      }
    }

    if (!tema) {
      return res.status(400).json({
        error:
          "Digite um tema para a história ou cole um link de vídeo do YouTube como modelo.",
      });
    }

    const modelNum = Number(modelo) || 5;
    const defaultIsVertical = modelNum === 4 || modelNum === 5;
    const proporcao: "16:9" | "9:16" =
      cleanYtUrl &&
      (youtubeCustomProporcao === "9:16" || youtubeCustomProporcao === "16:9")
        ? youtubeCustomProporcao
        : cleanYtUrl &&
          (youtubeReferenceAnalysis?.proporcao_sugerida === "9:16" ||
            ytMeta?.isShorts)
        ? "9:16"
        : customModelConfig?.proporcao === "9:16" ||
          customModelConfig?.proporcao === "16:9"
        ? customModelConfig.proporcao
        : defaultIsVertical
        ? "9:16"
        : "16:9";
    const isVertical = proporcao === "9:16";
    const aspectPrefix = isVertical
      ? "Vertical 9:16 aspect ratio"
      : "16:9 widescreen aspect ratio";

    // Resolve the effective speech/narration style with explicit user selection taking top priority
    const validSpeechStyles = [
      "narracao_100_pura",
      "voice_over_narrador",
      "narracao_oracao_suave",
      "lip_sync_1a_pessoa",
      "dialogo_misto",
      "dialogo_100_personagens",
    ];
    let effectiveSpeechStyle = "dialogo_misto";
    if (validSpeechStyles.includes(estiloNarracao)) {
      effectiveSpeechStyle = estiloNarracao;
    } else if (
      cleanYtUrl &&
      youtubeReferenceAnalysis?.estilo_narracao_sugerido &&
      validSpeechStyles.includes(
        youtubeReferenceAnalysis.estilo_narracao_sugerido
      )
    ) {
      effectiveSpeechStyle = youtubeReferenceAnalysis.estilo_narracao_sugerido;
    } else if (
      customModelConfig?.estiloFala &&
      validSpeechStyles.includes(customModelConfig.estiloFala)
    ) {
      effectiveSpeechStyle = customModelConfig.estiloFala;
    } else if (modelNum === 3) {
      effectiveSpeechStyle = "narracao_oracao_suave";
    } else if (modelNum === 2 || modelNum === 4) {
      effectiveSpeechStyle = "lip_sync_1a_pessoa";
    } else if (modelNum === 5) {
      effectiveSpeechStyle = opcaoModelo5.includes("Narração")
        ? "voice_over_narrador"
        : "lip_sync_1a_pessoa";
    } else {
      effectiveSpeechStyle = modoVoz.includes("Narrador")
        ? "voice_over_narrador"
        : modoVoz.includes("Misto")
        ? "dialogo_misto"
        : "dialogo_100_personagens";
    }

    const defaultTakesByModel: Record<number, number> = {
      1: 15,
      2: 12,
      3: 12,
      4: 6,
      5: 5,
    };
    const customTakesCount =
      cleanYtUrl && Number(youtubeCustomTakesCount) >= 3
        ? Math.min(18, Math.max(3, Number(youtubeCustomTakesCount)))
        : cleanYtUrl && Number(youtubeReferenceAnalysis?.takes_sugeridos) >= 3
        ? Math.min(
            18,
            Math.max(3, Number(youtubeReferenceAnalysis.takes_sugeridos))
          )
        : Number(customModelConfig?.takesCount) ||
          defaultTakesByModel[modelNum] ||
          6;
    const totalSeconds = customTakesCount * 8;
    const penultimateTake = Math.max(2, customTakesCount - 1);

    const speechDirective = buildSpeechStyleDirective(
      effectiveSpeechStyle,
      tema,
      customTakesCount,
      totalSeconds
    );

    const takesCountRule = cleanYtUrl
      ? `MODO ESPECIAL ATIVO: VÍDEO BASEADO EM MODELO DO YOUTUBE (Proporção ${proporcao} | EXATAMENTE ${customTakesCount} Takes de 8s = ${totalSeconds} Segundos no total):
DIRETIVA OBRIGATÓRIA DE NARRAÇÃO / ESTILO DE FALA (PRIORIDADE MÁXIMA):
${speechDirective.styleRuleText}

COMO ADAPTAR A HISTÓRIA AO VÍDEO MODELO DO YOUTUBE:
- Adapte a história "${tema}" seguindo fielmente o clima emocional, ritmo de cenas e estilo narrativo do vídeo de referência!
${
  youtubeAdaptationNotes
    ? `- Notas de Adaptação da História definidas pelo utilizador: ${youtubeAdaptationNotes}`
    : youtubeReferenceAnalysis?.resumo_adaptacao_historia_ptbr
    ? `- Arco da História a Desenvolver: ${youtubeReferenceAnalysis.resumo_adaptacao_historia_ptbr}`
    : ""
}
ARQUITETURA ELÁSTICA OBRIGATÓRIA PARA CABER EXATAMENTE EM ${customTakesCount} TAKES (${totalSeconds}s) SEM CORTAR A HISTÓRIA:
${speechDirective.take01RuleText}
- TAKES DO MEIO (Take 02 até Take 0${penultimateTake}): Você tem exatos ${
          customTakesCount - 2
        } takes centrais para desenvolver a história COMPLETA inspirada na referência (Início envolvente -> Clímax emocionante -> Conclusão e lição de amor/fé clara no Take 0${penultimateTake}). NUNCA deixe a história incompleta ou cortada no meio!
${speechDirective.lastTakeRuleText}`
      : `MODELO ${modelNum} CONFIGURADO (${
          customModelConfig?.nome || `Modelo ${modelNum}`
        } | Proporção ${proporcao} | EXATAMENTE ${customTakesCount} Takes de 8s = ${totalSeconds} Segundos no total):
CONCEITO DO MODELO: ${
          customModelConfig?.conceitoInstrucao ||
          "História bíblica e moral em 3D Pixar com gancho forte nos primeiros 3 segundos, desenvolvimento emocionante e chamada final."
        }
DIRETIVA OBRIGATÓRIA DE NARRAÇÃO / ESTILO DE FALA (PRIORIDADE MÁXIMA):
${speechDirective.styleRuleText}
${
  customModelConfig?.gemCompetencia
    ? `\nCOMPETÊNCIA BASE DO MODELO (GEM):\n${customModelConfig.gemCompetencia}\n(Nota: Respeite sempre a DIRETIVA OBRIGATÓRIA DE NARRAÇÃO acima caso ela peça 100% Apenas Narração ou outro estilo específico!)\n`
    : ""
}
ARQUITETURA ELÁSTICA OBRIGATÓRIA PARA CABER EXATAMENTE EM ${customTakesCount} TAKES (${totalSeconds}s) SEM CORTAR A HISTÓRIA:
${speechDirective.take01RuleText}
- TAKES DO MEIO (Take 02 até Take 0${penultimateTake}): Você tem exatos ${
          customTakesCount - 2
        } takes centrais para contar a história COMPLETA (Início do acontecimento -> Clímax visual emocionante -> Conclusão e lição moral/espiritual clara no Take 0${penultimateTake}). NUNCA deixe a história incompleta ou cortada no meio!
${speechDirective.lastTakeRuleText}`;

    const youtubeReferenceBlock = cleanYtUrl
      ? `\n[MODELO DE REFERÊNCIA YOUTUBE — ADAPTAR HISTÓRIA, FÓRMULA E ESTILO NARRATIVO (ZERO PLÁGIO)]:
- Link de Referência fornecido pelo utilizador: ${
          ytMeta?.canonicalWatchUrl || cleanYtUrl
        }
${
  ytMeta?.title
    ? `- Título Original do Vídeo de Referência: "${ytMeta.title}" (Canal: ${
        ytMeta.authorName || "YouTube"
      })`
    : ""
}
${
  youtubeReferenceAnalysis?.formula_viral_resumo
    ? `- Fórmula Viral Detectada: ${youtubeReferenceAnalysis.formula_viral_resumo}`
    : ""
}
${
  youtubeAdaptationNotes
    ? `- Adaptação da História Solicitada: ${youtubeAdaptationNotes}`
    : youtubeReferenceAnalysis?.resumo_adaptacao_historia_ptbr
    ? `- Resumo da Adaptação da História: ${youtubeReferenceAnalysis.resumo_adaptacao_historia_ptbr}`
    : ""
}
${
  youtubeReferenceAnalysis?.instrucao_clonagem_estilo
    ? `- Diretriz de Clonagem Criativa: ${youtubeReferenceAnalysis.instrucao_clonagem_estilo}`
    : "- Analise a estrutura de gancho, ritmo de cortes, estilo de narrativa e gatilhos emocionais deste vídeo de referência e crie uma história parecida, 100% original e inédita para o tema abaixo no universo 3D Pixar do Mundo Encantado."
}\n`
      : "";

    const systemInstruction = `Você é o motor central de produção do canal "Mundo Encantado (YouStoryAI)", especializado em criar roteiros, prompts de geração de vídeo em movimento para Google Veo / Omni Flash no estilo visual infantil selecionado (${effectiveVisualStyle.labelPtbr} -> "${effectiveVisualStyle.styleTagEn}"), locuções e SEO para o público infantil (2 a 8 anos).

REGRAS DE OURO INEGOCIÁVEIS (OBRIGATÓRIO CUMPRIR 100%):
1. IDIOMA 100% PORTUGUÊS DO BRASIL (PT-BR):
   - Todas as falas, narrações, títulos, descrições e tags devem ser estritamente em PT-BR natural e infantil.
   - PROIBIDO usar termos de Portugal (PT-PT) como "apanhei-te", "estás a orar", "inscrevam-se", "gosto", "ecrã".
   - USE SEMPRE: "Te peguei", "você está orando", "deixa o seu like e se inscreve no canal".
   - ${
     speechDirective.isPureNarration
       ? "MODO 100% APENAS NARRAÇÃO ATIVO: Todos os takes devem ter tipo_audio = 'voice_over' e personagem_voz = 'Narrador Contador de Histórias'. NUNCA coloque 'saying in Brazilian Portuguese' dentro do prompt_veo_en; coloque sempre 'no speaking, expressive facial reactions and cinematic action'."
       : 'Nos prompts visuais em inglês que possuam fala direta do personagem (tipo_audio = "lip_sync"), inclua obrigatoriamente no final da ação: saying in Brazilian Portuguese (PT-BR): "[fala exata em PT-BR]". Já nos takes narrados em off (tipo_audio = "voice_over"), coloque "no speaking, expressive facial reactions".'
   }

2. ESTRUTURA DE PROMPTS (VISUAL EM EN COM MOVIMENTO NO ESTILO "${effectiveVisualStyle.labelPtbr}" + FALA/NARRAÇÃO EM PT-BR):
   - Todo o cenário, iluminação, câmera, movimento físico dos personagens (walking, waving, smiling, pointing, expressive hand gestures, dynamic animation) e roupas devem ser descritos em Inglês (EN) detalhado começando obrigatoriamente com "${aspectPrefix}, ${effectiveVisualStyle.styleTagEn}, ".
   - O texto falado ou narrado em Português do Brasil (PT-BR) vai em "fala_ptbr".

3. DURAÇÃO EXATA DE 8 SEGUNDOS POR TAKE:
   - Cada take equivale a uma geração de vídeo de 8 segundos (duracao_segundos = 8).
   - As falas ou narrações de cada take devem ser curtas (1 a 2 frases rápidas, máximo 18 a 22 palavras) para caberem perfeitamente dentro dos 8 segundos sem cortar.

4. MASCOTE OFICIAL DO CANAL (DESCRIÇÃO FIXA OBRIGATÓRIA ADAPTADA AO ESTILO VISUAL):
   - Sempre que o Mascote aparecer (Obrigatório no Take 01 e no Último Take de todos os vídeos), use EXATAMENTE este prompt base:
     ${effectiveVisualStyle.mascotPromptEn}

5. REGRA DE ABERTURA E FECHAMENTO (CTA FINAL):
   - TAKE 01 (Abertura): O Mascote Oficial abre sempre o vídeo dando boas-vindas ou aparecendo no gancho inicial sobre o tema.
   - ÚLTIMO TAKE (Fechamento + CTA + Botões 3D): O Mascote Oficial aparece JUNTO com o(s) personagem(ns) principal(is) da história no cenário final, sorrindo e acenando, enquanto o Mascote aponta para os botões 3D na tela.
   - Trecho obrigatório no prompt_veo_en do último take:
     ${speechDirective.closingPromptRuleText}

6. CONSISTÊNCIA VISUAL EXTREMA (ZERO REFERÊNCIAS CRUZADAS):
   - A API de vídeo não tem memória entre um take e outro.
   - NUNCA escreva "the same boy", "the same room", "he continues walking", "o mesmo menino".
   - Em TODOS os takes (do 1 ao último), você DEVE repetir a descrição física completa em Inglês de cada personagem presente na cena (idade, cabelo, olhos, roupa, cores) e a descrição completa do ambiente/iluminação.

7. REGRA OFICIAL DA THUMBNAIL EM 3 ZONAS DE ALTÍSSIMO CTR (PADRÃO OBRIGATÓRIO EM TODOS OS MODELOS 1 A 5):
   - Proporção obrigatória: "${aspectPrefix}".
   - Crie um "titulo_capa_ptbr" curto, explosivo e muito chamativo em MAIÚSCULAS (4 a 7 palavras em PT-BR de acordo com o tema do vídeo, ex: "SANSÃO: O HOMEM MAIS FORTE DA BÍBLIA!", "NOÉ: A ARCA GIGANTE DE DEUS!", "DAVI: O MENINO QUE VENCEU O GIGANTE!", "JONAS E O GRANDE PEIXE!").
   - O "prompt_en" da Thumbnail DEVE seguir obrigatoriamente o layout de Póster 3D Disney/Pixar dividido em 3 zonas:
     1) TOP ZONE (Topo da Imagem): Nuvens brancas fofas e estrelas douradas 3D brilhantes no céu azul vibrante com o logo 3D colorido gigante "MUNDO ENCANTADO" (palavra "MUNDO" em amarelo ouro em cima e "ENCANTADO" colorido arco-íris embaixo) + o nosso menino Mascote (6 anos, cabelo castanho cacheado, camiseta amarela) espiando alegremente na nuvem superior esquerda fazendo sinal de "joinha" (thumbs-up).
     2) CENTER ZONE (Centro em Destaque): O personagem bíblico principal da história em pose épica, carismática e expressiva em 3D Pixar no centro da cena + o nosso menino Mascote (cabelo castanho cacheado, camiseta amarela) no canto inferior direito olhando para o personagem principal com expressão de pura admiração e encantamento (olhos grandes brilhando e as duas mãozinhas nas bochechas).
     3) BOTTOM ZONE (Placa de Madeira na Base com Título 3D): Na parte inferior da capa, uma placa rústica de madeira iluminada trazendo escrito em letras 3D gigantes o "titulo_capa_ptbr" em amarelo ouro brilhante e branco com contorno vermelho vibrante ("a rustic wooden plank sign board at the bottom featuring the giant 3D title '[titulo_capa_ptbr]' in glossy golden-yellow and white 3D letters with a thick vibrant red 3D outline").

8. SUPER SEO VIRAL YOUTUBE & SHORTS (AGENTE 5 TURBINADO):
   - Títulos (3 opções): Crie títulos magnéticos de altíssimo CTR em PT-BR (máximo 85 caracteres), usando gatilhos de curiosidade e emoção infantil/familiar.${
     isVertical ? ' Inclua "#Shorts" no final do título principal.' : ""
   }
   - Descrição Completa e Profissional (mínimo de 140 palavras em PT-BR):
     1) Primeiras 2 linhas com Gancho Forte + Palavras-Chave Principais (aparecem na pesquisa do YouTube).
     2) Sinopse envolvente da história bíblica/moral para pais e crianças (usando termos buscados como "Histórias Bíblicas Infantis", "Desenho Bíblico 3D", "Mundo Encantado", "Ensinamentos de Jesus para Crianças").
     3) ✨ "O que as crianças aprendem neste vídeo:" (3 pontos curtos com emojis sobre fé, amor, coragem ou partilha).
     4) ⏱️ Capítulos do Vídeo (ex: 00:00 Abertura Mundo Encantado | 00:08 A História Bíblica | 00:32 Deixe seu Like e Inscreva-se!).
     5) 💬 Pergunta interativa para incentivar comentários e 🔔 chamada carinhosa para se inscrever no canal Mundo Encantado.
     6) As hashtags oficiais no rodapé da descrição.
   - Tags (exatas 15 tags): Misture palavras-chave de cauda curta e cauda longa de alto volume de busca no YouTube Brasil (ex: historias biblicas para criancas, desenho biblico 3d pixar, mundo encantado, milagres de jesus infantil, desenho cristao infantil, etc.).
   - Hashtags (6 hashtags): Sempre inclua #MundoEncantado #HistoriasBiblicasInfantis #DesenhoBiblico3D #JesusParaCriancas${
     isVertical ? " #Shorts #YouTubeShorts" : " #DesenhoInfantil #BibliaParaCriancas"
   }.`;

    const userPrompt = `Produza o pacote completo e autônomo para o tema: "${tema}".
${youtubeReferenceBlock}
Configuração do Modelo e Estilo de Narração:
${takesCountRule}

Entregue o JSON rigorosamente estruturado contendo:
- modelo: ${modelNum}
- proporcao: "${proporcao}"
- personagens: Lista com o Mascote Mundo Encantado + personagens da história (nome, prompt_fisico_en completo em estilo 3D Pixar/Disney e perfil_voz_ptbr).
- takes: Lista completa de takes de 8 segundos seguindo todas as regras de ouro, repetindo a descrição física integral dos personagens em cada prompt_veo_en (zero referências cruzadas) e descrevendo ações e movimentos vivos em 3D.
- seo: 3 títulos magnéticos de alto CTR em PT-BR, descrição completa e rica em SEO (com gancho, sinopse, lição de fé, capítulos 00:00 e chamada de inscrição), exatas 15 tags estratégicas de alto volume de busca em PT-BR e 6 hashtags virais.
- thumbnail: aspect_ratio ("${proporcao}"), titulo_capa_ptbr (título curto e chamativo em MAIÚSCULAS para a placa de madeira da capa, ex: "SANSÃO: O HOMEM MAIS FORTE DA BÍBLIA!"), prompt_en completo com as 3 Zonas Obrigatórias (Topo com logo "MUNDO ENCANTADO" + Mascote fazendo joinha, Centro com Herói + Mascote admirado com mãozinhas no rosto, Base com placa de madeira e o titulo_capa_ptbr em letras 3D amarelas/brancas com contorno vermelho), e ideia_visual_ptbr.`;

    const generationConfig = {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          modelo: { type: Type.INTEGER },
          proporcao: { type: Type.STRING },
          personagens: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                nome: { type: Type.STRING },
                prompt_fisico_en: { type: Type.STRING },
                perfil_voz_ptbr: { type: Type.STRING },
              },
              required: ["nome", "prompt_fisico_en", "perfil_voz_ptbr"],
            },
          },
          takes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                numero_take: { type: Type.INTEGER },
                duracao_segundos: { type: Type.INTEGER },
                tipo_audio: {
                  type: Type.STRING,
                  description: "lip_sync ou voice_over",
                },
                personagem_voz: {
                  type: Type.STRING,
                  description: "Nome do personagem que fala ou Narrador",
                },
                prompt_veo_en: { type: Type.STRING },
                fala_ptbr: { type: Type.STRING },
              },
              required: [
                "numero_take",
                "duracao_segundos",
                "tipo_audio",
                "personagem_voz",
                "prompt_veo_en",
                "fala_ptbr",
              ],
            },
          },
          seo: {
            type: Type.OBJECT,
            properties: {
              titulos: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              descricao: { type: Type.STRING },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              hashtags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ["titulos", "descricao", "tags", "hashtags"],
          },
          thumbnail: {
            type: Type.OBJECT,
            properties: {
              aspect_ratio: { type: Type.STRING },
              titulo_capa_ptbr: { type: Type.STRING },
              prompt_en: { type: Type.STRING },
              ideia_visual_ptbr: { type: Type.STRING },
            },
            required: [
              "aspect_ratio",
              "titulo_capa_ptbr",
              "prompt_en",
              "ideia_visual_ptbr",
            ],
          },
        },
        required: [
          "modelo",
          "proporcao",
          "personagens",
          "takes",
          "seo",
          "thumbnail",
        ],
      },
    };

    let response;
    if (ytMeta?.videoId && !youtubeReferenceAnalysis) {
      try {
        response = await generateWithResilience({
          primaryModel: "gemini-3.8-flash",
          fallbackModel: "gemini-3.1-flash-lite",
          contents: [
            {
              fileData: {
                fileUri: ytMeta.canonicalWatchUrl,
                mimeType: "video/*",
              },
            },
            { text: userPrompt },
          ],
          config: generationConfig,
        });
      } catch {
        response = await generateWithResilience({
          primaryModel: "gemini-3.8-flash",
          fallbackModel: "gemini-3.1-flash-lite",
          contents: userPrompt,
          config: generationConfig,
        });
      }
    } else {
      response = await generateWithResilience({
        primaryModel: "gemini-3.8-flash",
        fallbackModel: "gemini-3.1-flash-lite",
        contents: userPrompt,
        config: generationConfig,
      });
    }

    const parsed = JSON.parse((response.text ?? "{}").trim());

    if (Array.isArray(parsed.takes) && parsed.takes.length > 0) {
      const totalTakesLen = parsed.takes.length;
      parsed.takes = parsed.takes.map((t: any, idx: number) => {
        const isFirstOrLast = idx === 0 || idx === totalTakesLen - 1;
        let tipoAudio = t.tipo_audio;
        let personagemVoz = t.personagem_voz;
        let promptVeoEn = String(t.prompt_veo_en || "");

        // Enforce 100% Pure Narration across ALL takes when requested
        if (effectiveSpeechStyle === "narracao_100_pura") {
          tipoAudio = "voice_over";
          personagemVoz = "Narrador Contador de Histórias";
          promptVeoEn = promptVeoEn
            .replace(
              /,?\s*saying in Brazilian Portuguese \(PT-BR\):\s*"[^"]*"/gi,
              ", no speaking, expressive facial reactions"
            )
            .replace(
              /,?\s*talking directly to (the )?camera/gi,
              ", expressive cinematic 3D action, no speaking"
            );
          if (!/no speaking/i.test(promptVeoEn)) {
            promptVeoEn = `${promptVeoEn.replace(/\.?\s*$/, "")}, no speaking, expressive facial reactions.`;
          }
        } else if (
          (effectiveSpeechStyle === "voice_over_narrador" ||
            effectiveSpeechStyle === "narracao_oracao_suave") &&
          !isFirstOrLast
        ) {
          tipoAudio = "voice_over";
          if (
            !personagemVoz ||
            !String(personagemVoz).toLowerCase().includes("narrador")
          ) {
            personagemVoz = "Narrador Contador de Histórias";
          }
          promptVeoEn = promptVeoEn.replace(
            /,?\s*saying in Brazilian Portuguese \(PT-BR\):\s*"[^"]*"/gi,
            ", no speaking, expressive facial reactions"
          );
        } else if (effectiveSpeechStyle === "dialogo_100_personagens") {
          tipoAudio = "lip_sync";
        }

        return {
          ...t,
          numero_take: idx + 1,
          duracao_segundos: 8,
          tipo_audio: tipoAudio,
          personagem_voz: personagemVoz,
          prompt_veo_en: promptVeoEn,
        };
      });
    }

    if (parsed.thumbnail) {
      const coverTitle = deriveImpactCoverTitlePtbr(
        tema,
        parsed.thumbnail.titulo_capa_ptbr
      );
      parsed.thumbnail.titulo_capa_ptbr = coverTitle;
      parsed.thumbnail.aspect_ratio = proporcao;
      parsed.thumbnail.prompt_en = enforceOfficial3ZonePosterPrompt(
        parsed.thumbnail.prompt_en || "",
        coverTitle,
        proporcao,
        effectiveVisualStyle.id
      );
    }

    return res.json({
      success: true,
      generatedAt: new Date().toISOString(),
      resolvedTema: tema,
      effectiveSpeechStyle,
      effectiveVisualStyle: effectiveVisualStyle.id,
      data: parsed,
    });
  } catch (error: any) {
    console.error("Erro na geração YouStoryAI:", error);
    const formatted = formatApiErrorResponse(
      error,
      "O servidor de IA está com alta demanda temporária. Tente novamente em alguns segundos."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});

// Endpoint 3: Agente 4 — Síntese de Locução PT-BR Infantil (WAV 24kHz) com Cache Inteligente
app.post("/api/youstory/tts", jsonLimitStandard, async (req, res) => {
  try {
    const {
      text,
      voiceName = "Puck",
      perfilVoz = "Voz infantil alegre, entusiasmada, acolhedora, sotaque Brasileiro (PT-BR)",
    } = req.body;

    if (!text || typeof text !== "string") {
      return res
        .status(400)
        .json({ error: "O texto da fala em PT-BR é obrigatório." });
    }

    const cacheKey = `${voiceName}::${text.trim()}`;
    if (ttsCache.has(cacheKey)) {
      return res.json({
        success: true,
        audioDataUrl: ttsCache.get(cacheKey),
        voiceName,
        cached: true,
      });
    }

    const response = await generateWithResilience({
      primaryModel: "gemini-3.8-flash-lite-tts",
      contents: [
        {
          role: "user",
          parts: [
            {
              text,
              speechMetadata: {
                style: `Português do Brasil (PT-BR) natural e expressivo para público infantil. ${perfilVoz}`,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: [
                "Puck",
                "Kore",
                "Zephyr",
                "Charon",
                "Fenrir",
              ].includes(voiceName)
                ? voiceName
                : "Puck",
            },
          },
        },
      },
    });

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      return res.status(500).json({
        error: "Não foi possível gerar o áudio neste instante.",
      });
    }

    // Ensure valid RIFF WAV header if fallback model returned raw 24kHz 16-bit mono PCM
    const rawBuf = Buffer.from(base64Audio, "base64");
    let wavBase64 = base64Audio;
    if (
      rawBuf.length > 44 &&
      rawBuf.subarray(0, 4).toString("ascii") !== "RIFF"
    ) {
      const sampleRate = 24000;
      const numChannels = 1;
      const bitsPerSample = 16;
      const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
      const blockAlign = (numChannels * bitsPerSample) / 8;
      const dataSize = rawBuf.length;
      const header = Buffer.alloc(44);
      header.write("RIFF", 0);
      header.writeUInt32LE(36 + dataSize, 4);
      header.write("WAVE", 8);
      header.write("fmt ", 12);
      header.writeUInt32LE(16, 16);
      header.writeUInt16LE(1, 20);
      header.writeUInt16LE(numChannels, 22);
      header.writeUInt32LE(sampleRate, 24);
      header.writeUInt32LE(byteRate, 28);
      header.writeUInt16LE(blockAlign, 32);
      header.writeUInt16LE(bitsPerSample, 34);
      header.write("data", 36);
      header.writeUInt32LE(dataSize, 40);
      wavBase64 = Buffer.concat([header, rawBuf]).toString("base64");
    }

    const audioDataUrl = `data:audio/wav;base64,${wavBase64}`;
    ttsCache.set(cacheKey, audioDataUrl);
    scheduleSavePersistentMediaCache(ttsCache, imageCache);

    return res.json({
      success: true,
      audioDataUrl,
      voiceName,
    });
  } catch (error: any) {
    console.error("Erro no TTS PT-BR:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Falha ao sintetizar a locução PT-BR. Tente novamente."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});

// Endpoint 4: Agente 5 — Geração Real de Imagem 3D Pixar (Com Cache Inteligente de Economia)
app.post("/api/youstory/render-image", jsonLimitStandard, async (req, res) => {
  try {
    const {
      promptEn,
      aspectRatio = "16:9",
      isThumbnail = false,
      coverTitlePtbr,
      tema,
      animationStyle = "disney_pixar_3d",
    } = req.body;

    if (!promptEn || typeof promptEn !== "string") {
      return res
        .status(400)
        .json({ error: "O prompt visual em inglês é obrigatório." });
    }

    const validAspect: "16:9" | "9:16" =
      aspectRatio === "9:16" ? "9:16" : "16:9";
    const visualCfg = resolveVisualStyleDirective(animationStyle);

    const effectiveThumbTitle = isThumbnail
      ? deriveImpactCoverTitlePtbr(tema || "", coverTitlePtbr)
      : "";
    const cleanedBasePrompt = promptEn.replace(
      /,?\s*saying in Brazilian Portuguese \(PT-BR\):\s*["“].*?["”]$/i,
      ""
    );
    const styledScenePrompt =
      visualCfg.id !== "disney_pixar_3d"
        ? `${visualCfg.styleTagEn}, ${cleanedBasePrompt.replace(/3D Pixar\/Disney( animation)? style,?\s*/gi, "")}. ${visualCfg.sceneFinishEn}`
        : `${cleanedBasePrompt}. ${visualCfg.sceneFinishEn}`;

    const finalImagePrompt = isThumbnail
      ? enforceOfficial3ZonePosterPrompt(
          promptEn,
          effectiveThumbTitle,
          validAspect,
          visualCfg.id
        )
      : styledScenePrompt;

    const cacheKey = `${validAspect}::${isThumbnail ? "thumb3z" : "scene"}::${finalImagePrompt.trim()}`;

    if (imageCache.has(cacheKey)) {
      return res.json({
        success: true,
        imageUrl: imageCache.get(cacheKey),
        cached: true,
      });
    }

    const response = await generateWithResilience({
      primaryModel: "gemini-3.1-flash-lite-image",
      fallbackModel: "gemini-nano-banana-2.1",
      contents: {
        parts: [{ text: finalImagePrompt }],
      },
      config: {
        imageConfig: {
          aspectRatio: validAspect,
        },
      },
    });

    let imageUrl: string | null = null;
    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType ?? "image/png";
        imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (!imageUrl) {
      return res.status(500).json({
        error: "Não foi possível renderizar a arte 3D neste momento.",
      });
    }

    imageCache.set(cacheKey, imageUrl);
    scheduleSavePersistentMediaCache(ttsCache, imageCache);

    return res.json({
      success: true,
      imageUrl,
    });
  } catch (error: any) {
    console.error("Erro na geração de imagem 3D Pixar:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Erro ao gerar imagem 3D Pixar. Tente novamente em alguns segundos."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});

// Endpoint 5: Geração Real de Vídeo em Movimento Veo / Omni Flash (`gemini-omni-1.2-flash`) com Cache de Economia
app.post("/api/youstory/render-veo-take", rateLimitApiVeo, jsonLimitVeo, async (req, res) => {
  try {
    const {
      promptEn,
      aspectRatio = "16:9",
      referenceImageDataUrl,
      durationSeconds = 8,
    } = req.body;

    if (!promptEn) {
      return res
        .status(400)
        .json({ error: "O prompt Veo em inglês é obrigatório." });
    }

    const validAspect = aspectRatio === "9:16" ? "9:16" : "16:9";
    const numDur = Number(durationSeconds);
    const validDuration =
      numDur === 5 ? "5s" : numDur === 6 ? "6s" : "8s";
    const cacheKey = `${validAspect}::${validDuration}::${promptEn.trim()}`;
    const legacyCacheKey = `${validAspect}::${promptEn.trim()}`;

    // Smart Credit Guard: Return cached MP4 immediately if this take was already animated
    if (veoVideoCache.has(cacheKey) || veoVideoCache.has(legacyCacheKey)) {
      return res.json({
        success: true,
        videoDataUrl:
          veoVideoCache.get(cacheKey) || veoVideoCache.get(legacyCacheKey),
        cached: true,
      });
    }

    // Build input: if a 3D Pixar reference image is available as base64 data URL, pass it to animate that exact scene; otherwise Text-to-Video
    let interactionInput: any = `${promptEn}. Smooth 3D Pixar/Disney character animation with expressive facial movement, natural body motion, and lively cinematic lighting.`;

    if (
      referenceImageDataUrl &&
      typeof referenceImageDataUrl === "string" &&
      referenceImageDataUrl.startsWith("data:image/")
    ) {
      const commaIdx = referenceImageDataUrl.indexOf(",");
      const header = referenceImageDataUrl.slice(0, commaIdx);
      const base64Data = referenceImageDataUrl.slice(commaIdx + 1);
      const mimeMatch = header.match(/data:(.*?);base64/);
      const mimeType = mimeMatch ? mimeMatch[1] : "image/png";

      interactionInput = [
        {
          type: "image",
          mime_type: mimeType,
          data: base64Data,
        },
        {
          type: "text",
          text: `Animate this 3D Pixar scene with lively character motion, expressive talking/gestures, and smooth camera movement: ${promptEn}`,
        },
      ];
    }

    const candidateKeys = getOrderedCandidateKeys();
    const keysToTry = candidateKeys.length > 0 ? candidateKeys : [""];
    let interaction: any = null;
    let lastVeoError: any = null;

    for (const apiKey of keysToTry) {
      let keyFailed = false;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const ai = getGenAIClient(apiKey || undefined);
          interaction = await ai.interactions.create(
            {
              model: "gemini-omni-1.2-flash",
              input: interactionInput,
              background: false,
              store: false,
              stream: false,
              response_format: {
                type: "video",
                aspect_ratio: validAspect,
                duration: validDuration,
                resolution: "720p",
              },
            } as any,
            { timeout: 300000 }
          );
          break;
        } catch (veoErr: any) {
          lastVeoError = veoErr;
          const msg = String(veoErr?.message || "");
          if (keysToTry.length > 1 && markKeyExhaustedIfNeeded(apiKey, msg)) {
            keyFailed = true;
            break;
          }
          const isTransient =
            msg.includes("503") ||
            msg.includes("UNAVAILABLE") ||
            msg.includes("overloaded");
          if (isTransient && attempt < 2) {
            await new Promise((r) => setTimeout(r, 2000));
            continue;
          }
          throw veoErr;
        }
      }
      if (interaction) break;
      if (keyFailed) continue;
    }

    if (!interaction && lastVeoError) {
      throw lastVeoError;
    }

    const videoPart = (interaction as any).output_video;
    if (videoPart?.data) {
      const mime = videoPart.mime_type || "video/mp4";
      const videoDataUrl = `data:${mime};base64,${videoPart.data}`;
      veoVideoCache.set(cacheKey, videoDataUrl);
      scheduleSavePersistentVeoCache(veoVideoCache);
      return res.json({
        success: true,
        videoDataUrl,
      });
    }

    if (videoPart?.uri) {
      veoVideoCache.set(cacheKey, videoPart.uri);
      scheduleSavePersistentVeoCache(veoVideoCache);
      return res.json({
        success: true,
        videoDataUrl: videoPart.uri,
      });
    }

    // Also check steps array if output_video helper wasn't populated
    for (const step of (interaction as any).steps || []) {
      if (step.type === "model_output" && Array.isArray(step.content)) {
        const vid = step.content.find((c: any) => c.type === "video");
        if (vid?.data) {
          const mime = vid.mime_type || "video/mp4";
          const videoDataUrl = `data:${mime};base64,${vid.data}`;
          veoVideoCache.set(cacheKey, videoDataUrl);
          scheduleSavePersistentVeoCache(veoVideoCache);
          return res.json({
            success: true,
            videoDataUrl,
          });
        }
        if (vid?.uri) {
          veoVideoCache.set(cacheKey, vid.uri);
          scheduleSavePersistentVeoCache(veoVideoCache);
          return res.json({
            success: true,
            videoDataUrl: vid.uri,
          });
        }
      }
    }

    return res.status(500).json({
      error: "O modelo de vídeo não retornou os bytes do clipe.",
    });
  } catch (error: any) {
    console.error("Erro ao gerar clipe Veo / Omni Flash 1.2:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Falha ao gerar vídeo em movimento Veo / Omni Flash."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});

// Endpoint 6: Agente 7 — Editor de Pós-Produção IA (Refina falas, melhora apresentação e aplica direção de edição)
app.post("/api/youstory/ai-edit", jsonLimitProjectMedia, async (req, res) => {
  try {
    const { instruction, currentProject } = req.body;
    if (!instruction || !currentProject) {
      return res.status(400).json({
        error: "Informe o comando de edição para a IA.",
      });
    }

    const systemInstruction = `Você é o Agente 7 (Diretor e Editor de Pós-Produção Cinematográfica 3D Pixar) do canal infantil "Mundo Encantado (YouStoryAI)".
O usuário já tem um projeto gerado e pediu uma melhoria ou edição na apresentação do vídeo.
Você deve analisar o pedido do usuário ("${instruction}") e retornar:
1. As configurações visuais e sonoras de Pós-Produção recomendadas (use EXATAMENTE um dos IDs oficiais abaixo):
   - subtitleStyle: "retention_pop" (Badge Pop Dourado c/ caixa preta e borda ouro), "big_kids" (Badge Infantil Gigante), "neon_sky_badge" (Badge Neon Celeste), "emerald_kids_badge" (Badge Esmeralda Kids), "parchment_gold" (Badge Pergaminho Bíblico), "shorts_impact_3d" (Shorts Impacto 3D), "karaoke_gold" (Karaokê Dourado), "cinema_clean" (Clássico limpo) ou "none" (Sem legenda).
   - magicParticles: true ou false.
   - particleStyle: "auto_context", "gold_stars", "divine_dust", "glowing_hearts", "ocean_bubbles", "musical_notes", "blessing_rain", "celestial_glow", "joyful_confetti" ou "off".
   - transitionStyle: "page_turn" (Virar Página de Livro + Som de Folha), "glitch_flash" (Glitch Digital Curiosidades), "magic_flash", "circle_iris", "starlight_curtain", "zoom_punch", "celestial_glow_fade" ou "smooth_fade".
   - colorGrading: "pixar_warm" (Quente e Dourado), "vibrant_pop" (Ultra Colorido) ou "soft_dream" (Suave Acolhedor).
   - bgMusicMood: "auto_smart", "celestial_harp", "joyful_adventure", "miracle_strings", "heroic_victory", "shepherd_flute", "water_wonder", "gentle_lullaby", "jericho_trumpets", "eden_garden", "ancient_desert", "jesus_piano", "kids_celebration", "bethlehem_stars", "little_hero" ou "none".
   - cameraMotion: "dynamic_3d" (Zoom e Panorâmica Dinâmica) ou "gentle_float" (Flutuação Suave).
2. Os takes atualizados (caso o usuário tenha pedido para deixar as falas mais emocionantes, mais curtas, mais alegres, corrigir algum take específico ou melhorar os prompts visuais em inglês mantendo as 7 Regras de Ouro).
3. Um resumo curto em PT-BR explicando o que você editou no vídeo.`;

    const prompt = `Comando de Edição do Usuário: "${instruction}"
Configuração Atual de Pós-Produção: ${JSON.stringify(
      currentProject.postProduction || {}
    )}
Projeto Atual (Takes e Personagens):
${JSON.stringify(
  {
    tema: currentProject.tema,
    proporcao: currentProject.proporcao,
    personagens: currentProject.personagens,
    takes: currentProject.takes.map((t: any) => ({
      numero_take: t.numero_take,
      personagem_voz: t.personagem_voz,
      tipo_audio: t.tipo_audio,
      prompt_veo_en: t.prompt_veo_en,
      fala_ptbr: t.fala_ptbr,
    })),
  },
  null,
  2
)}`;

    const response = await generateWithResilience({
      primaryModel: "gemini-3.1-flash-lite",
      fallbackModel: "gemini-3.8-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            resumo_edicao_ptbr: { type: Type.STRING },
            post_production_config: {
              type: Type.OBJECT,
              properties: {
                subtitleStyle: { type: Type.STRING },
                magicParticles: { type: Type.BOOLEAN },
                particleStyle: { type: Type.STRING },
                transitionStyle: { type: Type.STRING },
                colorGrading: { type: Type.STRING },
                bgMusicMood: { type: Type.STRING },
                cameraMotion: { type: Type.STRING },
              },
              required: [
                "subtitleStyle",
                "magicParticles",
                "colorGrading",
                "bgMusicMood",
                "cameraMotion",
              ],
            },
            updated_takes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  numero_take: { type: Type.INTEGER },
                  personagem_voz: { type: Type.STRING },
                  tipo_audio: { type: Type.STRING },
                  prompt_veo_en: { type: Type.STRING },
                  fala_ptbr: { type: Type.STRING },
                },
                required: [
                  "numero_take",
                  "personagem_voz",
                  "tipo_audio",
                  "prompt_veo_en",
                  "fala_ptbr",
                ],
              },
            },
          },
          required: [
            "resumo_edicao_ptbr",
            "post_production_config",
            "updated_takes",
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim());
    return res.json({
      success: true,
      data: parsed,
    });
  } catch (error: any) {
    console.error("Erro no Agente 7 Editor IA:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Não foi possível aplicar a edição de IA agora."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});

// Endpoint 7: Agente 5 Especialista em Super SEO Viral (Regenera/Turbina SEO de qualquer vídeo em 1 clique)
app.post("/api/youstory/regenerate-seo", jsonLimitProjectMedia, async (req, res) => {
  try {
    const { tema, proporcao = "9:16", takes = [] } = req.body;
    const isVertical = proporcao === "9:16";
    const resumoFalas = Array.isArray(takes)
      ? takes.map((t: any) => `Take 0${t.numero_take}: ${t.fala_ptbr}`).join("\n")
      : "";

    const seoPrompt = `Você é o Especialista Sênior de SEO para YouTube Infantil Cristão do canal "Mundo Encantado (YouStoryAI)" (público 2 a 8 anos e pais/famílias no Brasil, 100% PT-BR).
Crie um pacote de SUPER SEO VIRAL completo e altamente otimizado para ranquear em 1º lugar na busca do YouTube e no algoritmo de recomendação (${
      isVertical ? "YouTube Shorts 9:16" : "Vídeo Longo 16:9"
    }) para o vídeo:
Tema: "${tema}"
Roteiro das falas:
${resumoFalas}

Regras obrigatórias:
1. titulos (3 opções de altíssimo CTR): Títulos magnéticos, emocionantes e curiosos em PT-BR.${
      isVertical ? ' Inclua "#Shorts" no final do 1º título.' : ""
    }
2. descricao (Descrição completa e estruturada com 150 a 240 palavras em PT-BR):
   - 2 primeiras linhas com Gancho Forte + Palavras-Chave de Busca.
   - Resumo envolvente da história bíblica usando palavras-chave ("Histórias Bíblicas Infantis", "Desenho Bíblico 3D Pixar", "Mundo Encantado", "Ensinamentos de Jesus para Crianças").
   - Bloco "✨ O que as crianças aprendem neste episódio:" com 3 lições de fé/valores.
   - Bloco "⏱️ Capítulos do Vídeo:" (ex: 00:00 Abertura Mundo Encantado, 00:08 História Bíblica em 3D, etc.).
   - Pergunta interativa para comentários + Chamada para deixar o Like e se Inscrever no canal Mundo Encantado + Hashtags no final.
3. tags (15 tags estratégicas em PT-BR sem o símbolo #): Termos mais buscados por pais, mães, professores de escolinha bíblica e crianças no YouTube Brasil.
4. hashtags (6 hashtags com #): Incluindo #MundoEncantado #HistoriasBiblicasInfantis #DesenhoBiblico3D #JesusParaCriancas${
      isVertical ? " #Shorts #YouTubeShorts" : " #DesenhoInfantil #BibliaInfantil"
    }.`;

    const response = await generateWithResilience({
      primaryModel: "gemini-3.8-flash",
      fallbackModel: "gemini-3.1-flash-lite",
      contents: seoPrompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            titulos: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            descricao: { type: Type.STRING },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            hashtags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ["titulos", "descricao", "tags", "hashtags"],
        },
      },
    });

    const seoData = JSON.parse((response.text ?? "{}").trim());
    return res.json({ success: true, seo: seoData });
  } catch (error: any) {
    console.error("Erro ao turbinar SEO:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Erro ao gerar Super SEO para o vídeo."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});

// Real Royalty-Free / Public Domain Instrumental Music Proxy Cache
const realMusicBinaryCache = new Map<
  string,
  { buffer: Buffer; contentType: string }
>();

const REAL_INSTRUMENTAL_SOURCES: Record<string, string[]> = {
  real_piano_mp3: [
    "https://upload.wikimedia.org/wikipedia/commons/transcoded/e/eb/Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg/Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg.mp3",
  ],
  real_lullaby_mp3: [
    "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/6f/Brahms-waltz01.ogg/Brahms-waltz01.ogg.mp3",
  ],
  real_guitar_mp3: [
    "https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d4/Johann_Sebastian_Bach_-_Prelude_in_C_major%2C_BWV_846_-_Robert_Schroter.ogg/Johann_Sebastian_Bach_-_Prelude_in_C_major%2C_BWV_846_-_Robert_Schroter.ogg.mp3",
  ],
  real_orchestra_mp3: [
    "https://upload.wikimedia.org/wikipedia/commons/transcoded/9/9f/Pachelbel%27s_Canon.ogg/Pachelbel%27s_Canon.ogg.mp3",
  ],
  real_adventure_mp3: [
    "https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3c/Edvard_Grieg_-_Peer_Gynt_Suite_No._1_-_I._Morning_Mood.ogg/Edvard_Grieg_-_Peer_Gynt_Suite_No._1_-_I._Morning_Mood.ogg.mp3",
  ],
};

app.get("/api/youstory/real-music/:trackId", async (req, res) => {
  const trackId = String(req.params.trackId || "").trim();
  const cached = realMusicBinaryCache.get(trackId);
  if (cached) {
    res.setHeader("Content-Type", cached.contentType);
    res.setHeader("Cache-Control", "private, max-age=3600");
    return res.send(cached.buffer);
  }

  const urls = REAL_INSTRUMENTAL_SOURCES[trackId] || [];
  for (const url of urls) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const upstream = await fetch(url, {
        headers: {
          "User-Agent":
            "MundoEncantadoYouStoryStudio/1.0 (https://aistudio.google.com)",
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.ok) {
        const arr = await upstream.arrayBuffer();
        if (arr.byteLength > 2048) {
          const buf = Buffer.from(arr);
          const contentType =
            upstream.headers.get("content-type") || "audio/mpeg";
          realMusicBinaryCache.set(trackId, { buffer: buf, contentType });
          res.setHeader("Content-Type", contentType);
          res.setHeader("Cache-Control", "private, max-age=3600");
          return res.send(buf);
        }
      }
    } catch {
      // Fall through to client-side Real Acoustic Studio Engine
    }
  }

  return res.status(204).end();
});

app.use(studioApiErrorHandler);

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const viteModuleId = "vite";
    const { createServer: createViteServer } = await import(viteModuleId);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Mundo Encantado (YouStoryAI) Server running on http://localhost:${PORT}`
    );
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
