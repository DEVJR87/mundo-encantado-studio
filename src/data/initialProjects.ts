export type ModelNumber = number;
export type AspectRatioType = "16:9" | "9:16";
export type ReviewStatus =
  | "Aguardando Revisão"
  | "Vídeo Editado · Pronto p/ Postar"
  | "Publicado no YouTube";

export type ParticleStyleType =
  | "auto_context"
  | "gold_stars"
  | "celestial_glow"
  | "joyful_confetti"
  | "divine_dust"
  | "glowing_hearts"
  | "ocean_bubbles"
  | "musical_notes"
  | "blessing_rain"
  | "off";

export type TransitionStyleType =
  | "magic_flash"
  | "circle_iris"
  | "smooth_fade"
  | "starlight_curtain"
  | "zoom_punch"
  | "celestial_glow_fade";

export type SubtitleStyleType =
  | "none"
  | "retention_pop"
  | "big_kids"
  | "neon_sky_badge"
  | "emerald_kids_badge"
  | "parchment_gold"
  | "shorts_impact_3d"
  | "karaoke_gold"
  | "cinema_clean";

export type MusicMoodType =
  | "auto_smart"
  | "gentle_lullaby"
  | "joyful_adventure"
  | "miracle_strings"
  | "celestial_harp"
  | "heroic_victory"
  | "shepherd_flute"
  | "water_wonder"
  | "jericho_trumpets"
  | "eden_garden"
  | "ancient_desert"
  | "jesus_piano"
  | "kids_celebration"
  | "bethlehem_stars"
  | "little_hero"
  | "none";

export interface PostProductionConfig {
  subtitleStyle: SubtitleStyleType;
  magicParticles: boolean;
  particleStyle?: ParticleStyleType;
  transitionStyle?: TransitionStyleType;
  colorGrading: "pixar_warm" | "vibrant_pop" | "soft_dream";
  bgMusicMood: MusicMoodType;
  cameraMotion: "dynamic_3d" | "gentle_float";
  variationSeed?: number;
}

export interface CharacterSheet {
  nome: string;
  prompt_fisico_en: string;
  perfil_voz_ptbr: string;
}

export interface FlowTake {
  numero_take: number;
  duracao_segundos: number;
  tipo_audio: "lip_sync" | "voice_over";
  personagem_voz: string;
  prompt_veo_en: string;
  fala_ptbr: string;
  audioUrl?: string;
  sceneImageUrl?: string;
  veoVideoUrl?: string;
}

export interface YouStoryProduction {
  id: string;
  tema: string;
  titulo_interno: string;
  modelo: ModelNumber;
  proporcao: AspectRatioType;
  modo_voz_escolhido: string;
  createdAt: string;
  status_revisao: ReviewStatus;
  youtubeUrl?: string;
  compiledVideoUrl?: string;
  postProduction?: PostProductionConfig;
  thumbnailUrl: string;
  personagens: CharacterSheet[];
  takes: FlowTake[];
  seo: {
    titulos: string[];
    descricao: string;
    tags: string[];
    hashtags: string[];
  };
  thumbnail: {
    aspect_ratio: AspectRatioType;
    titulo_capa_ptbr?: string;
    prompt_en: string;
    ideia_visual_ptbr: string;
  };
}

export const DEFAULT_POST_PRODUCTION: PostProductionConfig = {
  subtitleStyle: "none",
  magicParticles: true,
  particleStyle: "auto_context",
  transitionStyle: "magic_flash",
  colorGrading: "pixar_warm",
  bgMusicMood: "auto_smart",
  cameraMotion: "dynamic_3d",
  variationSeed: 1,
};

export const MASCOTE_OFICIAL_PROMPT =
  '3D Pixar/Disney animation style, cute 6-year-old boy with voluminous messy dark brown curly hair, big expressive brown eyes, rosy cheeks, wide joyful smile, wearing a bright yellow t-shirt with an orange collar and the colorful 3D text logo "Mundo Encantado" printed on the chest, warm cinematic lighting, vibrant colors, 8k';

export const PIXAR_THUMBNAILS = {
  jesusAguas: "/src/assets/images/thumb_jesus_aguas_pixar_1793893383244.jpg",
  daviGolias: "/src/assets/images/thumb_davi_golias_pixar_1793893384165.jpg",
};

