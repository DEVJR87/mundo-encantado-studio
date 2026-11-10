// server.ts
import express from "express";
import path2 from "path";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

// src/services/serverDiskCache.ts
import fs from "fs";
import path from "path";
var CACHE_BASE_DIR = process.env.VERCEL ? "/tmp" : process.cwd();
var CACHE_FILE_PATH = path.join(CACHE_BASE_DIR, ".youstory-media-cache.json");
var VEO_CACHE_FILE_PATH = path.join(CACHE_BASE_DIR, ".youstory-veo-cache.json");
function loadPersistentMediaCache(ttsCache2, imageCache2, veoVideoCache2) {
  try {
    if (fs.existsSync(CACHE_FILE_PATH)) {
      const raw = fs.readFileSync(CACHE_FILE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed.tts && typeof parsed.tts === "object") {
        for (const [k, v] of Object.entries(parsed.tts)) {
          if (typeof v === "string") ttsCache2.set(k, v);
        }
      }
      if (parsed.images && typeof parsed.images === "object") {
        for (const [k, v] of Object.entries(parsed.images)) {
          if (typeof v === "string") imageCache2.set(k, v);
        }
      }
    }
  } catch {
  }
  if (veoVideoCache2) {
    try {
      if (fs.existsSync(VEO_CACHE_FILE_PATH)) {
        const rawVeo = fs.readFileSync(VEO_CACHE_FILE_PATH, "utf-8");
        const parsedVeo = JSON.parse(rawVeo);
        if (parsedVeo.videos && typeof parsedVeo.videos === "object") {
          for (const [k, v] of Object.entries(parsedVeo.videos)) {
            if (typeof v === "string") veoVideoCache2.set(k, v);
          }
        }
      }
    } catch {
    }
  }
}
var saveTimer = null;
var saveVeoTimer = null;
function scheduleSavePersistentMediaCache(ttsCache2, imageCache2) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const ttsEntries = Array.from(ttsCache2.entries()).slice(-60);
      const imageEntries = Array.from(imageCache2.entries()).slice(-30);
      const payload = {
        tts: Object.fromEntries(ttsEntries),
        images: Object.fromEntries(imageEntries)
      };
      fs.writeFileSync(CACHE_FILE_PATH, JSON.stringify(payload), "utf-8");
    } catch {
    }
  }, 1500);
}
function scheduleSavePersistentVeoCache(veoVideoCache2) {
  if (saveVeoTimer) clearTimeout(saveVeoTimer);
  saveVeoTimer = setTimeout(() => {
    try {
      const videoEntries = Array.from(veoVideoCache2.entries()).slice(-12);
      const payload = {
        videos: Object.fromEntries(videoEntries)
      };
      fs.writeFileSync(VEO_CACHE_FILE_PATH, JSON.stringify(payload), "utf-8");
    } catch {
    }
  }, 1500);
}

