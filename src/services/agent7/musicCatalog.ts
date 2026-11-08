import { MusicMoodType, PostProductionConfig } from "../../data/initialProjects";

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
  { id: "auto_smart", label: "🎵 Automática por História (14 Trilhas)" },
  { id: "celestial_harp", label: "✨ Harpa Celestial & Caixinha de Música" },
  { id: "joyful_adventure", label: "🌈 Aventura Alegre Infantil" },
  { id: "miracle_strings", label: "🙏 Cordas Celestiais de Milagre" },
  { id: "heroic_victory", label: "⚔️ Vitória Heroica (Davi / Sansão / Josué)" },
  { id: "shepherd_flute", label: "🌿 Flauta Pastoril do Campo" },
  { id: "water_wonder", label: "🌊 Ondas Mágicas & Milagres no Mar" },
  { id: "gentle_lullaby", label: "🌙 Canção de Ninar & Oração Suave" },
  { id: "jericho_trumpets", label: "🎺 Trombetas & Vitória de Jericó (Épico)" },
  { id: "eden_garden", label: "🦋 Jardim do Éden & Criação (Paz)" },
  { id: "ancient_desert", label: "🏜️ Mistério do Antigo Egito / Deserto" },
  { id: "jesus_piano", label: "🎹 Piano Doce dos Milagres de Jesus" },
  { id: "kids_celebration", label: "🎉 Festa & Alegria das Crianças" },
  { id: "bethlehem_stars", label: "⭐ Noite Estrelada de Belém (Anjos)" },
  { id: "little_hero", label: "🛡️ Coragem do Pequeno Herói" },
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

export function triggerPolyphonicMusicStep(
  audioCtx: AudioContext,
  destNode: AudioNode,
  theme: MusicThemeDefinition,
  stepIndex: number,
  gainMultiplier = 1.0
): void {
  try {
    const now = audioCtx.currentTime;
    const freq = theme.notes[stepIndex % theme.notes.length];
    const dur = theme.noteDurationSec;
    const effectiveGain = Math.max(0.01, theme.gainLevel * gainMultiplier);

    // 1. Warm Plucked/Music-Box Melody Note + Soft Octave Shimmer
    const melOsc = audioCtx.createOscillator();
    const shimmerOsc = audioCtx.createOscillator();
    const melFilter = audioCtx.createBiquadFilter();
    const melGain = audioCtx.createGain();

    melOsc.type = theme.wave;
    melOsc.frequency.setValueAtTime(freq, now);

    shimmerOsc.type = "sine";
    shimmerOsc.frequency.setValueAtTime(freq * 2, now);

    melFilter.type = "lowpass";
    melFilter.frequency.setValueAtTime(1950, now);

    melGain.gain.setValueAtTime(0.0001, now);
    melGain.gain.linearRampToValueAtTime(effectiveGain, now + 0.025);
    melGain.gain.exponentialRampToValueAtTime(
      effectiveGain * 0.38,
      now + dur * 0.45
    );
    melGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 1.35);

    const shimmerGain = audioCtx.createGain();
    shimmerGain.gain.setValueAtTime(0.18 * gainMultiplier, now);

    melOsc.connect(melFilter);
    shimmerOsc.connect(shimmerGain);
    shimmerGain.connect(melFilter);
    melFilter.connect(melGain);
    melGain.connect(destNode);

    melOsc.start(now);
    shimmerOsc.start(now);
    melOsc.stop(now + dur * 1.4);
    shimmerOsc.stop(now + dur * 1.4);

    // 2. Strummed Warm Chord Pad + Root Bass every 4 steps
    if (stepIndex % 4 === 0 && theme.bassNotes.length > 0) {
      const bassIdx = Math.floor(stepIndex / 4) % theme.bassNotes.length;
      const bassFreq = theme.bassNotes[bassIdx];
      const chordIntervals = [1, 1.25, 1.5, 2.0];

      chordIntervals.forEach((ratio, idx) => {
        const chordOsc = audioCtx.createOscillator();
        const chordGain = audioCtx.createGain();
        const chordFilter = audioCtx.createBiquadFilter();

        chordOsc.type = idx === 0 ? "triangle" : theme.harmonyWave;
        chordOsc.frequency.setValueAtTime(bassFreq * ratio, now + idx * 0.03);

        chordFilter.type = "lowpass";
        chordFilter.frequency.setValueAtTime(1350, now);

        const level =
          idx === 0 ? effectiveGain * 0.72 : effectiveGain * 0.34;
        const startAt = now + idx * 0.03;
        const holdDur = dur * 3.2;

        chordGain.gain.setValueAtTime(0.0001, startAt);
        chordGain.gain.linearRampToValueAtTime(level, startAt + 0.06);
        chordGain.gain.exponentialRampToValueAtTime(0.0001, startAt + holdDur);

        chordOsc.connect(chordFilter);
        chordFilter.connect(chordGain);
        chordGain.connect(destNode);

        chordOsc.start(startAt);
        chordOsc.stop(startAt + holdDur + 0.05);
      });
    }
  } catch {
    // Ignore audio context scheduling errors gracefully
  }
}

let activePreviewCtx: AudioContext | null = null;
let activePreviewTimeouts: Array<ReturnType<typeof setTimeout>> = [];

export function playLiveMusicThemeSample(
  projectId: string,
  tema: string,
  mood: PostProductionConfig["bgMusicMood"],
  variationSeed = 1
): string | null {
  try {
    if (activePreviewTimeouts.length > 0) {
      activePreviewTimeouts.forEach((t) => clearTimeout(t));
      activePreviewTimeouts = [];
    }
    if (activePreviewCtx) {
      activePreviewCtx.close().catch(() => {});
      activePreviewCtx = null;
    }
    const theme = resolveMusicThemeForProject(
      projectId,
      tema,
      mood,
      variationSeed
    );
    if (!theme) return null;

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new AudioCtx();
    activePreviewCtx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1.5, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const stepMs = Math.max(210, theme.frameStep * 25);
    for (let s = 0; s < 12; s++) {
      const tid = setTimeout(() => {
        if (ctx.state === "closed") return;
        triggerPolyphonicMusicStep(ctx, masterGain, theme, s);
      }, s * stepMs);
      activePreviewTimeouts.push(tid);
    }

    const closeTid = setTimeout(() => {
      if (ctx.state !== "closed") {
        ctx.close().catch(() => {});
      }
    }, 12 * stepMs + 900);
    activePreviewTimeouts.push(closeTid);

    return theme.label;
  } catch {
    return null;
  }
}

