import express from "express";
import path from "path";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

import {
  loadPersistentMediaCache,
  scheduleSavePersistentMediaCache,
  scheduleSavePersistentVeoCache,
} from "./src/services/serverDiskCache";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "50mb" }));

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
  aspectRatio: "16:9" | "9:16"
): string {
  const aspectPrefix =
    aspectRatio === "9:16"
      ? "Vertical 9:16 aspect ratio"
      : "16:9 widescreen aspect ratio";
  const safeTitle = coverTitlePtbr.replace(/"/g, "'").trim();
  const cleanScene = (rawPromptEn || "")
    .replace(/^Vertical 9:16 aspect ratio,?\s*/i, "")
    .replace(/^16:9 widescreen aspect ratio,?\s*/i, "")
    .trim();

  const hasWoodenSignTitle =
    cleanScene.toLowerCase().includes("wooden") &&
    cleanScene.toUpperCase().includes(safeTitle);

  if (hasWoodenSignTitle && cleanScene.includes("MUNDO ENCANTADO")) {
    return `${aspectPrefix}, ${cleanScene}`;
  }

  return `${aspectPrefix}, 3D Pixar/Disney movie poster masterpiece, vibrant high-CTR composition divided into 3 clear visual zones: (1) TOP ZONE: at the top of the bright sky among fluffy white clouds and glowing 3D golden stars, the giant colorful 3D text logo "MUNDO ENCANTADO" (bold yellow "MUNDO" on top, rainbow multicolor "ENCANTADO" below with strong outline) with a cute 6-year-old boy with voluminous dark brown curly hair and a yellow t-shirt peeking playfully from the top-left cloud giving a cheerful thumbs-up gesture; (2) CENTER ZONE: ${cleanScene}, while in the lower-right foreground the cute curly-haired mascot boy in a bright yellow t-shirt looks up at the main biblical character in wide-eyed amazement with both hands on his cheeks; (3) BOTTOM ZONE: at the bottom foreground, a rustic wooden plank sign board featuring the giant, ultra-legible 3D block title "${safeTitle}" in glossy golden-yellow and white 3D letters with a thick vibrant red 3D outline, warm golden rim lighting, ultra vibrant colors, 8k`;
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
app.post("/api/youstory/ideas", async (req, res) => {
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

// Endpoint 2: Motor Central de Produção (Agentes 1 a 6) -> Entrega os 5 Blocos + JSON Oficial
app.post("/api/youstory/generate", async (req, res) => {
  try {
    const {
      tema,
      modelo = 5,
      modoVoz = "Modo C (100% Diálogo)",
      opcaoModelo5 = "Opção 2 (Em Primeira Pessoa / Lip-Sync)",
      customModelConfig,
    } = req.body;

    if (!tema || typeof tema !== "string") {
      return res
        .status(400)
        .json({ error: "Digite ou selecione um tema para produzir o vídeo." });
    }

    const modelNum = Number(modelo) || 5;
    const defaultIsVertical = modelNum === 4 || modelNum === 5;
    const proporcao: "16:9" | "9:16" =
      customModelConfig?.proporcao === "9:16" ||
      customModelConfig?.proporcao === "16:9"
        ? customModelConfig.proporcao
        : defaultIsVertical
        ? "9:16"
        : "16:9";
    const isVertical = proporcao === "9:16";
    const aspectPrefix = isVertical
      ? "Vertical 9:16 aspect ratio"
      : "16:9 widescreen aspect ratio";

    let takesCountRule = "";
    const customTakesCount = Number(customModelConfig?.takesCount) || 0;

    if (customModelConfig && customTakesCount >= 3) {
      const totalSeconds = customTakesCount * 8;
      const lastTake = customTakesCount;
      const penultimateTake = customTakesCount - 1;
      const speechStyleRule =
        customModelConfig.estiloFala === "voice_over_narrador"
          ? "Nos takes do meio (Takes 02 até o Penúltimo Take), os personagens da história NÃO falam ('no speaking, expressive facial reactions'), tipo_audio = 'voice_over', e a história é conduzida por narração em off emocionante (exceto Take 01 e Último Take onde o Mascote fala direto para a câmera com lip_sync)."
          : customModelConfig.estiloFala === "lip_sync_1a_pessoa"
          ? "Nos takes do meio (Takes 02 até o Penúltimo Take), o próprio personagem bíblico olha para a câmera e fala em 1ª pessoa contando sua experiência ('talking directly to camera, saying in Brazilian Portuguese (PT-BR): \"...\"'), tipo_audio = 'lip_sync'."
          : "Combine diálogos diretos dos personagens (lip_sync) com ação expressiva.";

      takesCountRule = `MODELO ${modelNum} CONFIGURADO (${
        customModelConfig.nome || `Modelo ${modelNum}`
      } | Proporção ${proporcao} | EXATAMENTE ${customTakesCount} Takes de 8s = ${totalSeconds} Segundos no total):
CONCEITO DO MODELO: ${customModelConfig.conceitoInstrucao}
ESTILO DE VOZ / FALA: ${speechStyleRule}
${
  customModelConfig.gemCompetencia
    ? `\nCOMPETÊNCIA (GEM DO MODELO EDITÁVEL):\n${customModelConfig.gemCompetencia}\n`
    : ""
}
ARQUITETURA ELÁSTICA OBRIGATÓRIA PARA CABER EXATAMENTE EM ${customTakesCount} TAKES (${totalSeconds}s) SEM CORTAR A HISTÓRIA:
- TAKE 01 (00s-08s | GANCHO DE ALTO CTR): O Mascote Oficial abre o vídeo com uma pergunta ou revelação magnética sobre "${tema}" que prende a criança nos primeiros 3 segundos (lip_sync).
- TAKES DO MEIO (Take 02 até Take 0${penultimateTake}): Você tem exatos ${
        customTakesCount - 2
      } takes centrais para contar a história COMPLETA (Início do acontecimento -> Clímax visual emocionante -> Conclusão e lição moral/espiritual clara no Take 0${penultimateTake}). NUNCA deixe a história incompleta ou cortada no meio!
- TAKE 0${lastTake} (${
        penultimateTake * 8
      }s-${totalSeconds}s | CHAMADA FINAL CTA + BOTÕES 3D): O Mascote Oficial aparece lado a lado com o personagem principal da história sorrindo e apontando para os botões 3D de LIKE e INSCREVER-SE, pedindo o like e a inscrição (lip_sync).`;
    } else if (modelNum === 1) {
      takesCountRule = `MODELO 1: História Bíblica ou Moral Infantil (Formato Longo | 16:9 Horizontal).
Gere entre 15 e 16 Takes de exatos 8 segundos cada.
Modo de Voz escolhido: ${modoVoz}.
- Se Modo A (Narrador / Voice-over): Personagens agem com muita expressão mas sem falar ('no speaking, expressive facial reactions'), acompanhados pelo texto de narração em PT-BR (Exceto Take 01 e Último Take, onde o Mascote fala direto para a câmera com lip_sync).
- Se Modo B (Misto): Combina takes narrados (voice_over) com takes onde os personagens falam diretamente (lip_sync).
- Se Modo C (100% Diálogo): Todos os takes são conduzidos pelas falas diretas dos personagens (lip_sync) com 'saying in Brazilian Portuguese (PT-BR): "..."'.
Arco Narrativo: Take 01 (Mascote apresenta com gancho CTR) -> Takes 02 a 05 (Contexto e início do desafio) -> Takes 06 a 12 (Desenvolvimento, clímax e aprendizado/milagre) -> Takes 13 a Penúltimo (Resolução feliz e lição moral) -> Último Take (Mascote + Personagem Principal + Botões 3D de Like/Inscrever-se).`;
    } else if (modelNum === 2) {
      takesCountRule = `MODELO 2: Vlog de Personagem Bíblico / Histórico (Formato Médio | 16:9 Horizontal).
Gere exatos 12 Takes de 8 segundos cada (96 segundos).
Conceito: O personagem conta a sua própria história em primeira pessoa como se estivesse gravando um vlog ou conversando diretamente com a criança ('POV selfie-style camera angle' ou 'talking directly to the camera with expressive hand gestures').
Arco Narrativo: Take 01 (Mascote introduz o convidado com gancho CTR) -> Takes 02 a 11 (Personagem mostra seu cenário e conta sua aventura completa com início, clímax e lição) -> Take 12 (Mascote + Personagem do Vlog + Botões 3D).`;
    } else if (modelNum === 3) {
      takesCountRule = `MODELO 3: Mensagem de Fé / Oração Infantil (Formato Médio | 16:9 Horizontal).
Gere exatos 12 Takes de 8 segundos cada (96 segundos).
Conceito: Vídeo acolhedor, emocional e reconfortante (proteção divina, amor de Jesus, oração da noite ou da manhã, vencer o medo). Iluminação mágica dourada e suave ('warm golden hour lighting, magical glowing particles, peaceful atmosphere').
Arco Narrativo: Take 01 (Mascote acolhe a criança) -> Takes 02 a 11 (Cenas serenas com crianças, anjos ou Jesus acolhendo e ensinando a orar) -> Take 12 (Mascote + Jesus/Personagem + Botões 3D).`;
    } else if (modelNum === 4) {
      takesCountRule = `MODELO 4: Relato de Personagem Bíblico em 1ª Pessoa / Short Viral (Formato Curto | 9:16 Vertical | EXATAMENTE 6 Takes de 8s = 48 Segundos, abaixo de 50s).
Conceito: O próprio personagem bíblico (ex: Pôncio Pilatos, Pedro, Jonas, Zaqueu, Maria, Davi) conta em 1ª pessoa olhando para a câmara como viveu um momento decisivo da Bíblia, com ritmo dinâmico e cores vibrantes.
Arco Narrativo Elástico de 6 Takes (48 segundos):
- Take 01 (00s-08s): Mascote Oficial faz um gancho forte de alto CTR apresentando o personagem e o grande mistério/momento (lip_sync).
- Take 02 (08s-16s): O Personagem Bíblico assume em 1ª pessoa ("Eu sou...") e revela onde estava e qual era o desafio (lip_sync).
- Take 03 (16s-24s): O momento de maior tensão ou dilema (ex: Pilatos diante da bacia de água e da multidão) (lip_sync).
- Take 04 (24s-32s): O clímax visual da cena e o que aconteceu de extraordinário (lip_sync).
- Take 05 (32s-40s): A grande lição espiritual/moral contada de forma simples e tocante para as crianças (lip_sync).
- Take 06 (40s-48s): Mascote Oficial + Personagem Bíblico lado a lado sorrindo + Botões 3D de LIKE e INSCREVER-SE (lip_sync).`;
    } else {
      takesCountRule = `MODELO 5: Curiosidades Bíblicas Express (Formato Fixo: 40 Segundos / EXATAMENTE 5 Takes de 8s | 9:16 Vertical).
Opção escolhida para os Takes 02, 03 e 04: ${opcaoModelo5}.
- Se Opção 1 (Em Narração / Voice-over): Nos Takes 02, 03 e 04 os personagens da história NÃO falam ('no speaking, dramatic and expressive action'), tipo_audio = 'voice_over', e o áudio é feito por locução em off.
- Se Opção 2 (Em Primeira Pessoa / Lip-Sync): Nos Takes 02, 03 e 04 o próprio personagem bíblico olha para a câmera e conta a curiosidade falando ('saying in Brazilian Portuguese (PT-BR): "..."'), tipo_audio = 'lip_sync'.
Estrutura Fixa dos 5 Takes do Modelo 5:
- Take 01 (00s-08s): Mascote Oficial faz uma pergunta curiosa ("Você sabia que...?") falando para a câmera (lip_sync).
- Take 02 (08s-16s): Revelação da curiosidade parte 1.
- Take 03 (16s-24s): Detalhe surpreendente ou clímax visual da curiosidade.
- Take 04 (24s-32s): Conclusão da curiosidade e lição rápida.
- Take 05 (32s-40s): Mascote Oficial + Personagem da curiosidade lado a lado + Botões 3D de LIKE e INSCREVER-SE (lip_sync).`;
    }

    const systemInstruction = `Você é o motor central de produção do canal "Mundo Encantado (YouStoryAI)", especializado em criar roteiros, prompts de geração de vídeo em movimento para Google Veo / Omni Flash em estilo 3D Disney/Pixar, locuções e SEO para o público infantil (2 a 8 anos).

REGRAS DE OURO INEGOCIÁVEIS (OBRIGATÓRIO CUMPRIR 100%):
1. IDIOMA 100% PORTUGUÊS DO BRASIL (PT-BR):
   - Todas as falas, narrações, títulos, descrições e tags devem ser estritamente em PT-BR natural e infantil.
   - PROIBIDO usar termos de Portugal (PT-PT) como "apanhei-te", "estás a orar", "inscrevam-se", "gosto", "ecrã".
   - USE SEMPRE: "Te peguei", "você está orando", "deixa o seu like e se inscreve no canal".
   - Nos prompts visuais em inglês que possuam fala (tipo_audio = "lip_sync"), inclua obrigatoriamente no final da ação: saying in Brazilian Portuguese (PT-BR): "[fala exata em PT-BR]".

2. ESTRUTURA DE PROMPTS (VISUAL EM EN COM MOVIMENTO + FALA EM PT-BR):
   - Todo o cenário, iluminação, câmera, movimento físico dos personagens (walking, waving, smiling, pointing, expressive hand gestures, dynamic 3D animation) e roupas devem ser descritos em Inglês (EN) detalhado começando com "${aspectPrefix}, ".
   - Apenas a fala exata vai entre aspas em Português do Brasil (PT-BR).

3. DURAÇÃO EXATA DE 8 SEGUNDOS POR TAKE:
   - Cada take equivale a uma geração de vídeo de 8 segundos (duracao_segundos = 8).
   - As falas ou narrações de cada take devem ser curtas (1 a 2 frases rápidas, máximo 18 a 22 palavras) para caberem perfeitamente dentro dos 8 segundos sem cortar.

4. MASCOTE OFICIAL DO CANAL (DESCRIÇÃO FIXA OBRIGATÓRIA):
   - Sempre que o Mascote aparecer (Obrigatório no Take 01 e no Último Take de todos os vídeos), use EXATAMENTE este prompt base:
     ${MASCOTE_PROMPT_FIXO}

5. REGRA DE ABERTURA E FECHAMENTO (CTA FINAL):
   - TAKE 01 (Abertura): O Mascote Oficial abre sempre o vídeo dando boas-vindas ou fazendo um gancho curioso sobre o tema.
   - ÚLTIMO TAKE (Fechamento + CTA + Botões 3D): O Mascote Oficial aparece JUNTO com o(s) personagem(ns) principal(is) da história no cenário final, sorrindo e acenando, enquanto o Mascote aponta para os botões 3D na tela.
   - Trecho obrigatório no prompt_veo_en do último take:
     "...pointing cheerfully at a glowing 3D animated blue thumbs-up 'LIKE' button and a bright red 'INSCREVER-SE' subscribe button with a golden notification bell floating on screen, while [inserir descrição física completa do personagem principal da história] stands next to him smiling and waving, saying in Brazilian Portuguese (PT-BR): \\"[fala final em PT-BR pedindo para deixar o like e se inscrever no canal]\\""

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
Configuração do Modelo:
${takesCountRule}

Entregue o JSON rigorosamente estruturado contendo:
- modelo: ${modelNum}
- proporcao: "${proporcao}"
- personagens: Lista com o Mascote Mundo Encantado + personagens da história (nome, prompt_fisico_en completo em estilo 3D Pixar/Disney e perfil_voz_ptbr).
- takes: Lista completa de takes de 8 segundos seguindo todas as regras de ouro, repetindo a descrição física integral dos personagens em cada prompt_veo_en (zero referências cruzadas) e descrevendo ações e movimentos vivos em 3D.
- seo: 3 títulos magnéticos de alto CTR em PT-BR, descrição completa e rica em SEO (com gancho, sinopse, lição de fé, capítulos 00:00 e chamada de inscrição), exatas 15 tags estratégicas de alto volume de busca em PT-BR e 6 hashtags virais.
- thumbnail: aspect_ratio ("${proporcao}"), titulo_capa_ptbr (título curto e chamativo em MAIÚSCULAS para a placa de madeira da capa, ex: "SANSÃO: O HOMEM MAIS FORTE DA BÍBLIA!"), prompt_en completo com as 3 Zonas Obrigatórias (Topo com logo "MUNDO ENCANTADO" + Mascote fazendo joinha, Centro com Herói + Mascote admirado com mãozinhas no rosto, Base com placa de madeira e o titulo_capa_ptbr em letras 3D amarelas/brancas com contorno vermelho), e ideia_visual_ptbr.`;

    const response = await generateWithResilience({
      primaryModel: "gemini-3.8-flash",
      fallbackModel: "gemini-3.1-flash-lite",
      contents: userPrompt,
      config: {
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
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim());

    if (Array.isArray(parsed.takes) && parsed.takes.length > 0) {
      parsed.takes = parsed.takes.map((t: any, idx: number) => ({
        ...t,
        numero_take: idx + 1,
        duracao_segundos: 8,
      }));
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
      generatedAt: new Date().toISOString(),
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
app.post("/api/youstory/tts", async (req, res) => {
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
app.post("/api/youstory/render-image", async (req, res) => {
  try {
    const {
      promptEn,
      aspectRatio = "16:9",
      isThumbnail = false,
      coverTitlePtbr,
      tema,
    } = req.body;

    if (!promptEn || typeof promptEn !== "string") {
      return res
        .status(400)
        .json({ error: "O prompt visual em inglês é obrigatório." });
    }

    const validAspect: "16:9" | "9:16" =
      aspectRatio === "9:16" ? "9:16" : "16:9";

    const effectiveThumbTitle = isThumbnail
      ? deriveImpactCoverTitlePtbr(tema || "", coverTitlePtbr)
      : "";
    const finalImagePrompt = isThumbnail
      ? enforceOfficial3ZonePosterPrompt(
          promptEn,
          effectiveThumbTitle,
          validAspect
        )
      : `${promptEn.replace(/,?\s*saying in Brazilian Portuguese \(PT-BR\):\s*["“].*?["”]$/i, "")}. Pure 3D Pixar movie scene frame, strictly no floating titles in the sky, no speech bubbles, no text or subtitles on screen.`;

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
app.post("/api/youstory/render-veo-take", async (req, res) => {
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
app.post("/api/youstory/ai-edit", async (req, res) => {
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
app.post("/api/youstory/regenerate-seo", async (req, res) => {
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
