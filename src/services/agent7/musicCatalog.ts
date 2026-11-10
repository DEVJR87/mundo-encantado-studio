import { MusicMoodType, PostProductionConfig } from "../../data/initialProjects";
import { resolveRealSoundtrackAudioBuffer } from "./realMusicStudioEngine";

export interface MusicThemeDefinition {
  id: string;
  label: string;
  wave: OscillatorType;
  harmonyWave: OscillatorType;
  gainLevel: number;
  noteDurationSec: number;
  frameStep: number; // At 30fps, 10 = 0.33s per beat
  notes: number[];
  bassNotes: number[];
}

export const MUSIC_MOOD_OPTIONS: Array<{
  id: MusicMoodType;
  label: string;
}> = [
  { id: "auto_smart", label: "🎻 Automática · Música Acústica & Orquestra Real (Por História)" },
  { id: "custom_uploaded_mp3", label: "🎵 Minha Música Real Enviada (.MP3 / .WAV · € 0,00)" },
  { id: "real_orchestra_mp3", label: "🎻 Orquestra Sinfónica Pixar & Cordas de Cinema (Real)" },
  { id: "real_piano_mp3", label: "🎹 Piano de Cauda Acústico & Violoncelo Suave (Real)" },
  { id: "real_guitar_mp3", label: "🎸 Violão Acústico de Nylon & Harpa de Concerto (Real)" },
  { id: "real_lullaby_mp3", label: "🌙 Canção de Ninar em Piano & Harpa Acústica (Real)" },
  { id: "real_adventure_mp3", label: "🌈 Aventura Infantil Orquestral Alegre (Real)" },
  { id: "celestial_harp", label: "✨ Harpa de Concerto & Cordas Celestiais" },
  { id: "joyful_adventure", label: "🌈 Aventura Alegre Infantil (Acústica)" },
  { id: "miracle_strings", label: "🙏 Cordas Sinfónicas de Milagre" },
  { id: "heroic_victory", label: "⚔️ Vitória Heroica (Davi / Sansão / Josué)" },
  { id: "shepherd_flute", label: "🌿 Violão & Flauta Pastoril do Campo" },
  { id: "water_wonder", label: "🌊 Piano & Harpa · Milagres no Mar" },
  { id: "gentle_lullaby", label: "🌙 Oração Suave & Piano de Ninar" },
  { id: "jericho_trumpets", label: "🎺 Orquestra Épica & Vitória de Jericó" },
  { id: "eden_garden", label: "🦋 Jardim do Éden (Violão & Cordas de Paz)" },
  { id: "ancient_desert", label: "🏜️ Cordas do Antigo Egito / Deserto" },
  { id: "jesus_piano", label: "🎹 Piano de Cauda dos Milagres de Jesus" },
  { id: "kids_celebration", label: "🎉 Festa Acústica & Alegria das Crianças" },
  { id: "bethlehem_stars", label: "⭐ Noite Estrelada de Belém (Harpa & Cordas)" },
  { id: "little_hero", label: "🛡️ Coragem do Pequeno Herói (Orquestra)" },
  { id: "none", label: "🔇 Sem Música de Fundo" },
];

