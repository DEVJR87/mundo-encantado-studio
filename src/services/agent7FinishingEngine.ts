import { FlowTake, PostProductionConfig } from "../data/initialProjects";

interface MusicThemeDefinition {
  id: string;
  label: string;
  wave: OscillatorType;
  harmonyWave: OscillatorType;
  gainLevel: number;
  noteDurationSec: number;
  frameStep: number; // How many frames (at 30fps) between note triggers
  notes: number[];
  bassNotes: number[];
}

const MUSIC_THEMES_POOL: Record<string, MusicThemeDefinition> = {
  gentle_lullaby: {
    id: "gentle_lullaby",
    label: "Caixinha de Música & Ninar Suave",
    wave: "sine",
    harmonyWave: "sine",
    gainLevel: 0.075,
    noteDurationSec: 0.55,
    frameStep: 18,
    // High crystalline music-box octave (C5 - C6)
    notes: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 698.46],
    bassNotes: [261.63, 196.0, 220.0, 174.61],
  },
  joyful_adventure: {
    id: "joyful_adventure",
    label: "Aventura Infantil Alegre & Saltitante",
    wave: "triangle",
    harmonyWave: "triangle",
    gainLevel: 0.08,
    noteDurationSec: 0.24,
    frameStep: 9,
    // Fast bouncy staccato D Major arpeggio
    notes: [
      293.66, 369.99, 440.0, 587.33, 659.25, 587.33, 440.0, 369.99, 329.63,
      440.0, 554.37, 659.25,
    ],
    bassNotes: [146.83, 220.0, 164.81, 220.0],
  },
  miracle_strings: {
    id: "miracle_strings",
    label: "Cordas Celestiais de Milagre",
    wave: "triangle",
    harmonyWave: "sine",
    gainLevel: 0.075,
    noteDurationSec: 0.65,
    frameStep: 16,
    // Warm F Major / D Minor emotional progression
    notes: [349.23, 440.0, 523.25, 698.46, 659.25, 587.33, 523.25, 440.0],
    bassNotes: [174.61, 146.83, 130.81, 196.0],
  },
  celestial_harp: {
    id: "celestial_harp",
    label: "Harpa Dourada dos Anjinhos",
    wave: "sine",
    harmonyWave: "triangle",
    gainLevel: 0.08,
    noteDurationSec: 0.38,
    frameStep: 10,
    // Fast ascending angelic harp glissando
    notes: [
      261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 659.25, 783.99, 659.25,
      523.25, 440.0, 392.0,
    ],
    bassNotes: [130.81, 164.81, 174.61, 196.0],
  },
  heroic_victory: {
    id: "heroic_victory",
    label: "Coragem & Vitória dos Pequenos Heróis",
    wave: "sawtooth",
    harmonyWave: "triangle",
    gainLevel: 0.055,
    noteDurationSec: 0.34,
    frameStep: 11,
    // Bold heroic brass/horn fanfare fifths (Samson, David, Joshua)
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
    gainLevel: 0.08,
    noteDurationSec: 0.44,
    frameStep: 14,
    // Gentle pastoral G Major pentatonic flute
    notes: [392.0, 440.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0],
    bassNotes: [196.0, 146.83, 164.81, 196.0],
  },
  water_wonder: {
    id: "water_wonder",
    label: "Ondas Mágicas & Milagres no Mar",
    wave: "triangle",
    harmonyWave: "sine",
    gainLevel: 0.075,
    noteDurationSec: 0.32,
    frameStep: 11,
    // Rolling wave arpeggios (Noah's Ark, Sea of Galilee, Jonah)
    notes: [
      329.63, 392.0, 493.88, 659.25, 587.33, 493.88, 392.0, 493.88, 349.23,
      440.0, 523.25, 698.46,
    ],
    bassNotes: [164.81, 196.0, 174.61, 130.81],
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

// Automatically selects a contextual or randomized music theme from the pool so no two videos sound identical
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
      lower.includes("daniel") ||
      lower.includes("venceu") ||
      lower.includes("herói")
    ) {
      return MUSIC_THEMES_POOL.heroic_victory;
    }
    if (
      lower.includes("oração") ||
      lower.includes("noite") ||
      lower.includes("dormir") ||
      lower.includes("anj")
    ) {
      return MUSIC_THEMES_POOL.celestial_harp;
    }
    if (lower.includes("milagre") || lower.includes("jesus")) {
      return MUSIC_THEMES_POOL.miracle_strings;
    }
  }

  const keys = Object.keys(MUSIC_THEMES_POOL);
  return MUSIC_THEMES_POOL[keys[seed % keys.length]];
}

