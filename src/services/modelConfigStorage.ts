import { AspectRatioType, ModelNumber } from "../data/initialProjects";

export type ModelSpeechStyle =
  | "narracao_100_pura"
  | "voice_over_narrador"
  | "narracao_oracao_suave"
  | "lip_sync_1a_pessoa"
  | "dialogo_misto"
  | "dialogo_100_personagens";

export const SPEECH_STYLE_OPTIONS: Array<{
  id: ModelSpeechStyle;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: "narracao_100_pura",
    label: "📖 100% Apenas Narração (Contador de Histórias do Início ao Fim)",
    shortLabel: "100% Apenas Narração",
    description:
      "Do Take 01 até ao último take, apenas a voz do Narrador conta a história em off (voice_over). Nenhum personagem abre a boca para falar em cena ('no speaking').",
  },
  {
    id: "voice_over_narrador",
    label: "🎙️ Narração da História em Off + Mascote na Abertura/Final",
    shortLabel: "Narração + Mascote",
    description:
      "O Mascote apresenta no Take 01 e despede no final (lip_sync), e todos os takes da história no meio são apenas narrados em off (voice_over).",
  },
  {
    id: "narracao_oracao_suave",
    label: "🙏 Narração Poética & Oração Guiada (Devocional em Off)",
    shortLabel: "Narração & Oração",
    description:
      "Narração serena, acolhedora e poética em off conduzindo uma história de fé ou oração infantil sobre cenas iluminadas.",
  },
  {
    id: "lip_sync_1a_pessoa",
    label: "🗣️ 1ª Pessoa (Personagem Conta a Própria História / Lip-Sync)",
    shortLabel: "1ª Pessoa (Lip-Sync)",
    description:
      "O próprio personagem bíblico olha nos olhos da câmara ('Eu sou...') e relata a sua aventura em 1ª pessoa.",
  },
  {
    id: "dialogo_misto",
    label: "🎬 Misto Cinematográfico (Narrador em Off + Falas dos Personagens)",
    shortLabel: "Misto (Narrador + Diálogo)",
    description:
      "Alterna takes narrados em off (voice_over) para situar a história com takes onde os personagens falam nos momentos decisivos (lip_sync).",
  },
  {
    id: "dialogo_100_personagens",
    label: "🎭 100% Diálogo Vivo (Personagens Falam em Todos os Takes)",
    shortLabel: "100% Diálogo Vivo",
    description:
      "Todos os takes são conduzidos pelas falas diretas e expressivas dos próprios personagens em cena (lip_sync).",
  },
];

export type AnimationVisualStyle =
  | "disney_pixar_3d"
  | "cocomelon_nursery_3d"
  | "bluey_2d_cartoon"
  | "watercolor_storybook"
  | "claymation_stopmotion"
  | "superbook_anime_2d";