export const MUSIC_THEMES_POOL: Record<string, MusicThemeDefinition> = {
  celestial_harp: {
    id: "celestial_harp",
    label: "Harpa Celestial & Caixinha de Música",
    wave: "sine",
    harmonyWave: "triangle",
    gainLevel: 0.145,
    noteDurationSec: 0.38,
    frameStep: 12,
    notes: [
      523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 698.46, 880.0,
      1174.66, 880.0, 698.46,
    ],
    bassNotes: [261.63, 196.0, 220.0, 174.61],
  },
  joyful_adventure: {
    id: "joyful_adventure",
    label: "Aventura Alegre no Mundo Encantado",
    wave: "triangle",
    harmonyWave: "sine",
    gainLevel: 0.15,
    noteDurationSec: 0.28,
    frameStep: 10,
    notes: [
      392.0, 440.0, 493.88, 587.33, 659.25, 587.33, 783.99, 659.25, 587.33,
      493.88, 440.0, 493.88,
    ],
    bassNotes: [196.0, 146.83, 164.81, 130.81],
  },
  miracle_strings: {
    id: "miracle_strings",
    label: "Cordas Suaves de Milagre & Fé",
    wave: "sine",
    harmonyWave: "sine",
    gainLevel: 0.155,
    noteDurationSec: 0.48,
    frameStep: 15,
    notes: [
      349.23, 440.0, 523.25, 698.46, 659.25, 587.33, 523.25, 440.0, 392.0,
      493.88, 587.33, 659.25,
    ],
    bassNotes: [174.61, 130.81, 146.83, 196.0],
  },
  gentle_lullaby: {
    id: "gentle_lullaby",
    label: "Canção de Ninar & Oração Serena",
    wave: "sine",
    harmonyWave: "sine",
    gainLevel: 0.135,
    noteDurationSec: 0.55,
    frameStep: 18,
    notes: [
      329.63, 392.0, 523.25, 493.88, 440.0, 392.0, 349.23, 440.0, 392.0, 329.63,
    ],
    bassNotes: [130.81, 174.61, 130.81, 196.0],
  },
  heroic_victory: {
    id: "heroic_victory",
    label: "Vitória & Coragem Bíblica (Davi / Sansão)",
    wave: "triangle",
    harmonyWave: "sine",
    gainLevel: 0.155,
    noteDurationSec: 0.3,
    frameStep: 10,
    notes: [
      261.63, 392.0, 523.25, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33,
      523.25, 392.0, 523.25,
    ],
    bassNotes: [130.81, 196.0, 146.83, 130.81],
  },
  shepherd_flute: {
    id: "shepherd_flute",
    label: "Flauta Pastoril do Campo (Davi / Natureza)",
    wave: "sine",
    harmonyWave: "sine",
    gainLevel: 0.145,
    noteDurationSec: 0.44,
    frameStep: 14,
    notes: [392.0, 440.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0],
    bassNotes: [196.0, 146.83, 164.81, 196.0],
  },
  water_wonder: {
    id: "water_wonder",
    label: "Ondas Mágicas & Milagres no Mar",
    wave: "triangle",
    harmonyWave: "sine",
    gainLevel: 0.145,
    noteDurationSec: 0.32,
    frameStep: 11,
    notes: [
      329.63, 392.0, 493.88, 659.25, 587.33, 493.88, 392.0, 493.88, 349.23,
      440.0, 523.25, 698.46,
    ],
    bassNotes: [164.81, 196.0, 174.61, 130.81],
  },
  jericho_trumpets: {
    id: "jericho_trumpets",
    label: "Trombetas & Vitória de Jericó (Épico)",
    wave: "triangle",
    harmonyWave: "triangle",
    gainLevel: 0.16,
    noteDurationSec: 0.34,
    frameStep: 9,
    notes: [
      293.66, 440.0, 587.33, 739.99, 880.0, 739.99, 587.33, 659.25, 739.99,
      880.0, 587.33, 440.0,
    ],
    bassNotes: [146.83, 220.0, 164.81, 146.83],
  },
  eden_garden: {
    id: "eden_garden",
    label: "Jardim do Éden & Criação (Paz)",
    wave: "sine",
    harmonyWave: "triangle",
    gainLevel: 0.14,
    noteDurationSec: 0.42,
    frameStep: 13,
    notes: [
      440.0, 554.37, 659.25, 880.0, 739.99, 659.25, 554.37, 493.88, 587.33,
      659.25, 554.37, 440.0,
    ],
    bassNotes: [220.0, 164.81, 185.0, 220.0],
  },
  ancient_desert: {
    id: "ancient_desert",
    label: "Mistério do Antigo Egito / Deserto",
    wave: "triangle",
    harmonyWave: "sine",
    gainLevel: 0.145,
    noteDurationSec: 0.36,
    frameStep: 12,
    notes: [
      329.63, 349.23, 415.3, 440.0, 493.88, 523.25, 493.88, 415.3, 349.23,
      329.63, 293.66, 329.63,
    ],
    bassNotes: [164.81, 146.83, 174.61, 164.81],
  },
  jesus_piano: {
    id: "jesus_piano",
    label: "Piano Doce dos Milagres de Jesus",
    wave: "sine",
    harmonyWave: "triangle",
    gainLevel: 0.15,
    noteDurationSec: 0.46,
    frameStep: 14,
    notes: [
      523.25, 587.33, 659.25, 783.99, 698.46, 659.25, 587.33, 523.25, 440.0,
      523.25, 659.25, 587.33,
    ],
    bassNotes: [261.63, 220.0, 174.61, 196.0],
  },
  kids_celebration: {
    id: "kids_celebration",
    label: "Festa & Alegria das Crianças",
    wave: "triangle",
    harmonyWave: "triangle",
    gainLevel: 0.155,
    noteDurationSec: 0.25,
    frameStep: 8,
    notes: [
      523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 698.46, 659.25, 587.33,
      698.46, 783.99, 1046.5,
    ],
    bassNotes: [261.63, 196.0, 220.0, 261.63],
  },
  bethlehem_stars: {
    id: "bethlehem_stars",
    label: "Noite Estrelada de Belém (Anjos)",
    wave: "sine",
    harmonyWave: "sine",
    gainLevel: 0.145,
    noteDurationSec: 0.45,
    frameStep: 14,
    notes: [
      659.25, 739.99, 659.25, 554.37, 659.25, 739.99, 659.25, 554.37, 739.99,
      739.99, 622.25, 659.25,
    ],
    bassNotes: [220.0, 164.81, 185.0, 220.0],
  },
  little_hero: {
    id: "little_hero",
    label: "Coragem do Pequeno Herói",
    wave: "triangle",
    harmonyWave: "sine",
    gainLevel: 0.15,
    noteDurationSec: 0.3,
    frameStep: 10,
    notes: [
      392.0, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440.0,
      523.25, 587.33, 659.25,
    ],
    bassNotes: [196.0, 261.63, 220.0, 196.0],
  },
};