// Plays a single polyphonic plucked melody note + bass harmony chord step into any WebAudio destination
export function triggerPolyphonicMusicStep(
  ctx: AudioContext,
  dest: AudioNode,
  theme: MusicThemeDefinition,
  stepIndex: number
): void {
  try {
    const now = ctx.currentTime;
    const noteFreq = theme.notes[stepIndex % theme.notes.length];
    const dur = theme.noteDurationSec;

    // 1. Lead Plucked Melody Note
    const leadOsc = ctx.createOscillator();
    const leadGain = ctx.createGain();
    leadOsc.type = theme.wave;
    leadOsc.frequency.setValueAtTime(noteFreq, now);

    leadGain.gain.setValueAtTime(0.001, now);
    leadGain.gain.linearRampToValueAtTime(theme.gainLevel, now + 0.025);
    leadGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    leadOsc.connect(leadGain);
    leadGain.connect(dest);
    leadOsc.start(now);
    leadOsc.stop(now + dur + 0.02);

    // 2. Warm Bass / Harmony Root on every 2nd step
    if (stepIndex % 2 === 0 && theme.bassNotes.length > 0) {
      const bassFreq =
        theme.bassNotes[Math.floor(stepIndex / 2) % theme.bassNotes.length];
      const bassOsc = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bassOsc.type = theme.harmonyWave;
      bassOsc.frequency.setValueAtTime(bassFreq, now);

      bassGain.gain.setValueAtTime(0.001, now);
      bassGain.gain.linearRampToValueAtTime(theme.gainLevel * 0.55, now + 0.04);
      bassGain.gain.exponentialRampToValueAtTime(0.0008, now + dur * 1.35);

      bassOsc.connect(bassGain);
      bassGain.connect(dest);
      bassOsc.start(now);
      bassOsc.stop(now + dur * 1.4);
    }
  } catch {
    // Ignore audio context timing edge cases
  }
}

let activePreviewCleanup: (() => void) | null = null;

// Plays an instant 3.2-second live preview of the selected background music in the browser so the user immediately hears the difference
export function playLiveMusicThemeSample(
  projectId: string,
  tema: string,
  mood: PostProductionConfig["bgMusicMood"],
  variationSeed = 1
): void {
  if (activePreviewCleanup) {
    activePreviewCleanup();
    activePreviewCleanup = null;
  }

  const theme = resolveMusicThemeForProject(
    projectId,
    tema,
    mood,
    variationSeed
  );
  if (!theme) return;

  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new AudioCtx();
    const stepMs = Math.max(180, theme.frameStep * 24);
    let step = 0;

    triggerPolyphonicMusicStep(ctx, ctx.destination, theme, step++);
    const timer = setInterval(() => {
      if (step >= 10) {
        if (activePreviewCleanup) activePreviewCleanup();
        return;
      }
      triggerPolyphonicMusicStep(ctx, ctx.destination, theme, step++);
    }, stepMs);

    activePreviewCleanup = () => {
      clearInterval(timer);
      activePreviewCleanup = null;
      ctx.close().catch(() => {});
    };
  } catch {
    // Ignore if browser blocks audio before interaction
  }
}