export const VISUAL_STYLE_OPTIONS: Array<{
  id: AnimationVisualStyle;
  label: string;
  shortLabel: string;
  description: string;
  promptEnPrefix: string;
}> = [
  {
    id: "disney_pixar_3d",
    label: "🎬 Disney / Pixar 3D Cinematográfico (Padrão Oficial)",
    shortLabel: "🎬 Disney / Pixar 3D",
    description:
      "Estilo 3D Disney/Pixar cinematográfico com iluminação dourada volumétrica, texturas ricas e expressões emocionantes.",
    promptEnPrefix:
      "3D Pixar/Disney feature animation style, warm volumetric cinematic lighting, rich subsurface scattering skin textures, expressive big eyes",
  },
  {
    id: "cocomelon_nursery_3d",
    label: "🍉 Estilo Cocomelon / Little Baby Bum (3D Infantil Colorido)",
    shortLabel: "🍉 Cocomelon / Nursery 3D",
    description:
      "Personagens 3D fofos de primeira infância com cabeças e olhos grandes e brilhantes, cores primárias super vibrantes e cenários limpos.",
    promptEnPrefix:
      "Cocomelon and Little Baby Bum 3D preschool nursery rhyme animation style, cute chubby toddler proportions, oversized glossy round eyes, ultra-bright saturated primary colors, soft cheerful studio lighting",
  },
  {
    id: "bluey_2d_cartoon",
    label: "🎨 Desenho 2D TV Infantil (Estilo Bluey / Peppa)",
    shortLabel: "🎨 Desenho 2D Infantil",
    description:
      "Animação 2D flat moderna de TV infantil, contornos suaves, formas geométricas amigáveis e paleta acolhedora.",
    promptEnPrefix:
      "Modern charming 2D children's TV cartoon illustration style inspired by Bluey, clean friendly vector shapes, soft pastel and warm vibrant colors, expressive 2D character animation",
  },
  {
    id: "watercolor_storybook",
    label: "📖 Livro de Histórias Aquarela Mágica (Storybook)",
    shortLabel: "📖 Aquarela Storybook",
    description:
      "Ilustração encantada pintada à mão em aquarela e guache com brilhos dourados, estilo livro clássico de contos de fadas.",
    promptEnPrefix:
      "Enchanted children's storybook watercolor and gouache illustration style, hand-painted soft brush textures, warm golden fairy-tale glow, gentle expressive characters",
  },
  {
    id: "claymation_stopmotion",
    label: "🧶 Massinha 3D / Stop-Motion (Estilo Claymation)",
    shortLabel: "🧶 Massinha Stop-Motion",
    description:
      "Visual artesanal tátil de bonecos modelados em massinha/plasticina e feltro em cenários em miniatura.",
    promptEnPrefix:
      "Charming Aardman-inspired 3D claymation stop-motion animation style, handcrafted soft plasticine clay and felt textures, miniature diorama set lighting, adorable tactile characters",
  },
  {
    id: "superbook_anime_2d",
    label: "✨ Anime Bíblico Infantil (Estilo Superbook 2D)",
    shortLabel: "✨ Superbook / Anime 2D",
    description:
      "Animação 2D dinâmica e brilhante de aventura bíblica com luzes celestiais épicas e expressões vibrantes.",
    promptEnPrefix:
      "Superbook-inspired vibrant 2D Christian adventure animation style, crisp cel-shaded linework, glowing celestial light effects, expressive heroic children's anime aesthetics",
  },
];

export interface CustomModelConfig {
  id: ModelNumber;
  nome: string;
  takesCount: number; // Each take is 8 seconds (e.g., 5 takes = 40s, 6 takes = 48s)
  proporcao: AspectRatioType;
  estiloFala: ModelSpeechStyle;
  estiloVisual?: AnimationVisualStyle;
  conceitoInstrucao: string;
  gemCompetencia: string;
  isCustomized?: boolean;
  isCustomCreated?: boolean;
}

const STORAGE_KEY = "youstory_custom_models_config_v1";

export function describeSpeechStyleInstruction(
  estiloFala: ModelSpeechStyle
): string {
  switch (estiloFala) {
    case "narracao_100_pura":
      return "100% APENAS NARRAÇÃO DO INÍCIO AO FIM (voice_over puro em TODOS os takes, do Take 01 ao Último Take): A história inteira é contada exclusivamente pela voz de um Narrador Contador de Histórias ('personagem_voz': 'Narrador Contador de Histórias', 'tipo_audio': 'voice_over'). Em NENHUM take os personagens abrem a boca para falar ('no speaking, expressive facial reactions and cinematic 3D action'). Mesmo no Take 01 e no Último Take, o Mascote e os personagens apenas sorriem, acenam ou apontam para os botões 3D enquanto o Narrador faz toda a locução em off.";
    case "voice_over_narrador":
      return "Narração em Off nos Takes Centrais (voice_over): Nos takes do meio (Take 02 até o Penúltimo Take), os personagens NÃO falam ('no speaking, expressive facial reactions'), 'tipo_audio' = 'voice_over', e a história é contada por um Narrador em off. No Take 01 e no Último Take, o Mascote Oficial fala diretamente para a câmara ('lip_sync').";
    case "narracao_oracao_suave":
      return "Narração Devocional & Oração Guiada em Off (voice_over): Narração serena, doce e acolhedora em off conduzindo a criança pela história e por uma oração especial ao Papai do Céu, com os personagens em expressões serenas sem falar ('no speaking, peaceful and emotional expressions').";
    case "lip_sync_1a_pessoa":
      return "Fala em 1ª Pessoa (lip_sync): O próprio personagem bíblico olha diretamente para a câmara ('Eu sou...') e relata em 1ª pessoa o que viveu ('saying in Brazilian Portuguese (PT-BR): \"...\"', 'tipo_audio': 'lip_sync').";
    case "dialogo_100_personagens":
      return "100% Diálogo Vivo dos Personagens (lip_sync): Todos os takes são conduzidos pelas falas diretas dos personagens em cena ('saying in Brazilian Portuguese (PT-BR): \"...\"', 'tipo_audio': 'lip_sync').";
    case "dialogo_misto":
    default:
      return "Diálogo Misto Cinematográfico: Combina narração em off situando a cena ('voice_over') com falas diretas emocionantes dos personagens nos momentos principais ('lip_sync').";
  }
}