// server.ts
dotenv.config();
var app = express();
var PORT = 3e3;
app.use(express.json({ limit: "50mb" }));
var ttsCache = /* @__PURE__ */ new Map();
var imageCache = /* @__PURE__ */ new Map();
var veoVideoCache = /* @__PURE__ */ new Map();
loadPersistentMediaCache(ttsCache, imageCache, veoVideoCache);
var exhaustedKeyCooldownUntil = /* @__PURE__ */ new Map();
var roundRobinKeyIndex = 0;
function getGeminiApiKeyPool() {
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
    process.env.GEMINI_API_KEY_10
  ];
  const pool = [];
  for (const raw of rawSources) {
    if (!raw || typeof raw !== "string") continue;
    const parts = raw.split(/[,;\n\r]+/).map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(
      (s) => s.length > 10 && s !== "MY_GEMINI_API_KEY" && !pool.includes(s)
    );
    pool.push(...parts);
  }
  if (pool.length === 0 && process.env.GEMINI_API_KEY) {
    pool.push(process.env.GEMINI_API_KEY.trim());
  }
  return pool;
}
function getOrderedCandidateKeys() {
  const pool = getGeminiApiKeyPool();
  if (pool.length <= 1) return pool;
  const now = Date.now();
  const active = [];
  const coolingDown = [];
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
function markKeyExhaustedIfNeeded(apiKey, errorMessage) {
  const msg = errorMessage || "";
  const isDepleted402 = msg.includes("402") || msg.toLowerCase().includes("prepayment credits are depleted");
  const isQuotaOrAuthError = isDepleted402 || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota") || msg.includes("API_KEY_INVALID") || msg.includes("403");
  if (isQuotaOrAuthError && apiKey) {
    const cooldownMs = isDepleted402 ? 30 * 60 * 1e3 : 90 * 1e3;
    exhaustedKeyCooldownUntil.set(apiKey, Date.now() + cooldownMs);
    roundRobinKeyIndex = (roundRobinKeyIndex + 1) % Math.max(1, getGeminiApiKeyPool().length);
    return true;
  }
  return false;
}
function getGenAIClient(specificApiKey) {
  const chosenKey = specificApiKey || getOrderedCandidateKeys()[0] || process.env.GEMINI_API_KEY;
  return new GoogleGenAI({
    apiKey: chosenKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
async function generateWithResilience(params) {
  const candidateKeys = getOrderedCandidateKeys();
  const keysToTry = candidateKeys.length > 0 ? candidateKeys : [""];
  const baseModels = params.fallbackModel ? [params.primaryModel, params.fallbackModel] : [params.primaryModel];
  const isTtsCall = params.primaryModel.includes("tts");
  const isImageCall = params.primaryModel.includes("image") || params.primaryModel.includes("banana");
  const publicFallbackModel = isTtsCall ? "gemini-2.5-flash-preview-tts" : isImageCall ? "gemini-2.5-flash-image" : "gemini-2.5-flash";
  const modelsToTry = Array.from(
    /* @__PURE__ */ new Set([...baseModels, publicFallbackModel])
  );
  const maxRetries = params.maxRetries ?? 2;
  let lastError = null;
  for (const apiKey of keysToTry) {
    const ai = getGenAIClient(apiKey || void 0);
    let keyExhausted = false;
    for (const modelName of modelsToTry) {
      if (keyExhausted) break;
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: params.contents,
            config: params.config
          });
          return response;
        } catch (err) {
          lastError = err;
          const msg = String(err?.message || "");
          const isDepleted402 = msg.includes("402") || msg.toLowerCase().includes("prepayment credits are depleted");
          if (isDepleted402) {
            markKeyExhaustedIfNeeded(apiKey, msg);
            keyExhausted = true;
            break;
          }
          if (keysToTry.length > 1 && markKeyExhaustedIfNeeded(apiKey, msg)) {
            keyExhausted = true;
            break;
          }
          if (msg.includes("limit: 0") || msg.includes("404") || msg.includes("NOT_FOUND")) {
            break;
          }
          const isTransient = msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("429") || msg.includes("overloaded") || msg.includes("high demand");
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
function formatApiErrorResponse(error, defaultMessage) {
  const raw = String(error?.message || "");
  const is402 = raw.includes("402") || raw.toLowerCase().includes("prepayment credits are depleted");
  if (is402) {
    return {
      status: 402,
      body: {
        error: "\u26A0\uFE0F Saldo de Cr\xE9ditos Esgotado na Google API (C\xF3digo 402): Recarregue o seu saldo no Google AI Studio ou adicione uma chave com cr\xE9ditos em GEMINI_API_KEY_1.",
        creditDepleted: true
      }
    };
  }
  const is429 = raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED") || raw.toLowerCase().includes("quota");
  if (is429) {
    return {
      status: 429,
      body: {
        error: "\u23F3 Limite de velocidade por minuto da API atingido (C\xF3digo 429). Aguarde cerca de 15 segundos e continue do pr\xF3ximo take.",
        creditDepleted: false
      }
    };
  }
  return {
    status: 500,
    body: {
      error: raw || defaultMessage
    }
  };
}
var MASCOTE_PROMPT_FIXO = '3D Pixar/Disney animation style, cute 6-year-old boy with voluminous messy dark brown curly hair, big expressive brown eyes, rosy cheeks, wide joyful smile, wearing a bright yellow t-shirt with an orange collar and the colorful 3D text logo "Mundo Encantado" printed on the chest, warm cinematic lighting, vibrant colors, 8k';
function deriveImpactCoverTitlePtbr(tema, rawCoverTitle) {
  const cleanRaw = (rawCoverTitle || "").trim();
  if (cleanRaw.length >= 4) {
    const upper2 = cleanRaw.toUpperCase();
    return upper2.endsWith("!") || upper2.endsWith("?") ? upper2 : `${upper2}!`;
  }
  const cleanTema = (tema || "HIST\xD3RIA B\xCDBLICA INCR\xCDVEL").replace(/#shorts/gi, "").replace(/\|.*$/g, "").trim();
  const words = cleanTema.split(/\s+/).filter(Boolean).slice(0, 7).join(" ");
  const upper = words.toUpperCase();
  return upper.endsWith("!") || upper.endsWith("?") ? upper : `${upper}!`;
}
function enforceOfficial3ZonePosterPrompt(rawPromptEn, coverTitlePtbr, aspectRatio) {
  const aspectPrefix = aspectRatio === "9:16" ? "Vertical 9:16 aspect ratio" : "16:9 widescreen aspect ratio";
  const safeTitle = coverTitlePtbr.replace(/"/g, "'").trim();
  const cleanScene = (rawPromptEn || "").replace(/^Vertical 9:16 aspect ratio,?\s*/i, "").replace(/^16:9 widescreen aspect ratio,?\s*/i, "").trim();
  const hasWoodenSignTitle = cleanScene.toLowerCase().includes("wooden") && cleanScene.toUpperCase().includes(safeTitle);
  if (hasWoodenSignTitle && cleanScene.includes("MUNDO ENCANTADO")) {
    return `${aspectPrefix}, ${cleanScene}`;
  }
  return `${aspectPrefix}, 3D Pixar/Disney movie poster masterpiece, vibrant high-CTR composition divided into 3 clear visual zones: (1) TOP ZONE: at the top of the bright sky among fluffy white clouds and glowing 3D golden stars, the giant colorful 3D text logo "MUNDO ENCANTADO" (bold yellow "MUNDO" on top, rainbow multicolor "ENCANTADO" below with strong outline) with a cute 6-year-old boy with voluminous dark brown curly hair and a yellow t-shirt peeking playfully from the top-left cloud giving a cheerful thumbs-up gesture; (2) CENTER ZONE: ${cleanScene}, while in the lower-right foreground the cute curly-haired mascot boy in a bright yellow t-shirt looks up at the main biblical character in wide-eyed amazement with both hands on his cheeks; (3) BOTTOM ZONE: at the bottom foreground, a rustic wooden plank sign board featuring the giant, ultra-legible 3D block title "${safeTitle}" in glossy golden-yellow and white 3D letters with a thick vibrant red 3D outline, warm golden rim lighting, ultra vibrant colors, 8k`;
}
var VIRAL_YOUTUBE_ANGLES_POOL = [
  "Animais Incr\xEDveis da B\xEDblia em Miss\xF5es de Deus (ex: a jumentinha que falou, corvos alimentando o profeta, o peixe com a moeda na boca, camelos de Rebeca)",
  "Crian\xE7as e Beb\xEAs Corajosos da B\xEDblia (ex: o menino Samuel ouvindo a voz de Deus \xE0 noite, o beb\xEA Mois\xE9s no cestinho do Nilo, a menina que ajudou Naam\xE3, o jovem Jos\xE9 dos sonhos)",
  "Milagres Surpreendentes da Natureza e do C\xE9u (ex: o dia em que o Sol parou no c\xE9u com Josu\xE9, a carruagem de fogo de Elias, o machado que flutuou na \xE1gua com Eliseu, a sar\xE7a ardente)",
  "Encontros com Anjos Brilhantes e Livramentos Noturnos (ex: a escada at\xE9 o c\xE9u no sonho de Jac\xF3, o anjo que abriu os port\xF5es da pris\xE3o para Pedro, os 3 jovens na fornalha com o quarto homem celestial)",
  "Vit\xF3rias Imposs\xEDveis Sem Usar Espada (ex: as muralhas de Jeric\xF3 caindo ao som das trombetas, Gide\xE3o e as 300 tochas acesas, o coral de Josaf\xE1 que venceu a batalha cantando)",
  "Hero\xEDnas e Mulheres de F\xE9 da B\xEDblia (ex: a corajosa Rainha Ester no pal\xE1cio real, a vi\xFAva cujo azeite nunca acabava na botija, Rute no campo de trigo, Mirian cuidando do irm\xE3ozinho)",
  "Milagres Emocionantes de Jesus com Amigos e Fam\xEDlias (ex: os 4 amigos que abriram o telhado para descer o paral\xEDtico, o cego Bartimeu vendo as cores pela 1\xAA vez, a pesca que encheu dois barcos, a filha de Jairo)",
  "Par\xE1bolas Visuais de Jesus que as Crian\xE7as Amam (ex: a ovelhinha fujona que o Bom Pastor buscou na chuva, a casa na rocha vs a casa na areia, o tesouro escondido no campo, o Bom Samaritano)",
  "Grandes Viagens, Tempestades e Aventuras B\xEDblicas (ex: o man\xE1 docinho que ca\xEDa do c\xE9u como neve no deserto, a \xE1gua saindo da rocha seca no deserto, o naufr\xE1gio de Paulo na ilha de Malta)"
];
app.post("/api/youstory/ideas", async (req, res) => {
  try {
    const {
      modelo = 1,
      categoria = "Hist\xF3rias B\xEDblicas e Milagres",
      customModelConfig,
      excludeTopics = []
    } = req.body;
    const modelNum = Number(modelo) || 5;
    const shuffledAngles = [...VIRAL_YOUTUBE_ANGLES_POOL].sort(() => Math.random() - 0.5).slice(0, 3);
    const forbiddenList = Array.isArray(excludeTopics) ? excludeTopics.map((t) => String(t || "").trim()).filter(Boolean).slice(0, 50) : [];
    let modelSpecificRule = "";
    if (customModelConfig && (customModelConfig.conceitoInstrucao || customModelConfig.gemCompetencia)) {
      const totalSec = (Number(customModelConfig.takesCount) || 6) * 8;
      modelSpecificRule = `REGRA DO MODELO ${modelNum} (${customModelConfig.nome || `Modelo ${modelNum}`} | Dura\xE7\xE3o: ${totalSec} segundos / ${customModelConfig.takesCount} takes de 8s | Propor\xE7\xE3o ${customModelConfig.proporcao || "9:16"}):
- Conceito Obrigat\xF3rio: ${customModelConfig.conceitoInstrucao || ""}
${customModelConfig.gemCompetencia ? `- COMPET\xCANCIA (GEM DO MODELO):
${customModelConfig.gemCompetencia}` : ""}`;
    } else if (modelNum === 1) {
      modelSpecificRule = `MODELO 1 (Hist\xF3ria B\xEDblica ou Moral Completa | 16:9 | 15 Takes):
Sugira 6 grandes hist\xF3rias b\xEDblicas ou par\xE1bolas diferentes entre si, com forte arco de supera\xE7\xE3o, milagre visual em 3D e li\xE7\xE3o moral para crian\xE7as.`;
    } else if (modelNum === 2) {
      modelSpecificRule = `MODELO 2 (Vlog de Personagem B\xEDblico em 1\xAA Pessoa | 16:9 | 12 Takes):
Sugira 6 ideias in\xE9ditas onde um personagem b\xEDblico conta a sua aventura em 1\xAA pessoa estilo Vlog Selfie olhando para a c\xE2mara no meio do acontecimento.`;
    } else if (modelNum === 3) {
      modelSpecificRule = `MODELO 3 (Mensagem de F\xE9 / Ora\xE7\xE3o Infantil | 16:9 | 12 Takes):
Sugira 6 ideias acolhedoras e variadas de ora\xE7\xF5es infantis, prote\xE7\xE3o dos anjos da guarda, gratid\xE3o pela fam\xEDlia, coragem na escola ou hist\xF3rias de paz antes de dormir.`;
    } else if (modelNum === 4) {
      modelSpecificRule = `MODELO 4 (Relato de Personagem B\xEDblico em 1\xAA Pessoa / Short Viral | 9:16 | 6 Takes = 48 segundos, m\xE1ximo < 50s):
Sugira 6 ideias in\xE9ditas onde UM PERSONAGEM B\xCDBLICO marcante fala diretamente em 1\xAA pessoa ("Eu sou [Nome]: Como vivi...") revelando um momento decisivo ou milagre extraordin\xE1rio da B\xEDblia.`;
    } else {
      modelSpecificRule = `MODELO 5 (Curiosidades B\xEDblicas Express | 9:16 | 5 Takes = 40 segundos):
Sugira 6 curiosidades b\xEDblicas r\xE1pidas, surpreendentes e de alt\xEDssimo CTR que come\xE7am com "Voc\xEA sabia que...?", "Por que...?" ou "O segredo de..." sobre fatos extraordin\xE1rios da B\xEDblia.`;
    }
    const systemInstruction = `Voc\xEA \xE9 o Agente 1 (Analista de Tend\xEAncias do YouTube Shorts/Kids e Ca\xE7ador de Hist\xF3rias Virais) do canal infantil "Mundo Encantado (YouStoryAI)" (p\xFAblico de 2 a 8 anos).
Sua miss\xE3o \xE9 gerar EXATAMENTE 6 ideias in\xE9ditas de v\xEDdeos que est\xE3o a bombar em reten\xE7\xE3o e cliques (CTR) no YouTube Brasil, em Portugu\xEAs do Brasil (PT-BR) natural e infantil.
REGRA DE OURO ANTI-REPETI\xC7\xC3O:
- NUNCA repita os mesmos 3 ou 4 personagens batidos se eles estiverem na lista de exclus\xE3o.
- Explore toda a riqueza do Antigo e do Novo Testamento (profetas, reis, rainhas, crian\xE7as da B\xEDblia, animais, anjos, milagres no deserto, par\xE1bolas e objetos sagrados).
- PROIBIDO usar termos de Portugal. Use sempre vocabul\xE1rio brasileiro acolhedor e magn\xE9tico.`;
    const prompt = `Gere EXATAMENTE 6 temas virais IN\xC9DITOS e bem diferentes entre si para o YouTube, obedecendo rigorosamente a esta regra de modelo:
${modelSpecificRule}

Categoria base: "${categoria}".
Neste sorteio (#${Date.now() % 1e4}), inspire-se especialmente nestes 3 \xE2ngulos de alto engajamento no YouTube:
1) ${shuffledAngles[0]}
2) ${shuffledAngles[1]}
3) ${shuffledAngles[2]}

${forbiddenList.length > 0 ? `PROIBIDO SUGERIR QUALQUER HIST\xD3RIA OU PERSONAGEM PRINCIPAL QUE J\xC1 ESTEJA NESTA LISTA DE TEMAS J\xC1 USADOS/ VISTOS:
- ${forbiddenList.join(
      "\n- "
    )}
Escolha outros personagens e acontecimentos b\xEDblicos totalmente diferentes dos listados acima!` : ""}

Para cada uma das 6 ideias in\xE9ditas, retorne:
- "tema": O t\xEDtulo/tema super chamativo pronto para produzir no formato do Modelo ${modelNum}.
- "gancho_curioso": A primeira frase falada nos primeiros 3 segundos (Take 01) para explodir o CTR e prender a reten\xE7\xE3o.
- "personagem_principal": Nome do personagem b\xEDblico principal.
- "potencial_viral": Por que esse tema est\xE1 em alta e gera alt\xEDssimo CTR no YouTube Brasil.`;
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
              potencial_viral: { type: Type.STRING }
            },
            required: [
              "tema",
              "gancho_curioso",
              "personagem_principal",
              "potencial_viral"
            ]
          }
        }
      }
    });
    const ideas = JSON.parse((response.text ?? "[]").trim());
    return res.json({ success: true, ideas });
  } catch (error) {
    console.error("Erro ao buscar ideias:", error);
    const formatted = formatApiErrorResponse(
      error,
      "N\xE3o foi poss\xEDvel buscar sugest\xF5es agora. Tente novamente em instantes."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});
function extractYouTubeInfo(rawUrl) {
  const clean = String(rawUrl || "").trim();
  const isShorts = /\/shorts\//i.test(clean);
  const match = clean.match(
    /(?:youtube\.com\/(?:watch\?.*v=|shorts\/|embed\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  const videoId = match?.[1] || null;
  const canonicalWatchUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : clean;
  return { videoId, isShorts, canonicalWatchUrl };
}
async function fetchYouTubeOembedMetadata(rawUrl) {
  const { videoId, isShorts: urlHasShorts, canonicalWatchUrl } = extractYouTubeInfo(rawUrl);
  let isShorts = urlHasShorts;
  let title = "";
  let authorName = "";
  let thumbnailUrl = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : "";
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
        !isShorts ? fetch(`https://www.youtube.com/shorts/${videoId}`, {
          method: "HEAD",
          redirect: "manual",
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
          },
          signal: controller.signal
        }).catch(() => null) : Promise.resolve(null)
      ]);
      clearTimeout(timeout);
      if (oembedResp && oembedResp.ok) {
        const meta = await oembedResp.json();
        title = String(meta?.title || "").trim();
        authorName = String(meta?.author_name || "").trim();
        if (meta?.thumbnail_url) {
          thumbnailUrl = String(meta.thumbnail_url);
        }
        if (Number(meta?.height) > Number(meta?.width) || /#shorts|\bshorts\b/i.test(title)) {
          isShorts = true;
        }
      }
      if (shortsProbeResp && shortsProbeResp.status === 200) {
        isShorts = true;
      }
    } catch {
    }
  }
  return {
    videoId,
    isShorts,
    canonicalWatchUrl,
    title,
    authorName,
    thumbnailUrl
  };
}
function buildSpeechStyleDirective(effectiveStyle, tema, takesCount, totalSeconds) {
  const penultimateTake = Math.max(2, takesCount - 1);
  const isPureNarration = effectiveStyle === "narracao_100_pura";
  if (effectiveStyle === "narracao_100_pura") {
    return {
      isPureNarration: true,
      styleRuleText: "MODO ESCOLHIDO: \u{1F4D6} 100% APENAS NARRA\xC7\xC3O PURA (CONTADOR DE HIST\xD3RIAS DO IN\xCDCIO AO FIM \u2014 ZERO PERSONAGENS FALANDO EM CENA). Em TODOS os takes (do Take 01 at\xE9 ao \xDAltimo Take), defina obrigatoriamente 'tipo_audio': 'voice_over' e 'personagem_voz': 'Narrador Contador de Hist\xF3rias'. NENHUM personagem abre a boca para falar na tela: inclua sempre 'no speaking, expressive facial reactions and cinematic 3D action' nos prompts visuais em ingl\xEAs (PROIBIDO colocar 'saying in Brazilian Portuguese' no prompt_veo_en).",
      take01RuleText: `- TAKE 01 (00s-08s | ABERTURA NARRADA): O Narrador Contador de Hist\xF3rias abre em off ('voice_over') com um gancho fascinante e envolvente sobre "${tema}", enquanto o Mascote Oficial e o cen\xE1rio principal aparecem em movimento 3D expressivo sem falar ('no speaking').`,
      lastTakeRuleText: `- TAKE 0${takesCount} (${penultimateTake * 8}s-${totalSeconds}s | ENCERRAMENTO NARRADO + BOT\xD5ES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da hist\xF3ria sorrindo, acenando e apontando para os bot\xF5es 3D de LIKE e INSCREVER-SE sem falar ('no speaking'), enquanto o Narrador Contador de Hist\xF3rias faz o convite carinhoso em off ('voice_over') para deixar o like e inscrever-se no canal.`,
      closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descri\xE7\xE3o f\xEDsica completa do personagem principal da hist\xF3ria] stands next to him smiling and waving, no speaking, expressive joyful facial reactions"`
    };
  }
  if (effectiveStyle === "narracao_oracao_suave") {
    return {
      isPureNarration: false,
      styleRuleText: "MODO ESCOLHIDO: \u{1F64F} NARRA\xC7\xC3O PO\xC9TICA & ORA\xC7\xC3O GUIADA EM OFF ('voice_over'). Nos takes centrais (Take 02 at\xE9 o Pen\xFAltimo Take), os personagens N\xC3O falam ('no speaking, peaceful and emotional facial expressions'), 'tipo_audio' = 'voice_over', 'personagem_voz' = 'Narrador Contador de Hist\xF3rias', com locu\xE7\xE3o serena, acolhedora e devocional conduzindo a hist\xF3ria e a ora\xE7\xE3o infantil.",
      take01RuleText: `- TAKE 01 (00s-08s | GANCHO ACOLHEDOR): O Mascote Oficial abre o v\xEDdeo acolhendo a crian\xE7a com carinho sobre "${tema}" (lip_sync).`,
      lastTakeRuleText: `- TAKE 0${takesCount} (${penultimateTake * 8}s-${totalSeconds}s | CHAMADA FINAL CTA + BOT\xD5ES 3D): O Mascote Oficial aparece lado a lado com o personagem principal sorrindo e apontando para os bot\xF5es 3D de LIKE e INSCREVER-SE (lip_sync).`,
      closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descri\xE7\xE3o f\xEDsica completa do personagem principal da hist\xF3ria] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""`
    };
  }
  if (effectiveStyle === "voice_over_narrador") {
    return {
      isPureNarration: false,
      styleRuleText: "MODO ESCOLHIDO: \u{1F399}\uFE0F NARRA\xC7\xC3O EM OFF DA HIST\xD3RIA + MASCOTE NA ABERTURA E FINAL. Nos takes centrais da hist\xF3ria (Take 02 at\xE9 o Pen\xFAltimo Take), os personagens N\xC3O falam ('no speaking, expressive facial reactions and cinematic 3D action'), 'tipo_audio' = 'voice_over', 'personagem_voz' = 'Narrador Contador de Hist\xF3rias', e a hist\xF3ria \xE9 contada integralmente por um Narrador em off. Apenas no Take 01 e no \xDAltimo Take o Mascote Oficial fala diretamente para a c\xE2mara ('lip_sync').",
      take01RuleText: `- TAKE 01 (00s-08s | GANCHO DE ALTO CTR): O Mascote Oficial abre o v\xEDdeo com uma pergunta ou revela\xE7\xE3o magn\xE9tica sobre "${tema}" que prende a crian\xE7a nos primeiros 3 segundos (lip_sync).`,
      lastTakeRuleText: `- TAKE 0${takesCount} (${penultimateTake * 8}s-${totalSeconds}s | CHAMADA FINAL CTA + BOT\xD5ES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da hist\xF3ria sorrindo e apontando para os bot\xF5es 3D de LIKE e INSCREVER-SE, pedindo o like e a inscri\xE7\xE3o (lip_sync).`,
      closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descri\xE7\xE3o f\xEDsica completa do personagem principal da hist\xF3ria] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""`
    };
  }
  if (effectiveStyle === "lip_sync_1a_pessoa") {
    return {
      isPureNarration: false,
      styleRuleText: `MODO ESCOLHIDO: \u{1F5E3}\uFE0F 1\xAA PESSOA (O PR\xD3PRIO PERSONAGEM CONTA A SUA HIST\xD3RIA / LIP-SYNC). Nos takes do meio (Take 02 at\xE9 o Pen\xFAltimo Take), o pr\xF3prio personagem b\xEDblico olha diretamente para a c\xE2mara em 1\xAA pessoa ('Eu sou...') e relata a sua aventura falando em PT-BR ('talking directly to camera, saying in Brazilian Portuguese (PT-BR): "..."', 'tipo_audio' = 'lip_sync').`,
      take01RuleText: `- TAKE 01 (00s-08s | GANCHO DE ALTO CTR): O Mascote Oficial abre o v\xEDdeo apresentando o convidado b\xEDblico ou fazendo uma pergunta irresist\xEDvel sobre "${tema}" (lip_sync).`,
      lastTakeRuleText: `- TAKE 0${takesCount} (${penultimateTake * 8}s-${totalSeconds}s | CHAMADA FINAL CTA + BOT\xD5ES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da hist\xF3ria sorrindo e apontando para os bot\xF5es 3D de LIKE e INSCREVER-SE, pedindo o like e a inscri\xE7\xE3o (lip_sync).`,
      closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descri\xE7\xE3o f\xEDsica completa do personagem principal da hist\xF3ria] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""`
    };
  }
  if (effectiveStyle === "dialogo_100_personagens") {
    return {
      isPureNarration: false,
      styleRuleText: `MODO ESCOLHIDO: \u{1F3AD} 100% DI\xC1LOGO VIVO DOS PERSONAGENS (LIP-SYNC EM TODOS OS TAKES). Todos os takes s\xE3o conduzidos pelas falas diretas e expressivas dos personagens da hist\xF3ria em cena ('saying in Brazilian Portuguese (PT-BR): "..."', 'tipo_audio' = 'lip_sync').`,
      take01RuleText: `- TAKE 01 (00s-08s | GANCHO DE ALTO CTR): O Mascote Oficial abre o v\xEDdeo com uma pergunta ou revela\xE7\xE3o magn\xE9tica sobre "${tema}" que prende a crian\xE7a nos primeiros 3 segundos (lip_sync).`,
      lastTakeRuleText: `- TAKE 0${takesCount} (${penultimateTake * 8}s-${totalSeconds}s | CHAMADA FINAL CTA + BOT\xD5ES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da hist\xF3ria sorrindo e apontando para os bot\xF5es 3D de LIKE e INSCREVER-SE, pedindo o like e a inscri\xE7\xE3o (lip_sync).`,
      closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descri\xE7\xE3o f\xEDsica completa do personagem principal da hist\xF3ria] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""`
    };
  }
  return {
    isPureNarration: false,
    styleRuleText: "MODO ESCOLHIDO: \u{1F3AC} MISTO CINEMATOGR\xC1FICO (NARRADOR EM OFF + DI\xC1LOGO DOS PERSONAGENS). Combine takes narrados em off ('voice_over', 'no speaking') para situar a hist\xF3ria com takes onde os personagens falam diretamente nos momentos mais emocionantes ('lip_sync').",
    take01RuleText: `- TAKE 01 (00s-08s | GANCHO DE ALTO CTR): O Mascote Oficial abre o v\xEDdeo com uma pergunta ou revela\xE7\xE3o magn\xE9tica sobre "${tema}" que prende a crian\xE7a nos primeiros 3 segundos (lip_sync).`,
    lastTakeRuleText: `- TAKE 0${takesCount} (${penultimateTake * 8}s-${totalSeconds}s | CHAMADA FINAL CTA + BOT\xD5ES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da hist\xF3ria sorrindo e apontando para os bot\xF5es 3D de LIKE e INSCREVER-SE, pedindo o like e a inscri\xE7\xE3o (lip_sync).`,
    closingPromptRuleText: `"...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descri\xE7\xE3o f\xEDsica completa do personagem principal da hist\xF3ria] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""`
  };
}
app.post("/api/youstory/analyze-youtube-reference", async (req, res) => {
  try {
    const { youtubeUrl, temaOpcional = "" } = req.body;
    const cleanUrl = String(youtubeUrl || "").trim();
    if (!cleanUrl) {
      return res.status(400).json({
        success: false,
        error: "Cole um link v\xE1lido de v\xEDdeo ou Short do YouTube."
      });
    }
    const meta = await fetchYouTubeOembedMetadata(cleanUrl);
    if (!meta.videoId) {
      return res.status(400).json({
        success: false,
        error: "N\xE3o foi poss\xEDvel identificar o ID do v\xEDdeo neste link do YouTube. Use um link como youtube.com/watch?v=... ou youtube.com/shorts/..."
      });
    }
    const analysisSchema = {
      type: Type.OBJECT,
      properties: {
        tema_sugerido_ptbr: { type: Type.STRING },
        resumo_adaptacao_historia_ptbr: { type: Type.STRING },
        estilo_narracao_sugerido: {
          type: Type.STRING,
          description: "narracao_100_pura, voice_over_narrador, narracao_oracao_suave, lip_sync_1a_pessoa, dialogo_misto, ou dialogo_100_personagens"
        },
        modelo_sugerido: { type: Type.INTEGER },
        proporcao_sugerida: { type: Type.STRING },
        takes_sugeridos: { type: Type.INTEGER },
        formula_viral_resumo: { type: Type.STRING },
        instrucao_clonagem_estilo: { type: Type.STRING }
      },
      required: [
        "tema_sugerido_ptbr",
        "resumo_adaptacao_historia_ptbr",
        "estilo_narracao_sugerido",
        "modelo_sugerido",
        "proporcao_sugerida",
        "takes_sugeridos",
        "formula_viral_resumo",
        "instrucao_clonagem_estilo"
      ]
    };
    const promptText = `Voc\xEA \xE9 o Diretor Criativo do canal infantil crist\xE3o 3D Pixar "Mundo Encantado (YouStoryAI)" (p\xFAblico 2 a 8 anos, 100% PT-BR).
Analise este v\xEDdeo de refer\xEAncia do YouTube:
- Link: ${meta.canonicalWatchUrl} (${meta.isShorts ? "Detectado como YouTube Shorts Vertical 9:16" : "V\xEDdeo do YouTube"})
- T\xEDtulo Original Detectado: "${meta.title || "V\xEDdeo de Refer\xEAncia YouTube"}"
- Canal de Origem: "${meta.authorName || "Canal YouTube"}"
${temaOpcional ? `- Tema solicitado pelo utilizador para adaptar com esta refer\xEAncia: "${temaOpcional}"` : ""}

Sua tarefa \xE9 fazer uma Engenharia Reversa Criativa (sem pl\xE1gio) para criarmos uma vers\xE3o 100% original e in\xE9dita no universo 3D Pixar do Mundo Encantado adaptada \xE0 HIST\xD3RIA, TEMA, FORMATO e ESTILO NARRATIVO deste v\xEDdeo:
1. "tema_sugerido_ptbr": O tema central da hist\xF3ria adaptado em PT-BR (ex: se o v\xEDdeo \xE9 "Jesus loves the kids | Let the little children come to me", sugira "Jesus e o Abra\xE7o das Crian\xE7as: Deixai Vir a Mim os Pequeninos", ou adapte para "${temaOpcional}" se foi informado).
2. "resumo_adaptacao_historia_ptbr": Descreva em 1 a 2 frases em PT-BR o arco da hist\xF3ria que vamos criar (como come\xE7a, o momento mais emocionante da cena e a li\xE7\xE3o de amor/f\xE9) para o utilizador poder editar se quiser.
3. "estilo_narracao_sugerido": Escolha entre "narracao_100_pura" (100% apenas narrador contando a hist\xF3ria), "voice_over_narrador" (narrador na hist\xF3ria + mascote), "narracao_oracao_suave" (ora\xE7\xE3o/devocional em off), "lip_sync_1a_pessoa" (personagem falando em 1\xAA pessoa), "dialogo_misto" ou "dialogo_100_personagens".
4. "proporcao_sugerida": Se for um Short ou v\xEDdeo curto vertical, retorne OBRIGATORIAMENTE "9:16". Caso seja um filme longo horizontal, retorne "16:9".
5. "takes_sugeridos": Se for Short ("9:16"), retorne 6 (48 segundos) ou 5 (40 segundos). Se for horizontal longo ("16:9"), retorne 12 ou 15.
6. "modelo_sugerido": Se "9:16", retorne 4 (Short Narrativo 48s) ou 5 (Short Curiosidade 40s). NUNCA sugira Modelo 1 para um Short 9:16! Se "16:9", retorne 1, 2 ou 3.
7. "formula_viral_resumo": Explique em 2 frases curtas (PT-BR) como funciona o gancho, a emo\xE7\xE3o visual e o ritmo deste v\xEDdeo.
8. "instrucao_clonagem_estilo": Diretrizes detalhadas para o nosso Roteirista criar uma hist\xF3ria parecida com a deste v\xEDdeo (mesmo clima emocional, tipo de cenas, ritmo e li\xE7\xE3o), adaptada ao universo 3D Pixar do Mundo Encantado.`;
    const response = await generateWithResilience({
      primaryModel: "gemini-3.1-flash-lite",
      fallbackModel: "gemini-3.8-flash",
      contents: promptText,
      config: {
        responseMimeType: "application/json",
        responseSchema: analysisSchema
      }
    });
    const parsed = JSON.parse((response.text ?? "{}").trim());
    const finalIsShorts = meta.isShorts || parsed.proporcao_sugerida === "9:16";
    const finalProporcao = finalIsShorts ? "9:16" : "16:9";
    const finalTakes = finalIsShorts ? parsed.takes_sugeridos === 5 ? 5 : 6 : Number(parsed.takes_sugeridos) >= 8 ? Number(parsed.takes_sugeridos) : 12;
    const finalModelo = finalIsShorts ? parsed.modelo_sugerido === 5 ? 5 : 4 : parsed.modelo_sugerido >= 1 && parsed.modelo_sugerido <= 3 ? parsed.modelo_sugerido : 1;
    return res.json({
      success: true,
      reference: {
        videoId: meta.videoId,
        url: meta.canonicalWatchUrl,
        title: meta.title || parsed.tema_sugerido_ptbr || "V\xEDdeo de Refer\xEAncia",
        authorName: meta.authorName || "YouTube",
        thumbnailUrl: meta.thumbnailUrl,
        isShorts: finalIsShorts,
        ...parsed,
        proporcao_sugerida: finalProporcao,
        takes_sugeridos: finalTakes,
        modelo_sugerido: finalModelo
      }
    });
  } catch (error) {
    console.error("Erro ao analisar link do YouTube:", error);
    const formatted = formatApiErrorResponse(
      error,
      "N\xE3o foi poss\xEDvel analisar o link do YouTube agora. Tente novamente."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});
app.post("/api/youstory/generate", async (req, res) => {
  try {
    const {
      tema: rawTema,
      modelo = 5,
      estiloNarracao = "auto_modelo",
      modoVoz = "Modo C (100% Di\xE1logo)",
      opcaoModelo5 = "Op\xE7\xE3o 2 (Em Primeira Pessoa / Lip-Sync)",
      youtubeReferenceUrl = "",
      youtubeReferenceAnalysis = null,
      youtubeCustomProporcao,
      youtubeCustomTakesCount,
      youtubeAdaptationNotes = "",
      customModelConfig
    } = req.body;
    let tema = String(rawTema || "").trim();
    const cleanYtUrl = String(youtubeReferenceUrl || "").trim();
    let ytMeta = null;
    if (cleanYtUrl) {
      ytMeta = await fetchYouTubeOembedMetadata(cleanYtUrl);
      if (!tema) {
        tema = String(youtubeReferenceAnalysis?.tema_sugerido_ptbr || "").trim() || (ytMeta.title ? `Hist\xF3ria Inspirada em: ${ytMeta.title}` : "Hist\xF3ria B\xEDblica Infantil Inspirada em Refer\xEAncia do YouTube");
      }
    }
    if (!tema) {
      return res.status(400).json({
        error: "Digite um tema para a hist\xF3ria ou cole um link de v\xEDdeo do YouTube como modelo."
      });
    }
    const modelNum = Number(modelo) || 5;
    const defaultIsVertical = modelNum === 4 || modelNum === 5;
    const proporcao = cleanYtUrl && (youtubeCustomProporcao === "9:16" || youtubeCustomProporcao === "16:9") ? youtubeCustomProporcao : cleanYtUrl && (youtubeReferenceAnalysis?.proporcao_sugerida === "9:16" || ytMeta?.isShorts) ? "9:16" : customModelConfig?.proporcao === "9:16" || customModelConfig?.proporcao === "16:9" ? customModelConfig.proporcao : defaultIsVertical ? "9:16" : "16:9";
    const isVertical = proporcao === "9:16";
    const aspectPrefix = isVertical ? "Vertical 9:16 aspect ratio" : "16:9 widescreen aspect ratio";
    const validSpeechStyles = [
      "narracao_100_pura",
      "voice_over_narrador",
      "narracao_oracao_suave",
      "lip_sync_1a_pessoa",
      "dialogo_misto",
      "dialogo_100_personagens"
    ];
    let effectiveSpeechStyle = "dialogo_misto";
    if (validSpeechStyles.includes(estiloNarracao)) {
      effectiveSpeechStyle = estiloNarracao;
    } else if (cleanYtUrl && youtubeReferenceAnalysis?.estilo_narracao_sugerido && validSpeechStyles.includes(
      youtubeReferenceAnalysis.estilo_narracao_sugerido
    )) {
      effectiveSpeechStyle = youtubeReferenceAnalysis.estilo_narracao_sugerido;
    } else if (customModelConfig?.estiloFala && validSpeechStyles.includes(customModelConfig.estiloFala)) {
      effectiveSpeechStyle = customModelConfig.estiloFala;
    } else if (modelNum === 3) {
      effectiveSpeechStyle = "narracao_oracao_suave";
    } else if (modelNum === 2 || modelNum === 4) {
      effectiveSpeechStyle = "lip_sync_1a_pessoa";
    } else if (modelNum === 5) {
      effectiveSpeechStyle = opcaoModelo5.includes("Narra\xE7\xE3o") ? "voice_over_narrador" : "lip_sync_1a_pessoa";
    } else {
      effectiveSpeechStyle = modoVoz.includes("Narrador") ? "voice_over_narrador" : modoVoz.includes("Misto") ? "dialogo_misto" : "dialogo_100_personagens";
    }
    const defaultTakesByModel = {
      1: 15,
      2: 12,
      3: 12,
      4: 6,
      5: 5
    };
    const customTakesCount = cleanYtUrl && Number(youtubeCustomTakesCount) >= 3 ? Math.min(18, Math.max(3, Number(youtubeCustomTakesCount))) : cleanYtUrl && Number(youtubeReferenceAnalysis?.takes_sugeridos) >= 3 ? Math.min(
      18,
      Math.max(3, Number(youtubeReferenceAnalysis.takes_sugeridos))
    ) : Number(customModelConfig?.takesCount) || defaultTakesByModel[modelNum] || 6;
    const totalSeconds = customTakesCount * 8;
    const penultimateTake = Math.max(2, customTakesCount - 1);
    const speechDirective = buildSpeechStyleDirective(
      effectiveSpeechStyle,
      tema,
      customTakesCount,
      totalSeconds
    );
    const takesCountRule = cleanYtUrl ? `MODO ESPECIAL ATIVO: V\xCDDEO BASEADO EM MODELO DO YOUTUBE (Propor\xE7\xE3o ${proporcao} | EXATAMENTE ${customTakesCount} Takes de 8s = ${totalSeconds} Segundos no total):
DIRETIVA OBRIGAT\xD3RIA DE NARRA\xC7\xC3O / ESTILO DE FALA (PRIORIDADE M\xC1XIMA):
${speechDirective.styleRuleText}

COMO ADAPTAR A HIST\xD3RIA AO V\xCDDEO MODELO DO YOUTUBE:
- Adapte a hist\xF3ria "${tema}" seguindo fielmente o clima emocional, ritmo de cenas e estilo narrativo do v\xEDdeo de refer\xEAncia!
${youtubeAdaptationNotes ? `- Notas de Adapta\xE7\xE3o da Hist\xF3ria definidas pelo utilizador: ${youtubeAdaptationNotes}` : youtubeReferenceAnalysis?.resumo_adaptacao_historia_ptbr ? `- Arco da Hist\xF3ria a Desenvolver: ${youtubeReferenceAnalysis.resumo_adaptacao_historia_ptbr}` : ""}
ARQUITETURA EL\xC1STICA OBRIGAT\xD3RIA PARA CABER EXATAMENTE EM ${customTakesCount} TAKES (${totalSeconds}s) SEM CORTAR A HIST\xD3RIA:
${speechDirective.take01RuleText}
- TAKES DO MEIO (Take 02 at\xE9 Take 0${penultimateTake}): Voc\xEA tem exatos ${customTakesCount - 2} takes centrais para desenvolver a hist\xF3ria COMPLETA inspirada na refer\xEAncia (In\xEDcio envolvente -> Cl\xEDmax emocionante -> Conclus\xE3o e li\xE7\xE3o de amor/f\xE9 clara no Take 0${penultimateTake}). NUNCA deixe a hist\xF3ria incompleta ou cortada no meio!
${speechDirective.lastTakeRuleText}` : `MODELO ${modelNum} CONFIGURADO (${customModelConfig?.nome || `Modelo ${modelNum}`} | Propor\xE7\xE3o ${proporcao} | EXATAMENTE ${customTakesCount} Takes de 8s = ${totalSeconds} Segundos no total):
CONCEITO DO MODELO: ${customModelConfig?.conceitoInstrucao || "Hist\xF3ria b\xEDblica e moral em 3D Pixar com gancho forte nos primeiros 3 segundos, desenvolvimento emocionante e chamada final."}
DIRETIVA OBRIGAT\xD3RIA DE NARRA\xC7\xC3O / ESTILO DE FALA (PRIORIDADE M\xC1XIMA):
${speechDirective.styleRuleText}
${customModelConfig?.gemCompetencia ? `
COMPET\xCANCIA BASE DO MODELO (GEM):
${customModelConfig.gemCompetencia}
(Nota: Respeite sempre a DIRETIVA OBRIGAT\xD3RIA DE NARRA\xC7\xC3O acima caso ela pe\xE7a 100% Apenas Narra\xE7\xE3o ou outro estilo espec\xEDfico!)
` : ""}
ARQUITETURA EL\xC1STICA OBRIGAT\xD3RIA PARA CABER EXATAMENTE EM ${customTakesCount} TAKES (${totalSeconds}s) SEM CORTAR A HIST\xD3RIA:
${speechDirective.take01RuleText}
- TAKES DO MEIO (Take 02 at\xE9 Take 0${penultimateTake}): Voc\xEA tem exatos ${customTakesCount - 2} takes centrais para contar a hist\xF3ria COMPLETA (In\xEDcio do acontecimento -> Cl\xEDmax visual emocionante -> Conclus\xE3o e li\xE7\xE3o moral/espiritual clara no Take 0${penultimateTake}). NUNCA deixe a hist\xF3ria incompleta ou cortada no meio!
${speechDirective.lastTakeRuleText}`;
    const youtubeReferenceBlock = cleanYtUrl ? `
[MODELO DE REFER\xCANCIA YOUTUBE \u2014 ADAPTAR HIST\xD3RIA, F\xD3RMULA E ESTILO NARRATIVO (ZERO PL\xC1GIO)]:
- Link de Refer\xEAncia fornecido pelo utilizador: ${ytMeta?.canonicalWatchUrl || cleanYtUrl}
${ytMeta?.title ? `- T\xEDtulo Original do V\xEDdeo de Refer\xEAncia: "${ytMeta.title}" (Canal: ${ytMeta.authorName || "YouTube"})` : ""}
${youtubeReferenceAnalysis?.formula_viral_resumo ? `- F\xF3rmula Viral Detectada: ${youtubeReferenceAnalysis.formula_viral_resumo}` : ""}
${youtubeAdaptationNotes ? `- Adapta\xE7\xE3o da Hist\xF3ria Solicitada: ${youtubeAdaptationNotes}` : youtubeReferenceAnalysis?.resumo_adaptacao_historia_ptbr ? `- Resumo da Adapta\xE7\xE3o da Hist\xF3ria: ${youtubeReferenceAnalysis.resumo_adaptacao_historia_ptbr}` : ""}
${youtubeReferenceAnalysis?.instrucao_clonagem_estilo ? `- Diretriz de Clonagem Criativa: ${youtubeReferenceAnalysis.instrucao_clonagem_estilo}` : "- Analise a estrutura de gancho, ritmo de cortes, estilo de narrativa e gatilhos emocionais deste v\xEDdeo de refer\xEAncia e crie uma hist\xF3ria parecida, 100% original e in\xE9dita para o tema abaixo no universo 3D Pixar do Mundo Encantado."}
` : "";
    const systemInstruction = `Voc\xEA \xE9 o motor central de produ\xE7\xE3o do canal "Mundo Encantado (YouStoryAI)", especializado em criar roteiros, prompts de gera\xE7\xE3o de v\xEDdeo em movimento para Google Veo / Omni Flash em estilo 3D Disney/Pixar, locu\xE7\xF5es e SEO para o p\xFAblico infantil (2 a 8 anos).

REGRAS DE OURO INEGOCI\xC1VEIS (OBRIGAT\xD3RIO CUMPRIR 100%):
1. IDIOMA 100% PORTUGU\xCAS DO BRASIL (PT-BR):
   - Todas as falas, narra\xE7\xF5es, t\xEDtulos, descri\xE7\xF5es e tags devem ser estritamente em PT-BR natural e infantil.
   - PROIBIDO usar termos de Portugal (PT-PT) como "apanhei-te", "est\xE1s a orar", "inscrevam-se", "gosto", "ecr\xE3".
   - USE SEMPRE: "Te peguei", "voc\xEA est\xE1 orando", "deixa o seu like e se inscreve no canal".
   - ${speechDirective.isPureNarration ? "MODO 100% APENAS NARRA\xC7\xC3O ATIVO: Todos os takes devem ter tipo_audio = 'voice_over' e personagem_voz = 'Narrador Contador de Hist\xF3rias'. NUNCA coloque 'saying in Brazilian Portuguese' dentro do prompt_veo_en; coloque sempre 'no speaking, expressive facial reactions and cinematic 3D action'." : 'Nos prompts visuais em ingl\xEAs que possuam fala direta do personagem (tipo_audio = "lip_sync"), inclua obrigatoriamente no final da a\xE7\xE3o: saying in Brazilian Portuguese (PT-BR): "[fala exata em PT-BR]". J\xE1 nos takes narrados em off (tipo_audio = "voice_over"), coloque "no speaking, expressive facial reactions".'}

2. ESTRUTURA DE PROMPTS (VISUAL EM EN COM MOVIMENTO + FALA/NARRA\xC7\xC3O EM PT-BR):
   - Todo o cen\xE1rio, ilumina\xE7\xE3o, c\xE2mera, movimento f\xEDsico dos personagens (walking, waving, smiling, pointing, expressive hand gestures, dynamic 3D animation) e roupas devem ser descritos em Ingl\xEAs (EN) detalhado come\xE7ando com "${aspectPrefix}, ".
   - O texto falado ou narrado em Portugu\xEAs do Brasil (PT-BR) vai em "fala_ptbr".

3. DURA\xC7\xC3O EXATA DE 8 SEGUNDOS POR TAKE:
   - Cada take equivale a uma gera\xE7\xE3o de v\xEDdeo de 8 segundos (duracao_segundos = 8).
   - As falas ou narra\xE7\xF5es de cada take devem ser curtas (1 a 2 frases r\xE1pidas, m\xE1ximo 18 a 22 palavras) para caberem perfeitamente dentro dos 8 segundos sem cortar.

4. MASCOTE OFICIAL DO CANAL (DESCRI\xC7\xC3O FIXA OBRIGAT\xD3RIA):
   - Sempre que o Mascote aparecer (Obrigat\xF3rio no Take 01 e no \xDAltimo Take de todos os v\xEDdeos), use EXATAMENTE este prompt base:
     ${MASCOTE_PROMPT_FIXO}

5. REGRA DE ABERTURA E FECHAMENTO (CTA FINAL):
   - TAKE 01 (Abertura): O Mascote Oficial abre sempre o v\xEDdeo dando boas-vindas ou aparecendo no gancho inicial sobre o tema.
   - \xDALTIMO TAKE (Fechamento + CTA + Bot\xF5es 3D): O Mascote Oficial aparece JUNTO com o(s) personagem(ns) principal(is) da hist\xF3ria no cen\xE1rio final, sorrindo e acenando, enquanto o Mascote aponta para os bot\xF5es 3D na tela.
   - Trecho obrigat\xF3rio no prompt_veo_en do \xFAltimo take:
     ${speechDirective.closingPromptRuleText}

6. CONSIST\xCANCIA VISUAL EXTREMA (ZERO REFER\xCANCIAS CRUZADAS):
   - A API de v\xEDdeo n\xE3o tem mem\xF3ria entre um take e outro.
   - NUNCA escreva "the same boy", "the same room", "he continues walking", "o mesmo menino".
   - Em TODOS os takes (do 1 ao \xFAltimo), voc\xEA DEVE repetir a descri\xE7\xE3o f\xEDsica completa em Ingl\xEAs de cada personagem presente na cena (idade, cabelo, olhos, roupa, cores) e a descri\xE7\xE3o completa do ambiente/ilumina\xE7\xE3o.

7. REGRA OFICIAL DA THUMBNAIL EM 3 ZONAS DE ALT\xCDSSIMO CTR (PADR\xC3O OBRIGAT\xD3RIO EM TODOS OS MODELOS 1 A 5):
   - Propor\xE7\xE3o obrigat\xF3ria: "${aspectPrefix}".
   - Crie um "titulo_capa_ptbr" curto, explosivo e muito chamativo em MAI\xDASCULAS (4 a 7 palavras em PT-BR de acordo com o tema do v\xEDdeo, ex: "SANS\xC3O: O HOMEM MAIS FORTE DA B\xCDBLIA!", "NO\xC9: A ARCA GIGANTE DE DEUS!", "DAVI: O MENINO QUE VENCEU O GIGANTE!", "JONAS E O GRANDE PEIXE!").
   - O "prompt_en" da Thumbnail DEVE seguir obrigatoriamente o layout de P\xF3ster 3D Disney/Pixar dividido em 3 zonas:
     1) TOP ZONE (Topo da Imagem): Nuvens brancas fofas e estrelas douradas 3D brilhantes no c\xE9u azul vibrante com o logo 3D colorido gigante "MUNDO ENCANTADO" (palavra "MUNDO" em amarelo ouro em cima e "ENCANTADO" colorido arco-\xEDris embaixo) + o nosso menino Mascote (6 anos, cabelo castanho cacheado, camiseta amarela) espiando alegremente na nuvem superior esquerda fazendo sinal de "joinha" (thumbs-up).
     2) CENTER ZONE (Centro em Destaque): O personagem b\xEDblico principal da hist\xF3ria em pose \xE9pica, carism\xE1tica e expressiva em 3D Pixar no centro da cena + o nosso menino Mascote (cabelo castanho cacheado, camiseta amarela) no canto inferior direito olhando para o personagem principal com express\xE3o de pura admira\xE7\xE3o e encantamento (olhos grandes brilhando e as duas m\xE3ozinhas nas bochechas).
     3) BOTTOM ZONE (Placa de Madeira na Base com T\xEDtulo 3D): Na parte inferior da capa, uma placa r\xFAstica de madeira iluminada trazendo escrito em letras 3D gigantes o "titulo_capa_ptbr" em amarelo ouro brilhante e branco com contorno vermelho vibrante ("a rustic wooden plank sign board at the bottom featuring the giant 3D title '[titulo_capa_ptbr]' in glossy golden-yellow and white 3D letters with a thick vibrant red 3D outline").

8. SUPER SEO VIRAL YOUTUBE & SHORTS (AGENTE 5 TURBINADO):
   - T\xEDtulos (3 op\xE7\xF5es): Crie t\xEDtulos magn\xE9ticos de alt\xEDssimo CTR em PT-BR (m\xE1ximo 85 caracteres), usando gatilhos de curiosidade e emo\xE7\xE3o infantil/familiar.${isVertical ? ' Inclua "#Shorts" no final do t\xEDtulo principal.' : ""}
   - Descri\xE7\xE3o Completa e Profissional (m\xEDnimo de 140 palavras em PT-BR):
     1) Primeiras 2 linhas com Gancho Forte + Palavras-Chave Principais (aparecem na pesquisa do YouTube).
     2) Sinopse envolvente da hist\xF3ria b\xEDblica/moral para pais e crian\xE7as (usando termos buscados como "Hist\xF3rias B\xEDblicas Infantis", "Desenho B\xEDblico 3D", "Mundo Encantado", "Ensinamentos de Jesus para Crian\xE7as").
     3) \u2728 "O que as crian\xE7as aprendem neste v\xEDdeo:" (3 pontos curtos com emojis sobre f\xE9, amor, coragem ou partilha).
     4) \u23F1\uFE0F Cap\xEDtulos do V\xEDdeo (ex: 00:00 Abertura Mundo Encantado | 00:08 A Hist\xF3ria B\xEDblica | 00:32 Deixe seu Like e Inscreva-se!).
     5) \u{1F4AC} Pergunta interativa para incentivar coment\xE1rios e \u{1F514} chamada carinhosa para se inscrever no canal Mundo Encantado.
     6) As hashtags oficiais no rodap\xE9 da descri\xE7\xE3o.
   - Tags (exatas 15 tags): Misture palavras-chave de cauda curta e cauda longa de alto volume de busca no YouTube Brasil (ex: historias biblicas para criancas, desenho biblico 3d pixar, mundo encantado, milagres de jesus infantil, desenho cristao infantil, etc.).
   - Hashtags (6 hashtags): Sempre inclua #MundoEncantado #HistoriasBiblicasInfantis #DesenhoBiblico3D #JesusParaCriancas${isVertical ? " #Shorts #YouTubeShorts" : " #DesenhoInfantil #BibliaParaCriancas"}.`;
    const userPrompt = `Produza o pacote completo e aut\xF4nomo para o tema: "${tema}".
${youtubeReferenceBlock}
Configura\xE7\xE3o do Modelo e Estilo de Narra\xE7\xE3o:
${takesCountRule}

Entregue o JSON rigorosamente estruturado contendo:
- modelo: ${modelNum}
- proporcao: "${proporcao}"
- personagens: Lista com o Mascote Mundo Encantado + personagens da hist\xF3ria (nome, prompt_fisico_en completo em estilo 3D Pixar/Disney e perfil_voz_ptbr).
- takes: Lista completa de takes de 8 segundos seguindo todas as regras de ouro, repetindo a descri\xE7\xE3o f\xEDsica integral dos personagens em cada prompt_veo_en (zero refer\xEAncias cruzadas) e descrevendo a\xE7\xF5es e movimentos vivos em 3D.
- seo: 3 t\xEDtulos magn\xE9ticos de alto CTR em PT-BR, descri\xE7\xE3o completa e rica em SEO (com gancho, sinopse, li\xE7\xE3o de f\xE9, cap\xEDtulos 00:00 e chamada de inscri\xE7\xE3o), exatas 15 tags estrat\xE9gicas de alto volume de busca em PT-BR e 6 hashtags virais.
- thumbnail: aspect_ratio ("${proporcao}"), titulo_capa_ptbr (t\xEDtulo curto e chamativo em MAI\xDASCULAS para a placa de madeira da capa, ex: "SANS\xC3O: O HOMEM MAIS FORTE DA B\xCDBLIA!"), prompt_en completo com as 3 Zonas Obrigat\xF3rias (Topo com logo "MUNDO ENCANTADO" + Mascote fazendo joinha, Centro com Her\xF3i + Mascote admirado com m\xE3ozinhas no rosto, Base com placa de madeira e o titulo_capa_ptbr em letras 3D amarelas/brancas com contorno vermelho), e ideia_visual_ptbr.`;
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
                perfil_voz_ptbr: { type: Type.STRING }
              },
              required: ["nome", "prompt_fisico_en", "perfil_voz_ptbr"]
            }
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
                  description: "lip_sync ou voice_over"
                },
                personagem_voz: {
                  type: Type.STRING,
                  description: "Nome do personagem que fala ou Narrador"
                },
                prompt_veo_en: { type: Type.STRING },
                fala_ptbr: { type: Type.STRING }
              },
              required: [
                "numero_take",
                "duracao_segundos",
                "tipo_audio",
                "personagem_voz",
                "prompt_veo_en",
                "fala_ptbr"
              ]
            }
          },
          seo: {
            type: Type.OBJECT,
            properties: {
              titulos: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              descricao: { type: Type.STRING },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              hashtags: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: ["titulos", "descricao", "tags", "hashtags"]
          },
          thumbnail: {
            type: Type.OBJECT,
            properties: {
              aspect_ratio: { type: Type.STRING },
              titulo_capa_ptbr: { type: Type.STRING },
              prompt_en: { type: Type.STRING },
              ideia_visual_ptbr: { type: Type.STRING }
            },
            required: [
              "aspect_ratio",
              "titulo_capa_ptbr",
              "prompt_en",
              "ideia_visual_ptbr"
            ]
          }
        },
        required: [
          "modelo",
          "proporcao",
          "personagens",
          "takes",
          "seo",
          "thumbnail"
        ]
      }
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
                mimeType: "video/*"
              }
            },
            { text: userPrompt }
          ],
          config: generationConfig
        });
      } catch {
        response = await generateWithResilience({
          primaryModel: "gemini-3.8-flash",
          fallbackModel: "gemini-3.1-flash-lite",
          contents: userPrompt,
          config: generationConfig
        });
      }
    } else {
      response = await generateWithResilience({
        primaryModel: "gemini-3.8-flash",
        fallbackModel: "gemini-3.1-flash-lite",
        contents: userPrompt,
        config: generationConfig
      });
    }
    const parsed = JSON.parse((response.text ?? "{}").trim());
    if (Array.isArray(parsed.takes) && parsed.takes.length > 0) {
      const totalTakesLen = parsed.takes.length;
      parsed.takes = parsed.takes.map((t, idx) => {
        const isFirstOrLast = idx === 0 || idx === totalTakesLen - 1;
        let tipoAudio = t.tipo_audio;
        let personagemVoz = t.personagem_voz;
        let promptVeoEn = String(t.prompt_veo_en || "");
        if (effectiveSpeechStyle === "narracao_100_pura") {
          tipoAudio = "voice_over";
          personagemVoz = "Narrador Contador de Hist\xF3rias";
          promptVeoEn = promptVeoEn.replace(
            /,?\s*saying in Brazilian Portuguese \(PT-BR\):\s*"[^"]*"/gi,
            ", no speaking, expressive facial reactions"
          ).replace(
            /,?\s*talking directly to (the )?camera/gi,
            ", expressive cinematic 3D action, no speaking"
          );
          if (!/no speaking/i.test(promptVeoEn)) {
            promptVeoEn = `${promptVeoEn.replace(/\.?\s*$/, "")}, no speaking, expressive facial reactions.`;
          }
        } else if ((effectiveSpeechStyle === "voice_over_narrador" || effectiveSpeechStyle === "narracao_oracao_suave") && !isFirstOrLast) {
          tipoAudio = "voice_over";
          if (!personagemVoz || !String(personagemVoz).toLowerCase().includes("narrador")) {
            personagemVoz = "Narrador Contador de Hist\xF3rias";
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
          prompt_veo_en: promptVeoEn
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
        proporcao
      );
    }
    return res.json({
      success: true,
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      resolvedTema: tema,
      effectiveSpeechStyle,
      data: parsed
    });
  } catch (error) {
    console.error("Erro na gera\xE7\xE3o YouStoryAI:", error);
    const formatted = formatApiErrorResponse(
      error,
      "O servidor de IA est\xE1 com alta demanda tempor\xE1ria. Tente novamente em alguns segundos."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});
app.post("/api/youstory/tts", async (req, res) => {
  try {
    const {
      text,
      voiceName = "Puck",
      perfilVoz = "Voz infantil alegre, entusiasmada, acolhedora, sotaque Brasileiro (PT-BR)"
    } = req.body;
    if (!text || typeof text !== "string") {
      return res.status(400).json({ error: "O texto da fala em PT-BR \xE9 obrigat\xF3rio." });
    }
    const cacheKey = `${voiceName}::${text.trim()}`;
    if (ttsCache.has(cacheKey)) {
      return res.json({
        success: true,
        audioDataUrl: ttsCache.get(cacheKey),
        voiceName,
        cached: true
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
                style: `Portugu\xEAs do Brasil (PT-BR) natural e expressivo para p\xFAblico infantil. ${perfilVoz}`
              }
            }
          ]
        }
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
                "Fenrir"
              ].includes(voiceName) ? voiceName : "Puck"
            }
          }
        }
      }
    });
    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      return res.status(500).json({
        error: "N\xE3o foi poss\xEDvel gerar o \xE1udio neste instante."
      });
    }
    const rawBuf = Buffer.from(base64Audio, "base64");
    let wavBase64 = base64Audio;
    if (rawBuf.length > 44 && rawBuf.subarray(0, 4).toString("ascii") !== "RIFF") {
      const sampleRate = 24e3;
      const numChannels = 1;
      const bitsPerSample = 16;
      const byteRate = sampleRate * numChannels * bitsPerSample / 8;
      const blockAlign = numChannels * bitsPerSample / 8;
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
      voiceName
    });
  } catch (error) {
    console.error("Erro no TTS PT-BR:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Falha ao sintetizar a locu\xE7\xE3o PT-BR. Tente novamente."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});