// Synthesizes rich, contextual sound effects for every take (Opening Sparkle, Water Ripples, Miracle Harp, Heroic Swell, Transition Whoosh, Closing 3D Bell)
export function triggerContextualTakeSFX(
  ctx: AudioContext,
  dest: AudioNode,
  take: FlowTake,
  takeIndex: number,
  totalTakes: number,
  variationSeed = 1
): void {
  const pitchShift = 1 + ((variationSeed % 5) - 2) * 0.03;

  // 1. Opening Hook Take (Take 01): Magical Sparkle Arpeggio
  if (takeIndex === 0) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5].map(
      (n) => n * pitchShift
    );
    notes.forEach((freq, idx) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        const startAt = ctx.currentTime + idx * 0.075;
        osc.frequency.setValueAtTime(freq, startAt);
        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.055, startAt + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.36);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(startAt);
        osc.stop(startAt + 0.38);
      } catch {}
    });
    return;
  }

  // 2. Final CTA Take: Cheerful 3D Like Pop + Subscribe Golden Bell
  if (takeIndex === totalTakes - 1) {
    const notes = [783.99, 987.77, 1174.66, 1567.98].map(
      (n) => n * pitchShift
    );
    notes.forEach((freq, idx) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        const startAt = ctx.currentTime + idx * 0.085;
        osc.frequency.setValueAtTime(freq, startAt);
        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.06, startAt + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.42);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(startAt);
        osc.stop(startAt + 0.45);
      } catch {}
    });
    return;
  }

  // 3. Middle Story Takes: Context-Aware Sound Effects based on the take's speech & visual prompt
  const textLower = `${take.fala_ptbr} ${take.prompt_veo_en}`.toLowerCase();

  let middleNotes = [440.0, 554.37, 659.25]; // Default magical transition chime
  let oscWave: OscillatorType = "sine";

  if (
    textLower.includes("água") ||
    textLower.includes("mar") ||
    textLower.includes("rio") ||
    textLower.includes("chuva") ||
    textLower.includes("water") ||
    textLower.includes("sea") ||
    textLower.includes("lago")
  ) {
    middleNotes = [392.0, 493.88, 587.33, 783.99];
    oscWave = "sine";
  } else if (
    textLower.includes("milagre") ||
    textLower.includes("luz") ||
    textLower.includes("brilh") ||
    textLower.includes("anjo") ||
    textLower.includes("céu") ||
    textLower.includes("jesus") ||
    textLower.includes("glowing")
  ) {
    middleNotes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    oscWave = "triangle";
  } else if (
    textLower.includes("sansão") ||
    textLower.includes("força") ||
    textLower.includes("gigante") ||
    textLower.includes("golias") ||
    textLower.includes("leão") ||
    textLower.includes("medo") ||
    textLower.includes("forte") ||
    textLower.includes("coragem") ||
    textLower.includes("venceu")
  ) {
    middleNotes = [293.66, 440.0, 587.33];
    oscWave = "triangle";
  }

  middleNotes.forEach((freq, idx) => {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = oscWave;
      const startAt = ctx.currentTime + idx * 0.065;
      osc.frequency.setValueAtTime(freq * pitchShift, startAt);
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.04, startAt + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.32);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(startAt);
      osc.stop(startAt + 0.35);
    } catch {}
  });
}