export function buildDefaultGemCompetencia(
  id: number,
  nome: string,
  takesCount: number,
  proporcao: AspectRatioType,
  estiloFala: ModelSpeechStyle,
  conceitoInstrucao: string
): string {
  const totalSec = takesCount * 8;
  const penultimateTake = Math.max(2, takesCount - 1);
  const falaDesc = describeSpeechStyleInstruction(estiloFala);
  const isPureNarration = estiloFala === "narracao_100_pura";

  return `[COMPETÊNCIA GEM · ${nome.toUpperCase()}]
1. IDENTIDADE E OBJETIVO DO MODELO:
- ${conceitoInstrucao}
- Formato: Proporção ${proporcao} | Exatamente ${takesCount} Takes de 8 segundos cada (${totalSec} segundos totais).
- Direção de Voz: ${falaDesc}

2. ESTRUTURA NARRATIVA OBRIGATÓRIA DOS TAKES:
- TAKE 01 (00s-08s · Gancho de Alto CTR): ${
    isPureNarration
      ? "O Narrador Contador de Histórias abre em off (voice_over) com um gancho fascinante enquanto o Mascote Oficial e o cenário principal surgem em ação 3D sem falar ('no speaking')."
      : "O Mascote Oficial 'Mundo Encantado' abre o vídeo falando diretamente para a câmara (lip_sync) com uma pergunta magnética ou revelação surpreendente que prende a criança nos primeiros 3 segundos."
  }
- TAKES CENTRAIS (Take 02 até Take 0${penultimateTake}): Desenvolva a história COMPLETA com início, clímax visual emocionante e lição moral/espiritual clara no Take 0${penultimateTake}. Nunca corte a história a meio.
- TAKE 0${takesCount} (${penultimateTake * 8}s-${totalSec}s · Chamada Final + Botões 3D): O Mascote Oficial aparece ao lado do personagem principal da história sorrindo e apontando para os botões 3D flutuantes de LIKE (azul) e INSCREVER-SE (vermelho com sininho dourado), ${
    isPureNarration
      ? "enquanto o Narrador em off (voice_over, 'no speaking') convida carinhosamente a criança a deixar o like e inscrever-se."
      : "convidando a criança a deixar o like e inscrever-se (lip_sync)."
  }

3. REGRAS VISUAIS 3D PIXAR & CONSISTÊNCIA:
- Estilo 3D Disney/Pixar cinematográfico, cores vibrantes, iluminação acolhedora e expressões faciais ricas.
- Repita sempre a descrição física completa em Inglês de cada personagem em todos os takes (zero referências como "the same boy").
- Capa (Thumbnail) em Póster 3D de 3 Zonas: Topo com logo "MUNDO ENCANTADO" + Mascote fazendo joinha; Centro com Personagem Principal em destaque + Mascote admirado; Base com placa de madeira rústica e título curto em letras 3D.`;
}