app.post("/api/youstory/render-image", async (req, res) => {
  try {
    const {
      promptEn,
      aspectRatio = "16:9",
      isThumbnail = false,
      coverTitlePtbr,
      tema
    } = req.body;
    if (!promptEn || typeof promptEn !== "string") {
      return res.status(400).json({ error: "O prompt visual em ingl\xEAs \xE9 obrigat\xF3rio." });
    }
    const validAspect = aspectRatio === "9:16" ? "9:16" : "16:9";
    const effectiveThumbTitle = isThumbnail ? deriveImpactCoverTitlePtbr(tema || "", coverTitlePtbr) : "";
    const finalImagePrompt = isThumbnail ? enforceOfficial3ZonePosterPrompt(
      promptEn,
      effectiveThumbTitle,
      validAspect
    ) : `${promptEn.replace(/,?\s*saying in Brazilian Portuguese \(PT-BR\):\s*["“].*?["”]$/i, "")}. Pure 3D Pixar movie scene frame, strictly no floating titles in the sky, no speech bubbles, no text or subtitles on screen.`;
    const cacheKey = `${validAspect}::${isThumbnail ? "thumb3z" : "scene"}::${finalImagePrompt.trim()}`;
    if (imageCache.has(cacheKey)) {
      return res.json({
        success: true,
        imageUrl: imageCache.get(cacheKey),
        cached: true
      });
    }
    const response = await generateWithResilience({
      primaryModel: "gemini-3.1-flash-lite-image",
      fallbackModel: "gemini-nano-banana-2.1",
      contents: {
        parts: [{ text: finalImagePrompt }]
      },
      config: {
        imageConfig: {
          aspectRatio: validAspect
        }
      }
    });
    let imageUrl = null;
    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType ?? "image/png";
        imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        break;
      }
    }
    if (!imageUrl) {
      return res.status(500).json({
        error: "N\xE3o foi poss\xEDvel renderizar a arte 3D neste momento."
      });
    }
    imageCache.set(cacheKey, imageUrl);
    scheduleSavePersistentMediaCache(ttsCache, imageCache);
    return res.json({
      success: true,
      imageUrl
    });
  } catch (error) {
    console.error("Erro na gera\xE7\xE3o de imagem 3D Pixar:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Erro ao gerar imagem 3D Pixar. Tente novamente em alguns segundos."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});