function hashProjectSeed(
  projectId: string,
  tema: string,
  variationSeed = 1
): number {
  const str = `${projectId}::${tema}::${variationSeed}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function resolveMusicThemeForProject(
  projectId: string,
  tema: string,
  mood: PostProductionConfig["bgMusicMood"],
  variationSeed = 1
): MusicThemeDefinition | null {
  if (mood === "none") return null;
  if (mood === "real_orchestra_mp3") return MUSIC_THEMES_POOL.miracle_strings;
  if (mood === "real_piano_mp3") return MUSIC_THEMES_POOL.jesus_piano;
  if (mood === "real_guitar_mp3") return MUSIC_THEMES_POOL.celestial_harp;
  if (mood === "real_lullaby_mp3") return MUSIC_THEMES_POOL.gentle_lullaby;
  if (mood === "real_adventure_mp3") return MUSIC_THEMES_POOL.joyful_adventure;
  if (mood && mood !== "auto_smart" && MUSIC_THEMES_POOL[mood]) {
    return MUSIC_THEMES_POOL[mood];
  }

  const lower = tema.toLowerCase();
  const seed = hashProjectSeed(projectId, tema, variationSeed);

  if (variationSeed === 1) {
    if (
      lower.includes("jericó") ||
      lower.includes("trombeta") ||
      lower.includes("josué") ||
      lower.includes("muralha")
    ) {
      return MUSIC_THEMES_POOL.jericho_trumpets;
    }
    if (
      lower.includes("água") ||
      lower.includes("mar") ||
      lower.includes("arca") ||
      lower.includes("noé") ||
      lower.includes("peix") ||
      lower.includes("jonas")
    ) {
      return MUSIC_THEMES_POOL.water_wonder;
    }
    if (
      lower.includes("sansão") ||
      lower.includes("força") ||
      lower.includes("davi") ||
      lower.includes("golias") ||
      lower.includes("leão") ||
      lower.includes("daniel")
    ) {
      return MUSIC_THEMES_POOL.heroic_victory;
    }
    if (
      lower.includes("egito") ||
      lower.includes("moisés") ||
      lower.includes("deserto") ||
      lower.includes("faraó")
    ) {
      return MUSIC_THEMES_POOL.ancient_desert;
    }
    if (
      lower.includes("éden") ||
      lower.includes("criação") ||
      lower.includes("adão") ||
      lower.includes("jardim")
    ) {
      return MUSIC_THEMES_POOL.eden_garden;
    }
    if (
      lower.includes("oração") ||
      lower.includes("noite") ||
      lower.includes("dormir") ||
      lower.includes("anjo") ||
      lower.includes("paz")
    ) {
      return MUSIC_THEMES_POOL.gentle_lullaby;
    }
    if (
      lower.includes("jesus") ||
      lower.includes("milagre") ||
      lower.includes("cura") ||
      lower.includes("bartimeu")
    ) {
      return MUSIC_THEMES_POOL.jesus_piano;
    }
  }

  const allThemes = Object.values(MUSIC_THEMES_POOL);
  return allThemes[seed % allThemes.length];
}

let activePreviewCtx: AudioContext | null = null;
let activePreviewTimeouts: Array<ReturnType<typeof setTimeout>> = [];

export function stopLiveMusicThemeSample(): void {
  if (activePreviewTimeouts.length > 0) {
    activePreviewTimeouts.forEach((t) => clearTimeout(t));
    activePreviewTimeouts = [];
  }
  if (activePreviewCtx) {
    activePreviewCtx.close().catch(() => {});
    activePreviewCtx = null;
  }
}

export function playLiveMusicThemeSample(
  projectId: string,
  tema: string,
  mood: PostProductionConfig["bgMusicMood"],
  variationSeed = 1,
  customBgMusicUrl?: string,
  bgMusicVolume = 1.0
): string | null {
  try {
    stopLiveMusicThemeSample();
    if (mood === "none") return null;

    const theme = resolveMusicThemeForProject(
      projectId,
      tema,
      mood,
      variationSeed
    );

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new AudioCtx();
    activePreviewCtx = ctx;

    // Asynchronously decode / render the Real Acoustic Studio Soundtrack or Custom MP3/WAV
    resolveRealSoundtrackAudioBuffer(ctx, mood, theme, customBgMusicUrl)
      .then((buf) => {
        if (!buf || ctx.state === "closed" || activePreviewCtx !== ctx) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        const vol = Math.max(0.1, Math.min(2.0, bgMusicVolume));
        gain.gain.setValueAtTime(0.01, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.65 * vol, ctx.currentTime + 0.15);
        const playDur = Math.min(8.5, buf.duration);
        gain.gain.setValueAtTime(
          0.65 * vol,
          ctx.currentTime + Math.max(0.2, playDur - 0.6)
        );
        gain.gain.linearRampToValueAtTime(0.001, ctx.currentTime + playDur);

        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(0);
        src.stop(ctx.currentTime + playDur + 0.05);

        const closeTid = setTimeout(() => {
          if (ctx.state !== "closed") {
            ctx.close().catch(() => {});
          }
        }, (playDur + 0.25) * 1000);
        activePreviewTimeouts.push(closeTid);
      })
      .catch(() => {});

    return theme?.label || "Trilha Musical Real";
  } catch {
    return null;
  }
}