export const DEFAULT_MODELS_CONFIG: Record<number, CustomModelConfig> = {
  1: {
    id: 1,
    nome: "Modelo 1 · História Bíblica ou Moral",
    takesCount: 15,
    proporcao: "16:9",
    estiloFala: "dialogo_misto",
    conceitoInstrucao:
      "Narrativa bíblica ou moral completa com início, desafio, grande milagre/aprendizado e lição final emocionante para crianças de 2 a 8 anos.",
    gemCompetencia: `[COMPETÊNCIA GEM · MODELO 1: HISTÓRIA BÍBLICA OU MORAL COMPLETA (16:9)]
1. MISSÃO DO AGENTE 1 E ROTEIRISTA:
- Criar uma história bíblica ou parábola infantil completa, emocionante e educativa para crianças de 2 a 8 anos em 15 Takes de 8s (120s).
- Sugerir temas com forte arco de superação, coragem, fé e milagre visual grandioso em 3D Pixar.

2. ARCO NARRATIVO DOS 15 TAKES:
- Take 01 (00s-08s): Mascote Oficial apresenta a história com gancho de altíssimo CTR (lip_sync).
- Takes 02 a 05: Apresentação do personagem principal, cenário bíblico detalhado e início do grande desafio.
- Takes 06 a 12: Desenvolvimento da jornada, momento de oração/fé e o grande clímax ou milagre de Deus em 3D.
- Takes 13 a 14: Resolução feliz e lição moral clara aplicada ao dia a dia da criança.
- Take 15 (Fechamento CTA): Mascote Oficial + Personagem Principal lado a lado apontando para os Botões 3D de LIKE e INSCREVER-SE.

3. DIREÇÃO VISUAL & ÁUDIO:
- Visual 16:9 Widescreen estilo filme 3D Disney/Pixar, repetindo a ficha física completa dos personagens em cada take.
- Falas 100% em Português do Brasil (PT-BR) natural, carinhoso e infantil (18 a 22 palavras por take).`,
  },
  2: {
    id: 2,
    nome: "Modelo 2 · Vlog de Personagem Bíblico",
    takesCount: 12,
    proporcao: "16:9",
    estiloFala: "lip_sync_1a_pessoa",
    conceitoInstrucao:
      "O personagem bíblico conta a sua própria aventura em 1ª pessoa olhando para a câmara estilo vlog selfie, com humor, expressão e emoção infantil.",
    gemCompetencia: `[COMPETÊNCIA GEM · MODELO 2: VLOG DE PERSONAGEM BÍBLICO EM 1ª PESSOA (16:9)]
1. MISSÃO DO AGENTE 1 E ROTEIRISTA:
- O próprio personagem bíblico conta a sua história em 1ª pessoa como se estivesse gravando um Vlog ou conversando diretamente com a criança ('POV selfie-style camera angle' ou 'talking directly to the camera with expressive hand gestures').

2. ARCO NARRATIVO DOS 12 TAKES (96s):
- Take 01 (00s-08s): Mascote Oficial introduz o convidado bíblico do dia com gancho curioso de alto CTR (lip_sync).
- Takes 02 a 11: O Personagem Bíblico assume a câmara em 1ª pessoa ("Oi amiguinhos! Eu sou..."), mostra o cenário ao fundo, conta o desafio que viveu, o grande milagre e o que aprendeu com Deus (todos com lip_sync).
- Take 12 (Fechamento CTA): Mascote Oficial + Personagem do Vlog juntos sorrindo e apontando para os Botões 3D de LIKE e INSCREVER-SE.

3. DIREÇÃO VISUAL & ÁUDIO:
- Ângulos dinâmicos e próximos do rosto expressivo do personagem em 3D Pixar, com ação viva ao fundo e fala 100% PT-BR.`,
  },
  3: {
    id: 3,
    nome: "Modelo 3 · Mensagem de Fé / Oração Infantil",
    takesCount: 12,
    proporcao: "16:9",
    estiloFala: "voice_over_narrador",
    conceitoInstrucao:
      "Vídeo acolhedor, sereno e reconfortante de oração (manhã ou noite), proteção dos anjos e amor de Jesus, com iluminação dourada mágica.",
    gemCompetencia: `[COMPETÊNCIA GEM · MODELO 3: MENSAGEM DE FÉ & ORAÇÃO INFANTIL (16:9)]
1. MISSÃO DO AGENTE 1 E ROTEIRISTA:
- Criar vídeos acolhedores, emocionais e reconfortantes de oração infantil (oração da noite, oração da manhã, proteção dos anjos da guarda, vencer o medo, gratidão pela família e amor de Jesus).

2. ARCO NARRATIVO DOS 12 TAKES (96s):
- Take 01 (00s-08s): Mascote Oficial acolhe a criança com voz doce e convida para um momento especial com Papai do Céu (lip_sync).
- Takes 02 a 11: Cenas serenas em 3D Pixar ('warm golden hour lighting, magical glowing particles, peaceful atmosphere') com crianças, anjos ou Jesus acolhendo e abençoando, conduzidas por narração suave em off (voice_over, 'no speaking, peaceful facial expressions').
- Take 12 (Fechamento CTA): Mascote Oficial + Jesus/Anjo lado a lado sorrindo com os Botões 3D de LIKE e INSCREVER-SE (lip_sync).`,
  },
  4: {
    id: 4,
    nome: "Modelo 4 · Relato Bíblico em 1ª Pessoa / Short Viral",
    takesCount: 6, // 6 takes x 8s = 48 segundos (< 50s ideal para Shorts)
    proporcao: "9:16",
    estiloFala: "lip_sync_1a_pessoa",
    conceitoInstrucao:
      "Relato impactante em 1ª pessoa onde um personagem bíblico conta diretamente para a câmara um momento decisivo da Bíblia (ex: Pôncio Pilatos falando como foi lavar as mãos, Pedro falando sobre a negação e o perdão, Jonas dentro do peixe), com gancho forte de alto CTR no início e lição clara antes da chamada final.",
    gemCompetencia: `[COMPETÊNCIA GEM · MODELO 4: RELATO BÍBLICO EM 1ª PESSOA / SHORT VIRAL (9:16 · 48s)]
1. MISSÃO DO AGENTE 1 E ROTEIRISTA:
- Formato Vertical 9:16 de altíssima retenção (< 50 segundos = 6 Takes de 8s).
- Um personagem marcante da Bíblia fala diretamente em 1ª pessoa para a câmara ("Eu sou [Nome]...") revelando como viveu um momento decisivo ou milagre extraordinário.

2. ARCO NARRATIVO ELÁSTICO DE 6 TAKES (48s):
- Take 01 (00s-08s · Gancho CTR): Mascote Oficial abre com uma pergunta ou mistério irresistível apresentando o personagem (lip_sync).
- Take 02 (08s-16s): O Personagem Bíblico assume em 1ª pessoa olhando nos olhos da câmara e revela onde estava e qual era o desafio (lip_sync).
- Take 03 (16s-24s): O momento de maior tensão, escolha ou dilema da cena bíblica (lip_sync).
- Take 04 (24s-32s): O clímax visual extraordinário ou milagre acontecendo ao vivo em 3D Pixar (lip_sync).
- Take 05 (32s-40s): A grande lição espiritual e moral contada de forma simples e emocionante para as crianças (lip_sync).
- Take 06 (40s-48s · CTA Final): Mascote Oficial + Personagem Bíblico lado a lado sorrindo e apontando para os Botões 3D de LIKE e INSCREVER-SE (lip_sync).`,
  },
  5: {
    id: 5,
    nome: "Modelo 5 · Curiosidades Bíblicas Express",
    takesCount: 5, // 5 takes x 8s = 40 segundos
    proporcao: "9:16",
    estiloFala: "lip_sync_1a_pessoa",
    conceitoInstrucao:
      "Estrutura rápida de 5 takes (40s) começando com pergunta curiosa ('Você sabia que...?'), revelação visual surpreendente nos takes centrais e fechamento com o Mascote e botões 3D.",
    gemCompetencia: `[COMPETÊNCIA GEM · MODELO 5: CURIOSIDADES BÍBLICAS EXPRESS (9:16 · 40s)]
1. MISSÃO DO AGENTE 1 E ROTEIRISTA:
- Short vertical ultra-rápido de 5 Takes (40 segundos) focado em curiosidades bíblicas surpreendentes de altíssimo CTR ("Você sabia que...?", "Por que...?", "O segredo de...").

2. ESTRUTURA FIXA DOS 5 TAKES (40s):
- Take 01 (00s-08s · Pergunta Curiosa): Mascote Oficial faz uma pergunta curiosa ("Você sabia que...?") falando direto para a câmara (lip_sync).
- Take 02 (08s-16s · Revelação Parte 1): O personagem da curiosidade (ou narrador) revela o início do segredo bíblico num cenário 3D vibrante.
- Take 03 (16s-24s · Detalhe Surpreendente): O clímax visual mais curioso e impressionante da história em 3D Pixar.
- Take 04 (24s-32s · Lição Rápida): Conclusão da curiosidade com um ensinamento rápido e memorável para a criança.
- Take 05 (32s-40s · CTA Final): Mascote Oficial + Personagem da curiosidade lado a lado sorrindo + Botões 3D de LIKE e INSCREVER-SE (lip_sync).`,
  },
};