export const PRODUCTION_MODELS_INFO = [
  {
    id: 1 as ModelNumber,
    nome: "Modelo 1 · História Bíblica ou Moral",
    formato: "Longo (2 a 3 min) · 15 a 18 Takes de 8s",
    proporcao: "16:9" as AspectRatioType,
    resumo:
      "Narrativa completa com arco de aprendizado/milagre. Suporta Modo A (Narrador), Modo B (Misto) ou Modo C (100% Diálogo).",
  },
  {
    id: 2 as ModelNumber,
    nome: "Modelo 2 · Vlog de Personagem Bíblico",
    formato: "Médio (1.5 a 2 min) · 12 a 15 Takes de 8s",
    proporcao: "16:9" as AspectRatioType,
    resumo:
      "Personagem conta sua aventura em 1ª pessoa olhando para a câmera estilo vlog selfie com humor e emoção infantil.",
  },
  {
    id: 3 as ModelNumber,
    nome: "Modelo 3 · Mensagem de Fé / Oração Infantil",
    formato: "Médio (1.5 a 2 min) · 12 a 15 Takes de 8s",
    proporcao: "16:9" as AspectRatioType,
    resumo:
      "Acolhedor e reconfortante (oração da noite/manhã, proteção divina) com iluminação dourada suave e partículas mágicas.",
  },
  {
    id: 4 as ModelNumber,
    nome: "Modelo 4 · Relato Bíblico em 1ª Pessoa / Short",
    formato: "Curto (48 Segundos) · 6 Takes de 8s",
    proporcao: "9:16" as AspectRatioType,
    resumo:
      "Personagem bíblico conta em 1ª pessoa um momento marcante (ex: Pilatos lavando as mãos, Jonas no peixe) com gancho forte e ≤ 50s.",
  },
  {
    id: 5 as ModelNumber,
    nome: "Modelo 5 · Curiosidades Bíblicas Express",
    formato: "Fixo 40 Segundos · Exatos 5 Takes de 8s",
    proporcao: "9:16" as AspectRatioType,
    resumo:
      "Estrutura rígida de 5 takes (40s). Permite escolher entre Opção 1 (Narração em Off) ou Opção 2 (1ª Pessoa Lip-Sync).",
  },
];