// Computes dynamic camera zoom & pan so every take feels alive and different
export function computeDynamicCameraTransform(
  width: number,
  height: number,
  progressRatio: number,
  take: FlowTake,
  cameraMotion: PostProductionConfig["cameraMotion"],
  variationSeed = 1
): { offsetX: number; offsetY: number; scaledW: number; scaledH: number } {
  const modeIndex = (take.numero_take + variationSeed) % 4;
  const maxZoom = cameraMotion === "dynamic_3d" ? 0.11 : 0.045;

  let scale = 1.03;
  let panX = 0;
  let panY = 0;

  if (take.numero_take === 1) {
    const hookCurve = Math.min(1, progressRatio * 2.2);
    scale = 1.02 + hookCurve * maxZoom;
    panY = (1 - hookCurve) * 10;
  } else if (modeIndex === 0) {
    scale = 1.02 + progressRatio * maxZoom;
    panX = (progressRatio - 0.5) * 24;
  } else if (modeIndex === 1) {
    scale = 1.02 + (1 - progressRatio) * maxZoom;
    panX = (0.5 - progressRatio) * 20;
  } else if (modeIndex === 2) {
    scale = 1.04 + Math.sin(progressRatio * Math.PI) * (maxZoom * 0.75);
    panX = Math.sin(progressRatio * Math.PI * 2) * 14;
    panY = Math.cos(progressRatio * Math.PI * 2) * 8;
  } else {
    scale = 1.03 + progressRatio * (maxZoom * 0.85);
    panY = (0.5 - progressRatio) * 22;
  }

  const scaledW = width * scale;
  const scaledH = height * scale;
  const offsetX = -((scaledW - width) / 2) + panX;
  const offsetY = -((scaledH - height) / 2) + panY;

  return { offsetX, offsetY, scaledW, scaledH };
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerRadius: number,
  color: string
) {
  const innerRadius = outerRadius * 0.35;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / 4;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

// Draws varied, context-aware particles (4-Point Golden Stars, Celestial Orbs, Water Shimmer, or Joyful Confetti)
export function drawContextualParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  take: FlowTake,
  totalTakes: number,
  postConfig: PostProductionConfig
): void {
  if (!postConfig.magicParticles || postConfig.particleStyle === "off") return;

  const seedOffset = (postConfig.variationSeed || 1) * 37;
  const textLower = `${take.fala_ptbr} ${take.prompt_veo_en}`.toLowerCase();

  let activeStyle = postConfig.particleStyle || "auto_context";
  if (activeStyle === "auto_context") {
    if (take.numero_take === totalTakes) {
      activeStyle = "joyful_confetti";
    } else if (
      textLower.includes("água") ||
      textLower.includes("mar") ||
      textLower.includes("céu") ||
      textLower.includes("anjo")
    ) {
      activeStyle = "celestial_glow";
    } else {
      activeStyle = "gold_stars";
    }
  }

  const confettiColors = [
    "#FACC15",
    "#38BDF8",
    "#34D399",
    "#FB7185",
    "#A78BFA",
  ];

  ctx.save();
  const count = 16;
  for (let p = 0; p < count; p++) {
    const seedX =
      ((p * 173 + take.numero_take * 41 + seedOffset) % 100) / 100;
    const seedY =
      ((p * 293 + take.numero_take * 73 + seedOffset) % 100) / 100;
    const px =
      seedX * width + Math.sin(progressRatio * 6 + p + seedOffset) * 24;
    const py =
      ((seedY - progressRatio * 0.25 + 1) % 1) * (height * 0.86);
    const pulse = Math.abs(Math.sin(progressRatio * 6 + p));
    const alpha = 0.35 + 0.55 * pulse;

    if (activeStyle === "gold_stars") {
      if (p % 2 === 0) {
        drawFourPointStar(
          ctx,
          px,
          py,
          4.5 + (p % 3) * 2.2 * pulse,
          `rgba(253, 224, 71, ${alpha})`
        );
      } else {
        ctx.beginPath();
        ctx.arc(px, py, 2.5 + (p % 2), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(254, 240, 138, ${alpha})`;
        ctx.fill();
      }
    } else if (activeStyle === "celestial_glow") {
      const radius = 3.5 + (p % 3) * 1.8;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fillStyle =
        p % 2 === 0
          ? `rgba(125, 211, 252, ${alpha})`
          : `rgba(254, 249, 195, ${alpha})`;
      ctx.fill();
    } else if (activeStyle === "joyful_confetti") {
      const color =
        confettiColors[(p + take.numero_take) % confettiColors.length];
      drawFourPointStar(ctx, px, py, 5 + (p % 3) * 1.8, color);
    }
  }
  ctx.restore();
}

export const EMOTION_KEYWORDS: Record<string, { color: string; emoji?: string }> = {
  jesus: { color: "#FACC15", emoji: "✨" },
  deus: { color: "#FACC15", emoji: "🙏" },
  papai: { color: "#FACC15", emoji: "🙏" },
  céu: { color: "#38BDF8", emoji: "☁️" },
  milagre: { color: "#34D399", emoji: "🌟" },
  brilhou: { color: "#FACC15", emoji: "✨" },
  luz: { color: "#FACC15", emoji: "🌟" },
  anjo: { color: "#38BDF8", emoji: "👼" },
  sansão: { color: "#F97316", emoji: "💪" },
  força: { color: "#F97316", emoji: "💪" },
  forte: { color: "#F97316", emoji: "⚡" },
  cabelo: { color: "#FACC15", emoji: "✨" },
  segredo: { color: "#A78BFA", emoji: "🤫" },
  gigante: { color: "#F97316", emoji: "⚡" },
  golias: { color: "#F97316", emoji: "🛡️" },
  davi: { color: "#34D399", emoji: "👑" },
  noé: { color: "#38BDF8", emoji: "🚢" },
  leão: { color: "#F59E0B", emoji: "🦁" },
  leões: { color: "#F59E0B", emoji: "🦁" },
  arca: { color: "#38BDF8", emoji: "🚢" },
  água: { color: "#38BDF8", emoji: "🌊" },
  águas: { color: "#38BDF8", emoji: "🌊" },
  mar: { color: "#38BDF8", emoji: "🌊" },
  peixe: { color: "#38BDF8", emoji: "🐟" },
  peixinhos: { color: "#38BDF8", emoji: "🐟" },
  amor: { color: "#FB7185", emoji: "❤️" },
  coração: { color: "#FB7185", emoji: "❤️" },
  coragem: { color: "#34D399", emoji: "💪" },
  campeão: { color: "#FACC15", emoji: "🏆" },
  venceu: { color: "#34D399", emoji: "🎉" },
  like: { color: "#FB7185", emoji: "👍" },
  inscreve: { color: "#FACC15", emoji: "🔔" },
  canal: { color: "#34D399", emoji: "🎬" },
};

// High-Retention Animated Subtitles (Pop/Bounce on active spoken word, Emotion Colors & Automatic Kid-Friendly Emojis)
export function drawHighRetentionSubtitles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  take: FlowTake,
  subtitleStyle: PostProductionConfig["subtitleStyle"]
): void {
  if (!subtitleStyle || subtitleStyle === "none") return;

  const bottomGrad = ctx.createLinearGradient(0, height * 0.65, 0, height);
  bottomGrad.addColorStop(0, "rgba(9, 13, 22, 0)");
  bottomGrad.addColorStop(1, "rgba(9, 13, 22, 0.82)");
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, height * 0.65, width, height * 0.35);

  const words = take.fala_ptbr.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const activeWordIndex = Math.min(
    words.length - 1,
    Math.floor(progressRatio * words.length)
  );

  // Mode 1 & Mode "big_kids": Short centered chunks with large, vibrant kid-friendly letters
  if (subtitleStyle === "retention_pop" || subtitleStyle === "big_kids") {
    const chunkSize = subtitleStyle === "big_kids" ? 4 : 4;
    const chunkStart = Math.floor(activeWordIndex / chunkSize) * chunkSize;
    const chunkWords = words.slice(chunkStart, chunkStart + chunkSize);

    const baseFontSize =
      subtitleStyle === "big_kids"
        ? width < 800
          ? 40
          : 46
        : width < 800
        ? 34
        : 38;
    ctx.font = `900 ${baseFontSize}px 'Plus Jakarta Sans', sans-serif`;
    ctx.textBaseline = "middle";

    const wordWidths = chunkWords.map((w) => ctx.measureText(w).width);
    const spaceWidth = ctx.measureText(" ").width * 1.25;
    const totalChunkWidth =
      wordWidths.reduce((a, b) => a + b, 0) +
      spaceWidth * Math.max(0, chunkWords.length - 1);

    let cursorX = (width - totalChunkWidth) / 2;
    const centerY = height - (width < 800 ? 125 : 92);

    chunkWords.forEach((rawWord, idxInChunk) => {
      const globalIdx = chunkStart + idxInChunk;
      const isCurrent = globalIdx === activeWordIndex;
      const cleanKey = rawWord
        .toLowerCase()
        .replace(/[^a-záàâãéêíóôõúç]/g, "");
      const emotion = EMOTION_KEYWORDS[cleanKey];
      const wWidth = wordWidths[idxInChunk];
      const wordCenterX = cursorX + wWidth / 2;

      ctx.save();
      const popBounce = isCurrent
        ? 1.18 + Math.sin(progressRatio * Math.PI * 24) * 0.05
        : 1.0;
      ctx.translate(wordCenterX, centerY);
      ctx.scale(popBounce, popBounce);

      ctx.font = `900 ${baseFontSize}px 'Plus Jakarta Sans', sans-serif`;
      ctx.textAlign = "center";

      ctx.strokeStyle = "rgba(2, 6, 23, 0.98)";
      ctx.lineWidth = 8;
      ctx.lineJoin = "round";
      ctx.strokeText(rawWord, 0, 0);

      if (isCurrent) {
        ctx.fillStyle = emotion?.color || "#FACC15";
      } else if (emotion) {
        ctx.fillStyle = emotion.color;
      } else {
        ctx.fillStyle = "#FFFFFF";
      }
      ctx.fillText(rawWord, 0, 0);

      if (isCurrent && emotion?.emoji) {
        ctx.font = `${Math.round(baseFontSize * 1.05)}px sans-serif`;
        ctx.fillText(emotion.emoji, 0, -baseFontSize * 1.05);
      }

      ctx.restore();
      cursorX += wWidth + spaceWidth;
    });
    return;
  }

  // Modes "karaoke_gold" and "cinema_clean" (Centered 2-line layout with active word highlight)
  const fontSize = 28;
  ctx.font = `800 ${fontSize}px 'Plus Jakarta Sans', sans-serif`;
  ctx.textBaseline = "alphabetic";
  const maxWidth = width - 96;

  interface WordToken {
    word: string;
    globalIdx: number;
  }
  const lines: WordToken[][] = [];
  let currentLine: WordToken[] = [];
  let currentLineText = "";

  words.forEach((w, idx) => {
    const test = currentLineText + w + " ";
    if (ctx.measureText(test).width > maxWidth && currentLine.length > 0) {
      lines.push(currentLine);
      currentLine = [{ word: w, globalIdx: idx }];
      currentLineText = w + " ";
    } else {
      currentLine.push({ word: w, globalIdx: idx });
      currentLineText = test;
    }
  });
  if (currentLine.length > 0) lines.push(currentLine);

  lines.slice(0, 2).forEach((lnTokens, lineIdx) => {
    const fullLineStr = lnTokens.map((t) => t.word).join(" ");
    const lineWidth = ctx.measureText(fullLineStr).width;
    let cursorX = Math.max(48, (width - lineWidth) / 2);
    const cursorY = height - 78 + lineIdx * (fontSize + 12);

    lnTokens.forEach((tk) => {
      const isCurrent = tk.globalIdx === activeWordIndex;
      const isNear =
        subtitleStyle === "karaoke_gold" &&
        Math.abs(tk.globalIdx - activeWordIndex) <= 1;
      const cleanKey = tk.word
        .toLowerCase()
        .replace(/[^a-záàâãéêíóôõúç]/g, "");
      const emotion = EMOTION_KEYWORDS[cleanKey];

      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,0.92)";
      ctx.lineWidth = 5;
      ctx.lineJoin = "round";
      ctx.strokeText(tk.word, cursorX, cursorY);

      ctx.fillStyle = isCurrent
        ? emotion?.color || "#FACC15"
        : isNear
        ? "#FDE047"
        : "#FFFFFF";
      ctx.fillText(tk.word, cursorX, cursorY);
      ctx.restore();

      cursorX += ctx.measureText(tk.word + " ").width;
    });
  });
}

// Draws dynamic transitions between takes (Magic Golden Flash, Cartoon Circle Iris, or Smooth Fade)
export function drawTakeTransitionOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  transitionStyle: PostProductionConfig["transitionStyle"] = "magic_flash"
): void {
  const isStart = progressRatio < 0.045;
  const isEnd = progressRatio > 0.955;
  if (!isStart && !isEnd) return;

  const edgeIntensity = isStart
    ? (0.045 - progressRatio) / 0.045
    : (progressRatio - 0.955) / 0.045;

  if (transitionStyle === "magic_flash") {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      20,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.75
    );
    grad.addColorStop(0, `rgba(254, 240, 138, ${edgeIntensity * 0.42})`);
    grad.addColorStop(1, `rgba(15, 23, 42, ${edgeIntensity * 0.55})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (transitionStyle === "circle_iris") {
    ctx.save();
    const maxRadius = Math.hypot(width, height) * 0.55;
    const openRadius = Math.max(10, maxRadius * (1 - edgeIntensity * 0.65));
    ctx.fillStyle = `rgba(9, 13, 22, ${edgeIntensity * 0.65})`;
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(width / 2, height / 2, openRadius, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.fillStyle = `rgba(9, 13, 22, ${edgeIntensity * 0.48})`;
  ctx.fillRect(0, 0, width, height);
}