export function loadCustomModelsConfig(): Record<
  ModelNumber,
  CustomModelConfig
> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MODELS_CONFIG };
    const parsed = JSON.parse(raw);
    const merged: Record<ModelNumber, CustomModelConfig> = {
      ...DEFAULT_MODELS_CONFIG,
    };
    if (parsed && typeof parsed === "object") {
      Object.keys(parsed).forEach((key) => {
        const id = Number(key);
        if (!Number.isFinite(id) || id < 1) return;
        const item = parsed[key];
        if (!item || typeof item !== "object") return;

        const base = DEFAULT_MODELS_CONFIG[id];
        const safeTakes = Math.max(
          3,
          Math.min(18, Number(item.takesCount) || base?.takesCount || 6)
        );
        const safeProporcao: AspectRatioType =
          item.proporcao === "16:9" || item.proporcao === "9:16"
            ? item.proporcao
            : base?.proporcao || "9:16";
        const validStyles = SPEECH_STYLE_OPTIONS.map((s) => s.id);
        const safeEstilo: ModelSpeechStyle = validStyles.includes(
          item.estiloFala
        )
          ? item.estiloFala
          : base?.estiloFala || "lip_sync_1a_pessoa";
        const validVisualStyles = VISUAL_STYLE_OPTIONS.map((v) => v.id);
        const safeEstiloVisual: AnimationVisualStyle =
          validVisualStyles.includes(item.estiloVisual)
            ? item.estiloVisual
            : base?.estiloVisual || "disney_pixar_3d";
        const safeNome =
          String(item.nome || "").trim() ||
          base?.nome ||
          `Modelo ${id} · Gem Personalizado`;
        const safeConceito =
          String(item.conceitoInstrucao || "").trim() ||
          base?.conceitoInstrucao ||
          "História bíblica em 3D Pixar com gancho forte, desenvolvimento emocionante e chamada final com o Mascote.";
        const safeGem =
          String(item.gemCompetencia || "").trim() ||
          base?.gemCompetencia ||
          buildDefaultGemCompetencia(
            id,
            safeNome,
            safeTakes,
            safeProporcao,
            safeEstilo,
            safeConceito
          );

        merged[id] = {
          ...(base || {}),
          ...item,
          id,
          nome: safeNome,
          takesCount: safeTakes,
          proporcao: safeProporcao,
          estiloFala: safeEstilo,
          estiloVisual: safeEstiloVisual,
          conceitoInstrucao: safeConceito,
          gemCompetencia: safeGem,
          isCustomCreated: id > 5 ? true : Boolean(item.isCustomCreated),
        };
      });
    }
    return merged;
  } catch {
    return { ...DEFAULT_MODELS_CONFIG };
  }
}

export function saveCustomModelsConfig(
  configs: Record<ModelNumber, CustomModelConfig>
): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(configs));
  } catch {}
}

export function buildElasticArcSummary(takesCount: number): string {
  const totalSec = takesCount * 8;
  const middleEnd = takesCount - 1;
  if (takesCount <= 3) {
    return `Take 01 (0-8s): Gancho CTR · Take 02 (8-16s): História + Clímax · Take 03 (16-24s): CTA Final (${totalSec}s)`;
  }
  return `Take 01 (00s-08s): Gancho de Alto CTR · Takes 02 a 0${middleEnd} (08s-${
    middleEnd * 8
  }s): Desenvolvimento Completo + Clímax + Lição · Take 0${takesCount} (${
    middleEnd * 8
  }s-${totalSec}s): Chamada Final + Botões 3D (${totalSec}s total)`;
}