export const INITIAL_YOUSTORY_PROJECTS: YouStoryProduction[] = [
  {
    id: "youstory-jesus-aguas",
    tema: "Jesus Andou Sobre as Águas e Salvou Pedro",
    titulo_interno: "Jesus Andou nas Águas (Milagre no Mar da Galileia)",
    modelo: 5,
    proporcao: "16:9",
    modo_voz_escolhido: "Modo C (100% Diálogo Lip-Sync)",
    createdAt: "Pronto p/ Revisão",
    status_revisao: "Aguardando Revisão",
    postProduction: DEFAULT_POST_PRODUCTION,
    thumbnailUrl: PIXAR_THUMBNAILS.jesusAguas,
    personagens: [
      {
        nome: "Mascote Mundo Encantado",
        prompt_fisico_en: MASCOTE_OFICIAL_PROMPT,
        perfil_voz_ptbr:
          "Voz infantil masculina, 6 anos, alegre, entusiasmada, sotaque PT-BR natural",
      },
      {
        nome: "Jesus",
        prompt_fisico_en:
          "3D Pixar/Disney animation style, gentle and loving Jesus with shoulder-length warm wavy brown hair, kind brown eyes, trimmed beard, serene and welcoming smile, wearing a clean flowing ivory-white robe with a soft sky-blue shoulder sash and leather sandals, surrounded by a subtle warm golden halo glow, 8k",
        perfil_voz_ptbr:
          "Voz masculina serena, acolhedora, doce e cheia de paz, sotaque PT-BR",
      },
      {
        nome: "Pedro",
        prompt_fisico_en:
          "3D Pixar/Disney animation style, expressive friendly fisherman Peter with curly dark brown hair, thick eyebrows, round brown eyes, wearing a rustic beige linen tunic with a brown rope belt and rolled-up sleeves, warm cinematic lighting, 8k",
        perfil_voz_ptbr:
          "Voz masculina animada, expressiva e espontânea, sotaque PT-BR",
      },
    ],
    takes: [
      {
        numero_take: 1,
        duracao_segundos: 8,
        tipo_audio: "lip_sync",
        personagem_voz: "Mascote Mundo Encantado",
        prompt_veo_en:
          '16:9 widescreen aspect ratio, 3D Pixar/Disney animation style, cute 6-year-old boy with voluminous messy dark brown curly hair, big expressive brown eyes, rosy cheeks, wide joyful smile, wearing a bright yellow t-shirt with an orange collar and the colorful 3D text logo "Mundo Encantado" printed on the chest, standing on a sunlit wooden boat deck by a sparkling turquoise sea, waving excitedly at the camera, warm cinematic lighting, vibrant colors, 8k, saying in Brazilian Portuguese (PT-BR): "Oi amiguinhos! Vocês sabiam que Jesus já caminhou em cima das águas do mar como se fosse chão firme?"',
        fala_ptbr:
          "Oi amiguinhos! Vocês sabiam que Jesus já caminhou em cima das águas do mar como se fosse chão firme?",
      },
      {
        numero_take: 2,
        duracao_segundos: 8,
        tipo_audio: "lip_sync",
        personagem_voz: "Pedro",
        prompt_veo_en:
          '16:9 widescreen aspect ratio, 3D Pixar/Disney animation style, expressive friendly fisherman Peter with curly dark brown hair, thick eyebrows, round brown eyes, wearing a rustic beige linen tunic with a brown rope belt, standing inside a wooden fishing boat rocking gently on shimmering blue waves at night under a starry sky, looking amazed with wide eyes, warm cinematic lighting, 8k, saying in Brazilian Portuguese (PT-BR): "O vento estava soprando muito forte no mar, mas de repente vimos uma luz linda brilhando sobre as ondas!"',
        fala_ptbr:
          "O vento estava soprando muito forte no mar, mas de repente vimos uma luz linda brilhando sobre as ondas!",
      },
      {
        numero_take: 3,
        duracao_segundos: 8,
        tipo_audio: "lip_sync",
        personagem_voz: "Jesus",
        prompt_veo_en:
          '16:9 widescreen aspect ratio, 3D Pixar/Disney animation style, gentle and loving Jesus with shoulder-length warm wavy brown hair, kind brown eyes, trimmed beard, serene smile, wearing a clean flowing ivory-white robe with a soft sky-blue shoulder sash and leather sandals, walking peacefully barefoot on top of sparkling turquoise sea water toward a wooden fishing boat, glowing golden water ripples under his feet, 8k, saying in Brazilian Portuguese (PT-BR): "Coragem, meus amigos! Sou eu, Jesus! Não tenham medo, venham caminhar comigo com fé no coração!"',
        fala_ptbr:
          "Coragem, meus amigos! Sou eu, Jesus! Não tenham medo, venham caminhar comigo com fé no coração!",
      },
      {
        numero_take: 4,
        duracao_segundos: 8,
        tipo_audio: "lip_sync",
        personagem_voz: "Pedro",
        prompt_veo_en:
          '16:9 widescreen aspect ratio, 3D Pixar/Disney animation style, gentle and loving Jesus with shoulder-length warm wavy brown hair, kind brown eyes, trimmed beard, wearing a clean flowing ivory-white robe with a soft sky-blue shoulder sash standing on sparkling sea water, holding the hand of expressive fisherman Peter with curly dark brown hair wearing a rustic beige linen tunic, both smiling warmly on the calm glowing sea at sunrise, 8k, saying in Brazilian Portuguese (PT-BR): "Quando olhei para o vento quase afundei, mas Jesus segurou a minha mão na hora e me salvou!"',
        fala_ptbr:
          "Quando olhei para o vento quase afundei, mas Jesus segurou a minha mão na hora e me salvou!",
      },
      {
        numero_take: 5,
        duracao_segundos: 8,
        tipo_audio: "lip_sync",
        personagem_voz: "Mascote Mundo Encantado",
        prompt_veo_en:
          '16:9 widescreen aspect ratio, 3D Pixar/Disney animation style, cute 6-year-old boy with voluminous messy dark brown curly hair, big expressive brown eyes, rosy cheeks, wide joyful smile, wearing a bright yellow t-shirt with an orange collar and the colorful 3D text logo "Mundo Encantado" printed on the chest, pointing cheerfully at a glowing 3D animated blue thumbs-up \'LIKE\' button and a bright red \'INSCREVER-SE\' subscribe button with a golden notification bell floating on screen, while gentle Jesus with wavy brown hair in an ivory-white robe with a sky-blue sash and fisherman Peter in a beige linen tunic stand next to him on the sunlit beach smiling and waving, warm cinematic lighting, vibrant colors, 8k, saying in Brazilian Portuguese (PT-BR): "Jesus sempre segura a nossa mão! Deixa o seu like e se inscreve no canal para mais histórias!"',
        fala_ptbr:
          "Jesus sempre segura a nossa mão! Deixa o seu like e se inscreve no canal para mais histórias!",
      },
    ],
    seo: {
      titulos: [
        "Jesus Andou Sobre as Águas! 🌟 História Bíblica Infantil em 3D | Mundo Encantado",
        "O Milagre no Mar! Quando Pedro Caminhou nas Águas com Jesus 🌊 Desenho Bíblico Infantil",
        "Não Tenha Medo! A Linda História de Jesus Andando nas Águas para Crianças 🙏✨",
      ],
      descricao:
        "🌟 Oi amiguinhos do Mundo Encantado! Hoje vamos viver uma aventura emocionante no mar com Jesus e seu amigo Pedro! 🌊⛵\n\nQuando as ondas estavam altas, Jesus apareceu caminhando por cima da água brilhante e ensinou que, quando confiamos Nele de todo o coração, nunca precisamos ter medo!\n\n💛 Gostou da historinha? Então deixa o seu LIKE e SE INSCREVE no canal Mundo Encantado para não perder nenhum vídeo novo!\n\n#MundoEncantado #HistoriasBiblicas #JesusParaCriancas #DesenhoBiblico #BibliaInfantil",
      tags: [
        "jesus andou nas aguas infantil",
        "historia biblica para criancas",
        "mundo encantado",
        "desenho biblico 3d",
        "pedro e jesus no mar",
        "milagres de jesus infantil",
        "historinhas da biblia",
        "desenho cristao infantil",
        "animacao 3d pixar biblia",
        "jesus acalma a tempestade",
        "videos infantis educativos",
        "fe para criancas",
        "evangelho infantil",
        "historias de jesus em portugues",
        "canal infantil cristao",
      ],
      hashtags: [
        "#MundoEncantado",
        "#HistoriasBiblicas",
        "#JesusParaCriancas",
        "#DesenhoBiblico",
        "#BibliaInfantil",
      ],
    },
    thumbnail: {
      aspect_ratio: "16:9",
      titulo_capa_ptbr: "JESUS: O MILAGRE SOBRE AS ÁGUAS!",
      prompt_en:
        '16:9 widescreen aspect ratio, 3D Pixar/Disney movie poster style, vibrant high-CTR composition divided into 3 zones: TOP ZONE features fluffy white clouds and glowing 3D golden stars with the giant colorful 3D logo "MUNDO ENCANTADO" (yellow "MUNDO" above, rainbow multicolor "ENCANTADO" below) and a cute 6-year-old boy with curly dark brown hair in a yellow t-shirt peeking from the top-left cloud giving a joyful thumbs-up; CENTER ZONE features gentle and loving Jesus in a glowing ivory-white robe with a sky-blue sash walking barefoot on sparkling turquoise sea waves at sunrise holding fisherman Peter\'s hand, while the cute curly-haired mascot boy in a yellow t-shirt in the lower-right foreground looks up in wide-eyed amazement with both hands on his cheeks; BOTTOM ZONE features a rustic wooden plank sign board at the bottom with the giant 3D title "JESUS: O MILAGRE SOBRE AS ÁGUAS!" in glossy golden-yellow and white 3D letters with a thick vibrant red 3D outline, ultra vibrant colors, 8k',
      ideia_visual_ptbr:
        'Póster 3D Pixar em 3 zonas: No topo, a logo 3D colorida MUNDO ENCANTADO nas nuvens com estrelas douradas e o mascote fazendo joinha; no centro, Jesus andando sobre as águas segurando a mão de Pedro com o mascote admirado (mãozinhas no rosto); e na base uma placa rústica de madeira com o título gigante em amarelo, branco e contorno vermelho: "JESUS: O MILAGRE SOBRE AS ÁGUAS!".',
    },
  },
  {
    id: "youstory-davi-golias-m5",
    tema: "Como o Pequeno Davi Venceu o Gigante Golias com Uma Pedrinha",
    titulo_interno: "Davi e Golias (Modelo 5 · Curiosidades Express 9:16)",
    modelo: 5,
    proporcao: "9:16",
    modo_voz_escolhido: "Opção 2 (Em Primeira Pessoa / Lip-Sync)",
    createdAt: "Pronto p/ Revisão",
    status_revisao: "Aguardando Revisão",
    postProduction: DEFAULT_POST_PRODUCTION,
    thumbnailUrl: PIXAR_THUMBNAILS.daviGolias,
    personagens: [
      {
        nome: "Mascote Mundo Encantado",
        prompt_fisico_en: MASCOTE_OFICIAL_PROMPT,
        perfil_voz_ptbr:
          "Voz infantil masculina, 6 anos, alegre, entusiasmada, sotaque PT-BR",
      },
      {
        nome: "Pastorzinho Davi",
        prompt_fisico_en:
          "3D Pixar/Disney animation style, brave 10-year-old shepherd boy David with curly auburn hair, bright green eyes, freckled cheeks, cheerful confident smile, wearing a simple light beige linen tunic, a brown leather cross-body shepherd bag, and leather sandals, warm sunlit valley lighting, 8k",
        perfil_voz_ptbr:
          "Voz infantil masculina corajosa, 10 anos, expressiva e confiante, sotaque PT-BR",
      },
    ],
    takes: [
      {
        numero_take: 1,
        duracao_segundos: 8,
        tipo_audio: "lip_sync",
        personagem_voz: "Mascote Mundo Encantado",
        prompt_veo_en:
          'Vertical 9:16 aspect ratio, 3D Pixar/Disney animation style, cute 6-year-old boy with voluminous messy dark brown curly hair, big expressive brown eyes, rosy cheeks, wide joyful smile, wearing a bright yellow t-shirt with an orange collar and the colorful 3D text logo "Mundo Encantado" printed on the chest, standing in a sunny green valley holding a small glowing pebble, warm cinematic lighting, vibrant colors, 8k, saying in Brazilian Portuguese (PT-BR): "Você sabia que o pequeno Davi derrotou um gigante enorme usando apenas uma pedrinha do riacho?"',
        fala_ptbr:
          "Você sabia que o pequeno Davi derrotou um gigante enorme usando apenas uma pedrinha do riacho?",
      },
      {
        numero_take: 2,
        duracao_segundos: 8,
        tipo_audio: "lip_sync",
        personagem_voz: "Pastorzinho Davi",
        prompt_veo_en:
          'Vertical 9:16 aspect ratio, 3D Pixar/Disney animation style, brave 10-year-old shepherd boy David with curly auburn hair, bright green eyes, freckled cheeks, wearing a simple light beige linen tunic and brown leather shepherd bag, kneeling by a crystal-clear stream picking up five smooth glowing pebbles while talking directly to the camera, sunny green hills background, 8k, saying in Brazilian Portuguese (PT-BR): "Oi pessoal! Eu cuidava das ovelhinhas do meu pai quando vi que todos estavam com medo de Golias!"',
        fala_ptbr:
          "Oi pessoal! Eu cuidava das ovelhinhas do meu pai quando vi que todos estavam com medo de Golias!",
      },
      {
        numero_take: 3,
        duracao_segundos: 8,
        tipo_audio: "lip_sync",
        personagem_voz: "Pastorzinho Davi",
        prompt_veo_en:
          'Vertical 9:16 aspect ratio, 3D Pixar/Disney animation style, brave 10-year-old shepherd boy David with curly auburn hair, bright green eyes, freckled cheeks, wearing a simple light beige linen tunic and brown leather shepherd bag, standing fearlessly in a sunlit valley with a giant armored warrior in bronze armor blurred in the background, talking to the camera with a big smile, 8k, saying in Brazilian Portuguese (PT-BR): "A armadura do rei era pesada demais para mim, então fui apenas com a minha funda e muita fé em Deus!"',
        fala_ptbr:
          "A armadura do rei era pesada demais para mim, então fui apenas com a minha funda e muita fé em Deus!",
      },
      {
        numero_take: 4,
        duracao_segundos: 8,
        tipo_audio: "lip_sync",
        personagem_voz: "Pastorzinho Davi",
        prompt_veo_en:
          'Vertical 9:16 aspect ratio, 3D Pixar/Disney animation style, brave 10-year-old shepherd boy David with curly auburn hair, bright green eyes, freckled cheeks, wearing a simple light beige linen tunic and brown leather shepherd bag, celebrating joyfully with both arms raised under golden sunbeams in a green valley, 8k, saying in Brazilian Portuguese (PT-BR): "Com uma única pedrinha guiada pelo Papai do Céu, o gigantão caiu no chão e todo mundo comemorou!"',
        fala_ptbr:
          "Com uma única pedrinha guiada pelo Papai do Céu, o gigantão caiu no chão e todo mundo comemorou!",
      },
      {
        numero_take: 5,
        duracao_segundos: 8,
        tipo_audio: "lip_sync",
        personagem_voz: "Mascote Mundo Encantado",
        prompt_veo_en:
          'Vertical 9:16 aspect ratio, 3D Pixar/Disney animation style, cute 6-year-old boy with voluminous messy dark brown curly hair, big expressive brown eyes, rosy cheeks, wide joyful smile, wearing a bright yellow t-shirt with an orange collar and the colorful 3D text logo "Mundo Encantado" printed on the chest, pointing cheerfully at a glowing 3D animated blue thumbs-up \'LIKE\' button and a bright red \'INSCREVER-SE\' subscribe button with a golden notification bell floating on screen, while brave 10-year-old shepherd boy David with curly auburn hair and light beige linen tunic stands next to him smiling and waving, warm cinematic lighting, vibrant colors, 8k, saying in Brazilian Portuguese (PT-BR): "Com Deus você também é um campeão! Deixa o seu like e se inscreve no canal agora mesmo!"',
        fala_ptbr:
          "Com Deus você também é um campeão! Deixa o seu like e se inscreve no canal agora mesmo!",
      },
    ],
    seo: {
      titulos: [
        "Você Sabia Como Davi Venceu o Gigante Golias? 😱🪨 #Shorts | Mundo Encantado",
        "A Pedrinha da Fé! A Curiosidade Incrível de Davi e Golias em 3D 🌟",
        "Pequeno no Tamanho, Gigante na Fé! História de Davi para Crianças 🙏✨",
      ],
      descricao:
        "🪨 Você sabia que Davi não precisou de espada nem de armadura pesada para vencer o gigante Golias? Com apenas uma pedrinha e muita fé no Papai do Céu, ele venceu o desafio!\n\n💛 Deixa o seu LIKE e SE INSCREVE no canal Mundo Encantado para mais curiosidades da Bíblia em 3D!",
      tags: [
        "davi e golias infantil",
        "curiosidades biblicas infantil",
        "mundo encantado shorts",
        "historia de davi em 3d",
        "desenho biblico infantil",
        "biblia para criancas",
        "shorts cristaos infantil",
        "animacao pixar biblia",
        "herois da fe infantil",
        "pequeno davi e o gigante",
        "historinhas biblicas curtas",
        "videos infantis cristaos",
        "aprendendo a biblia brincando",
        "milagres da biblia infantil",
        "canal mundo encantado",
      ],
      hashtags: [
        "#MundoEncantado",
        "#DaviEGolias",
        "#HistoriasBiblicas",
        "#ShortsInfantil",
        "#Biblia3D",
      ],
    },
    thumbnail: {
      aspect_ratio: "9:16",
      titulo_capa_ptbr: "DAVI: O MENINO QUE VENCEU O GIGANTE!",
      prompt_en:
        'Vertical 9:16 aspect ratio, 3D Pixar/Disney movie poster style, vibrant high-CTR composition divided into 3 zones: TOP ZONE features fluffy white clouds and glowing 3D golden stars with the giant colorful 3D logo "MUNDO ENCANTADO" (yellow "MUNDO" above, rainbow multicolor "ENCANTADO" below) and a cute 6-year-old boy with curly dark brown hair in a yellow t-shirt peeking from the top-left cloud giving a joyful thumbs-up; CENTER ZONE features brave 10-year-old shepherd boy David in a beige linen tunic holding a glowing pebble in front of giant Goliath in bronze armor, while the cute curly-haired mascot boy in a yellow t-shirt in the lower-right foreground looks up in wide-eyed amazement with both hands on his cheeks; BOTTOM ZONE features a rustic wooden plank sign board at the bottom with the giant 3D title "DAVI: O MENINO QUE VENCEU O GIGANTE!" in glossy golden-yellow and white 3D letters with a thick vibrant red 3D outline, ultra vibrant colors, 8k',
      ideia_visual_ptbr:
        'Póster 3D Pixar em 3 zonas: No topo, a logo 3D colorida MUNDO ENCANTADO nas nuvens com estrelas douradas e o mascote fazendo joinha; no centro, o pequeno Davi diante do gigante Golias com o mascote admirado (mãozinhas no rosto); e na base uma placa rústica de madeira com o título gigante em amarelo, branco e contorno vermelho: "DAVI: O MENINO QUE VENCEU O GIGANTE!".',
    },
  },
];