app.post("/api/youstory/render-veo-take", async (req, res) => {
  try {
    const {
      promptEn,
      aspectRatio = "16:9",
      referenceImageDataUrl,
      durationSeconds = 8
    } = req.body;
    if (!promptEn) {
      return res.status(400).json({ error: "O prompt Veo em ingl\xEAs \xE9 obrigat\xF3rio." });
    }
    const validAspect = aspectRatio === "9:16" ? "9:16" : "16:9";
    const numDur = Number(durationSeconds);
    const validDuration = numDur === 5 ? "5s" : numDur === 6 ? "6s" : "8s";
    const cacheKey = `${validAspect}::${validDuration}::${promptEn.trim()}`;
    const legacyCacheKey = `${validAspect}::${promptEn.trim()}`;
    if (veoVideoCache.has(cacheKey) || veoVideoCache.has(legacyCacheKey)) {
      return res.json({
        success: true,
        videoDataUrl: veoVideoCache.get(cacheKey) || veoVideoCache.get(legacyCacheKey),
        cached: true
      });
    }
    let interactionInput = `${promptEn}. Smooth 3D Pixar/Disney character animation with expressive facial movement, natural body motion, and lively cinematic lighting.`;
    if (referenceImageDataUrl && typeof referenceImageDataUrl === "string" && referenceImageDataUrl.startsWith("data:image/")) {
      const commaIdx = referenceImageDataUrl.indexOf(",");
      const header = referenceImageDataUrl.slice(0, commaIdx);
      const base64Data = referenceImageDataUrl.slice(commaIdx + 1);
      const mimeMatch = header.match(/data:(.*?);base64/);
      const mimeType = mimeMatch ? mimeMatch[1] : "image/png";
      interactionInput = [
        {
          type: "image",
          mime_type: mimeType,
          data: base64Data
        },
        {
          type: "text",
          text: `Animate this 3D Pixar scene with lively character motion, expressive talking/gestures, and smooth camera movement: ${promptEn}`
        }
      ];
    }
    const candidateKeys = getOrderedCandidateKeys();
    const keysToTry = candidateKeys.length > 0 ? candidateKeys : [""];
    let interaction = null;
    let lastVeoError = null;
    for (const apiKey of keysToTry) {
      let keyFailed = false;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const ai = getGenAIClient(apiKey || void 0);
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
                resolution: "720p"
              }
            },
            { timeout: 3e5 }
          );
          break;
        } catch (veoErr) {
          lastVeoError = veoErr;
          const msg = String(veoErr?.message || "");
          if (keysToTry.length > 1 && markKeyExhaustedIfNeeded(apiKey, msg)) {
            keyFailed = true;
            break;
          }
          const isTransient = msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("overloaded");
          if (isTransient && attempt < 2) {
            await new Promise((r) => setTimeout(r, 2e3));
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
    const videoPart = interaction.output_video;
    if (videoPart?.data) {
      const mime = videoPart.mime_type || "video/mp4";
      const videoDataUrl = `data:${mime};base64,${videoPart.data}`;
      veoVideoCache.set(cacheKey, videoDataUrl);
      scheduleSavePersistentVeoCache(veoVideoCache);
      return res.json({
        success: true,
        videoDataUrl
      });
    }
    if (videoPart?.uri) {
      veoVideoCache.set(cacheKey, videoPart.uri);
      scheduleSavePersistentVeoCache(veoVideoCache);
      return res.json({
        success: true,
        videoDataUrl: videoPart.uri
      });
    }
    for (const step of interaction.steps || []) {
      if (step.type === "model_output" && Array.isArray(step.content)) {
        const vid = step.content.find((c) => c.type === "video");
        if (vid?.data) {
          const mime = vid.mime_type || "video/mp4";
          const videoDataUrl = `data:${mime};base64,${vid.data}`;
          veoVideoCache.set(cacheKey, videoDataUrl);
          scheduleSavePersistentVeoCache(veoVideoCache);
          return res.json({
            success: true,
            videoDataUrl
          });
        }
        if (vid?.uri) {
          veoVideoCache.set(cacheKey, vid.uri);
          scheduleSavePersistentVeoCache(veoVideoCache);
          return res.json({
            success: true,
            videoDataUrl: vid.uri
          });
        }
      }
    }
    return res.status(500).json({
      error: "O modelo de v\xEDdeo n\xE3o retornou os bytes do clipe."
    });
  } catch (error) {
    console.error("Erro ao gerar clipe Veo / Omni Flash 1.2:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Falha ao gerar v\xEDdeo em movimento Veo / Omni Flash."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});
app.post("/api/youstory/ai-edit", async (req, res) => {
  try {
    const { instruction, currentProject } = req.body;
    if (!instruction || !currentProject) {
      return res.status(400).json({
        error: "Informe o comando de edi\xE7\xE3o para a IA."
      });
    }
    const systemInstruction = `Voc\xEA \xE9 o Agente 7 (Diretor e Editor de P\xF3s-Produ\xE7\xE3o Cinematogr\xE1fica 3D Pixar) do canal infantil "Mundo Encantado (YouStoryAI)".
O usu\xE1rio j\xE1 tem um projeto gerado e pediu uma melhoria ou edi\xE7\xE3o na apresenta\xE7\xE3o do v\xEDdeo.
Voc\xEA deve analisar o pedido do usu\xE1rio ("${instruction}") e retornar:
1. As configura\xE7\xF5es visuais e sonoras de P\xF3s-Produ\xE7\xE3o recomendadas (use EXATAMENTE um dos IDs oficiais abaixo):
   - subtitleStyle: "retention_pop" (Badge Pop Dourado c/ caixa preta e borda ouro), "big_kids" (Badge Infantil Gigante), "neon_sky_badge" (Badge Neon Celeste), "emerald_kids_badge" (Badge Esmeralda Kids), "parchment_gold" (Badge Pergaminho B\xEDblico), "shorts_impact_3d" (Shorts Impacto 3D), "karaoke_gold" (Karaok\xEA Dourado), "cinema_clean" (Cl\xE1ssico limpo) ou "none" (Sem legenda).
   - magicParticles: true ou false.
   - particleStyle: "auto_context", "gold_stars", "divine_dust", "glowing_hearts", "ocean_bubbles", "musical_notes", "blessing_rain", "celestial_glow", "joyful_confetti" ou "off".
   - transitionStyle: "page_turn" (Virar P\xE1gina de Livro + Som de Folha), "glitch_flash" (Glitch Digital Curiosidades), "magic_flash", "circle_iris", "starlight_curtain", "zoom_punch", "celestial_glow_fade" ou "smooth_fade".
   - colorGrading: "pixar_warm" (Quente e Dourado), "vibrant_pop" (Ultra Colorido) ou "soft_dream" (Suave Acolhedor).
   - bgMusicMood: "auto_smart", "celestial_harp", "joyful_adventure", "miracle_strings", "heroic_victory", "shepherd_flute", "water_wonder", "gentle_lullaby", "jericho_trumpets", "eden_garden", "ancient_desert", "jesus_piano", "kids_celebration", "bethlehem_stars", "little_hero" ou "none".
   - cameraMotion: "dynamic_3d" (Zoom e Panor\xE2mica Din\xE2mica) ou "gentle_float" (Flutua\xE7\xE3o Suave).
2. Os takes atualizados (caso o usu\xE1rio tenha pedido para deixar as falas mais emocionantes, mais curtas, mais alegres, corrigir algum take espec\xEDfico ou melhorar os prompts visuais em ingl\xEAs mantendo as 7 Regras de Ouro).
3. Um resumo curto em PT-BR explicando o que voc\xEA editou no v\xEDdeo.`;
    const prompt = `Comando de Edi\xE7\xE3o do Usu\xE1rio: "${instruction}"
Configura\xE7\xE3o Atual de P\xF3s-Produ\xE7\xE3o: ${JSON.stringify(
      currentProject.postProduction || {}
    )}
Projeto Atual (Takes e Personagens):
${JSON.stringify(
      {
        tema: currentProject.tema,
        proporcao: currentProject.proporcao,
        personagens: currentProject.personagens,
        takes: currentProject.takes.map((t) => ({
          numero_take: t.numero_take,
          personagem_voz: t.personagem_voz,
          tipo_audio: t.tipo_audio,
          prompt_veo_en: t.prompt_veo_en,
          fala_ptbr: t.fala_ptbr
        }))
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
                cameraMotion: { type: Type.STRING }
              },
              required: [
                "subtitleStyle",
                "magicParticles",
                "colorGrading",
                "bgMusicMood",
                "cameraMotion"
              ]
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
                  fala_ptbr: { type: Type.STRING }
                },
                required: [
                  "numero_take",
                  "personagem_voz",
                  "tipo_audio",
                  "prompt_veo_en",
                  "fala_ptbr"
                ]
              }
            }
          },
          required: [
            "resumo_edicao_ptbr",
            "post_production_config",
            "updated_takes"
          ]
        }
      }
    });
    const parsed = JSON.parse((response.text ?? "{}").trim());
    return res.json({
      success: true,
      data: parsed
    });
  } catch (error) {
    console.error("Erro no Agente 7 Editor IA:", error);
    const formatted = formatApiErrorResponse(
      error,
      "N\xE3o foi poss\xEDvel aplicar a edi\xE7\xE3o de IA agora."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});
app.post("/api/youstory/regenerate-seo", async (req, res) => {
  try {
    const { tema, proporcao = "9:16", takes = [] } = req.body;
    const isVertical = proporcao === "9:16";
    const resumoFalas = Array.isArray(takes) ? takes.map((t) => `Take 0${t.numero_take}: ${t.fala_ptbr}`).join("\n") : "";
    const seoPrompt = `Voc\xEA \xE9 o Especialista S\xEAnior de SEO para YouTube Infantil Crist\xE3o do canal "Mundo Encantado (YouStoryAI)" (p\xFAblico 2 a 8 anos e pais/fam\xEDlias no Brasil, 100% PT-BR).
Crie um pacote de SUPER SEO VIRAL completo e altamente otimizado para ranquear em 1\xBA lugar na busca do YouTube e no algoritmo de recomenda\xE7\xE3o (${isVertical ? "YouTube Shorts 9:16" : "V\xEDdeo Longo 16:9"}) para o v\xEDdeo:
Tema: "${tema}"
Roteiro das falas:
${resumoFalas}

Regras obrigat\xF3rias:
1. titulos (3 op\xE7\xF5es de alt\xEDssimo CTR): T\xEDtulos magn\xE9ticos, emocionantes e curiosos em PT-BR.${isVertical ? ' Inclua "#Shorts" no final do 1\xBA t\xEDtulo.' : ""}
2. descricao (Descri\xE7\xE3o completa e estruturada com 150 a 240 palavras em PT-BR):
   - 2 primeiras linhas com Gancho Forte + Palavras-Chave de Busca.
   - Resumo envolvente da hist\xF3ria b\xEDblica usando palavras-chave ("Hist\xF3rias B\xEDblicas Infantis", "Desenho B\xEDblico 3D Pixar", "Mundo Encantado", "Ensinamentos de Jesus para Crian\xE7as").
   - Bloco "\u2728 O que as crian\xE7as aprendem neste epis\xF3dio:" com 3 li\xE7\xF5es de f\xE9/valores.
   - Bloco "\u23F1\uFE0F Cap\xEDtulos do V\xEDdeo:" (ex: 00:00 Abertura Mundo Encantado, 00:08 Hist\xF3ria B\xEDblica em 3D, etc.).
   - Pergunta interativa para coment\xE1rios + Chamada para deixar o Like e se Inscrever no canal Mundo Encantado + Hashtags no final.
3. tags (15 tags estrat\xE9gicas em PT-BR sem o s\xEDmbolo #): Termos mais buscados por pais, m\xE3es, professores de escolinha b\xEDblica e crian\xE7as no YouTube Brasil.
4. hashtags (6 hashtags com #): Incluindo #MundoEncantado #HistoriasBiblicasInfantis #DesenhoBiblico3D #JesusParaCriancas${isVertical ? " #Shorts #YouTubeShorts" : " #DesenhoInfantil #BibliaInfantil"}.`;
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
              items: { type: Type.STRING }
            },
            descricao: { type: Type.STRING },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            hashtags: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          },
          required: ["titulos", "descricao", "tags", "hashtags"]
        }
      }
    });
    const seoData = JSON.parse((response.text ?? "{}").trim());
    return res.json({ success: true, seo: seoData });
  } catch (error) {
    console.error("Erro ao turbinar SEO:", error);
    const formatted = formatApiErrorResponse(
      error,
      "Erro ao gerar Super SEO para o v\xEDdeo."
    );
    return res.status(formatted.status).json(formatted.body);
  }
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const viteModuleId = "vite";
    const { createServer: createViteServer } = await import(viteModuleId);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path2.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path2.join(distPath, "index.html"));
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
var server_default = app;
export {
  server_default as default
};
