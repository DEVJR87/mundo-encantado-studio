import { MusicMoodType } from "../../data/initialProjects";
import { MusicThemeDefinition } from "./musicCatalog";

export interface SavedCustomMusicTrack {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: string;
}

const CUSTOM_MUSIC_STORAGE_KEY = "youstory_saved_real_music_v1";

// Cache up to 3 decoded AudioBuffers (FIFO eviction) so repeated previews/renders are instant without leaking RAM
const MAX_CACHED_AUDIO_BUFFERS = 3;
const decodedMusicBufferCache = new Map<string, AudioBuffer>();

function setCachedMusicBuffer(key: string, buffer: AudioBuffer): void {
  if (decodedMusicBufferCache.has(key)) {
    decodedMusicBufferCache.delete(key);
  } else if (decodedMusicBufferCache.size >= MAX_CACHED_AUDIO_BUFFERS) {
    const oldestKey = decodedMusicBufferCache.keys().next().value;
    if (oldestKey) {
      decodedMusicBufferCache.delete(oldestKey);
    }
  }
  decodedMusicBufferCache.set(key, buffer);
}

export function getSavedCustomMusicTracks(): SavedCustomMusicTrack[] {
  try {
    const raw = localStorage.getItem(CUSTOM_MUSIC_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomMusicTrackToLibrary(
  name: string,
  dataUrl: string
): SavedCustomMusicTrack[] {
  try {
    const existing = getSavedCustomMusicTracks().filter(
      (t) => t.name !== name
    );
    const entry: SavedCustomMusicTrack = {
      id: `music-${Date.now()}`,
      name,
      dataUrl,
      createdAt: new Date().toISOString(),
    };
    // Keep up to 4 tracks in localStorage so we never exceed browser quota
    const updated = [entry, ...existing].slice(0, 4);
    localStorage.setItem(CUSTOM_MUSIC_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return getSavedCustomMusicTracks();
  }
}

export function removeCustomMusicTrackFromLibrary(
  id: string
): SavedCustomMusicTrack[] {
  try {
    const updated = getSavedCustomMusicTracks().filter((t) => t.id !== id);
    localStorage.setItem(CUSTOM_MUSIC_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

/**
 * Decodes any real audio URL (Data URL, Blob URL, or /api/youstory/real-music/:id)
 * into a WebAudio AudioBuffer with in-memory caching.
 */
export async function decodeRealMusicUrlToBuffer(
  audioUrl: string,
  sampleRate = 44100
): Promise<AudioBuffer | null> {
  if (!audioUrl) return null;
  const cached = decodedMusicBufferCache.get(audioUrl);
  if (cached) return cached;

  try {
    const resp = await fetch(audioUrl);
    if (!resp.ok) return null;
    const arrayBuf = await resp.arrayBuffer();
    if (!arrayBuf || arrayBuf.byteLength < 256) return null;

    const OfflineCtxClass =
      window.OfflineAudioContext ||
      (
        window as unknown as {
          webkitOfflineAudioContext: typeof OfflineAudioContext;
        }
      ).webkitOfflineAudioContext;
    const decodeCtx = OfflineCtxClass
      ? new OfflineCtxClass(2, sampleRate, sampleRate)
      : new (window.AudioContext || (window as any).webkitAudioContext)();

    const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
    setCachedMusicBuffer(audioUrl, decoded);
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Karplus-Strong Physical Plucked String Synthesis (Real Acoustic Nylon Guitar / Concert Harp)
 * Generates the physical wave propagation of a plucked acoustic string with body resonance.
 */
function synthesizeKarplusStrongStringNote(
  leftOut: Float32Array,
  rightOut: Float32Array,
  sampleRate: number,
  startSec: number,
  freqHz: number,
  durationSec: number,
  amplitude: number,
  damping = 0.994,
  brightness = 0.55,
  pan = 0.0
): void {
  const periodSamples = Math.max(8, Math.round(sampleRate / freqHz));
  const totalSamples = Math.min(
    Math.floor(durationSec * sampleRate),
    leftOut.length - Math.floor(startSec * sampleRate)
  );
  if (totalSamples <= periodSamples) return;

  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const ring = new Float32Array(periodSamples);

  // Pluck excitation: warm filtered acoustic finger-pluck impulse
  let prev = 0;
  for (let i = 0; i < periodSamples; i++) {
    const windowEnv = Math.sin((Math.PI * i) / periodSamples);
    const raw = (Math.random() * 2 - 1) * windowEnv;
    prev = prev * (1 - brightness) + raw * brightness;
    ring[i] = prev;
  }

  const leftGain = amplitude * Math.cos(((pan + 1) * Math.PI) / 4);
  const rightGain = amplitude * Math.sin(((pan + 1) * Math.PI) / 4);

  let ptr = 0;
  for (let i = 0; i < totalSamples; i++) {
    const nextPtr = (ptr + 1) % periodSamples;
    const currentVal = ring[ptr];
    const nextVal = ring[nextPtr];

    // Low-pass loop filter representing bridge & wooden soundboard energy absorption
    ring[ptr] = ((currentVal + nextVal) * 0.5) * damping;
    ptr = nextPtr;

    // Gentle fade at note tail
    const fadeOut =
      i > totalSamples * 0.8
        ? 1 - (i - totalSamples * 0.8) / (totalSamples * 0.2)
        : 1.0;

    const outIdx = startIdx + i;
    if (outIdx < leftOut.length) {
      leftOut[outIdx] += currentVal * leftGain * fadeOut;
      rightOut[outIdx] += currentVal * rightGain * fadeOut;
    }
  }
}

/**
 * Acoustic Grand Piano Note Synthesis (8 Partials with Real Piano String Inharmonicity + Soundboard Warmth)
 */
function synthesizeGrandPianoNote(
  leftOut: Float32Array,
  rightOut: Float32Array,
  sampleRate: number,
  startSec: number,
  freqHz: number,
  durationSec: number,
  amplitude: number,
  pan = 0.0
): void {
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const totalSamples = Math.min(
    Math.floor(durationSec * sampleRate),
    leftOut.length - startIdx
  );
  if (totalSamples <= 0) return;

  // Real grand piano harmonic weights (warm fundamental + singing 2nd/3rd harmonics + soft upper partials)
  const harmonicWeights = [1.0, 0.52, 0.28, 0.14, 0.08, 0.04, 0.02, 0.01];
  const inharmonicityB = 0.00018;

  const leftGain = amplitude * Math.cos(((pan + 1) * Math.PI) / 4);
  const rightGain = amplitude * Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    // Fast felt-hammer attack (12ms) + natural two-stage piano soundboard decay
    const attack = t < 0.012 ? t / 0.012 : 1.0;
    const decay =
      0.68 * Math.exp(-t * 2.1) + 0.32 * Math.exp(-t * (0.75 / durationSec));
    const env = attack * decay;

    let sample = 0;
    for (let h = 0; h < harmonicWeights.length; h++) {
      const n = h + 1;
      const partialFreq =
        freqHz * n * Math.sqrt(1 + inharmonicityB * n * n);
      if (partialFreq > sampleRate * 0.42) break;
      // Higher harmonics decay faster like a real acoustic piano
      const partialDecay = Math.exp(-t * (n - 1) * 1.15);
      sample +=
        harmonicWeights[h] *
        partialDecay *
        Math.sin(2 * Math.PI * partialFreq * t);
    }

    const outIdx = startIdx + i;
    if (outIdx < leftOut.length) {
      leftOut[outIdx] += sample * env * leftGain;
      rightOut[outIdx] += sample * env * rightGain;
    }
  }
}

/**
 * Warm Symphonic Strings Section Pad (Violins + Violas + Cello with Natural Bowing & 5.2Hz Vibrato)
 */
function synthesizeSymphonicStringsChord(
  leftOut: Float32Array,
  rightOut: Float32Array,
  sampleRate: number,
  startSec: number,
  rootFreqHz: number,
  durationSec: number,
  amplitude: number,
  isMinor = false
): void {
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const totalSamples = Math.min(
    Math.floor(durationSec * sampleRate),
    leftOut.length - startIdx
  );
  if (totalSamples <= 0) return;

  // Root Cello, Fifth Viola, Tenth Violin I, Octave Violin II
  const thirdRatio = isMinor ? 1.2 : 1.25;
  const voices = [
    { freq: rootFreqHz, gain: 0.42, pan: -0.25, detune: 0.998 },
    { freq: rootFreqHz * 1.5, gain: 0.3, pan: 0.25, detune: 1.002 },
    { freq: rootFreqHz * 2.0, gain: 0.26, pan: -0.45, detune: 0.997 },
    { freq: rootFreqHz * 2.0 * thirdRatio, gain: 0.22, pan: 0.45, detune: 1.003 },
  ];

  for (const v of voices) {
    const lGain = amplitude * v.gain * Math.cos(((v.pan + 1) * Math.PI) / 4);
    const rGain = amplitude * v.gain * Math.sin(((v.pan + 1) * Math.PI) / 4);
    let phase1 = Math.random() * Math.PI * 2;
    let phase2 = Math.random() * Math.PI * 2;

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      // Smooth orchestral bow attack & release
      const attackSec = Math.min(0.45, durationSec * 0.28);
      const releaseSec = Math.min(0.65, durationSec * 0.32);
      let env = 1.0;
      if (t < attackSec) {
        env = 0.5 * (1 - Math.cos((Math.PI * t) / attackSec));
      } else if (t > durationSec - releaseSec) {
        const rem = Math.max(0, durationSec - t);
        env = 0.5 * (1 - Math.cos((Math.PI * rem) / releaseSec));
      }

      // Expressive violin/cello vibrato (5.2 Hz)
      const vibrato = 1 + 0.0028 * Math.sin(2 * Math.PI * 5.2 * t);
      const instFreq1 = v.freq * v.detune * vibrato;
      const instFreq2 = v.freq * (2 - v.detune) * vibrato;

      phase1 += (2 * Math.PI * instFreq1) / sampleRate;
      phase2 += (2 * Math.PI * instFreq2) / sampleRate;

      // Warm bowed string waveform (fundamental + soft 2nd & 3rd overtones)
      const wave =
        0.65 * Math.sin(phase1) +
        0.24 * Math.sin(phase2 * 2) +
        0.11 * Math.sin(phase1 * 3);

      const outIdx = startIdx + i;
      if (outIdx < leftOut.length) {
        leftOut[outIdx] += wave * env * lGain;
        rightOut[outIdx] += wave * env * rGain;
      }
    }
  }
}

/**
 * Applies warm Stereo Concert Hall Reverb (Schroeder/Moorer multi-tap reflections)
 * so acoustic piano, nylon guitar, harp, and strings blend like a real Pixar soundtrack.
 */
function applyConcertHallReverbInPlace(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  wetLevel = 0.26
): void {
  const tapsMs = [29, 43, 61, 89, 127, 173, 229, 307];
  const tapGains = [0.34, 0.28, 0.23, 0.19, 0.15, 0.11, 0.08, 0.05];
  const copyL = new Float32Array(left);
  const copyR = new Float32Array(right);

  for (let t = 0; t < tapsMs.length; t++) {
    const delaySamples = Math.floor((tapsMs[t] / 1000) * sampleRate);
    const g = tapGains[t] * wetLevel;
    const swapStereo = t % 2 === 1;
    for (let i = delaySamples; i < left.length; i++) {
      left[i] += (swapStereo ? copyR[i - delaySamples] : copyL[i - delaySamples]) * g;
      right[i] += (swapStereo ? copyL[i - delaySamples] : copyR[i - delaySamples]) * g;
    }
  }
}

/**
 * Generates a complete, studio-mastered Real Acoustic Soundtrack Buffer (Grand Piano +
 * Plucked Nylon Guitar/Harp + Bowed Symphonic Strings + Concert Hall Stereo Reverb).
 */
export function buildRealAcousticStudioSoundtrackBuffer(
  audioCtx: BaseAudioContext,
  theme: MusicThemeDefinition,
  durationSec = 24,
  moodOverride?: MusicMoodType
): AudioBuffer {
  const sampleRate = audioCtx.sampleRate || 44100;
  const cacheKey = `acoustic_v2::${theme.id}::${moodOverride || "default"}::${sampleRate}`;
  const cached = decodedMusicBufferCache.get(cacheKey);
  if (cached) return cached;

  const totalFrames = Math.ceil(durationSec * sampleRate);
  const buffer = audioCtx.createBuffer(2, totalFrames, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const stepSec = Math.max(0.28, ((theme.frameStep || 12) * 33) / 1000);
  const totalSteps = Math.ceil(durationSec / stepSec);

  const useGuitarFocus =
    moodOverride === "real_guitar_mp3" ||
    theme.id === "celestial_harp" ||
    theme.id === "eden_garden" ||
    theme.id === "shepherd_flute";
  const usePianoFocus =
    moodOverride === "real_piano_mp3" ||
    moodOverride === "real_lullaby_mp3" ||
    theme.id === "jesus_piano" ||
    theme.id === "gentle_lullaby";

  for (let step = 0; step < totalSteps; step++) {
    const startSec = step * stepSec;
    const noteFreq = theme.notes[step % theme.notes.length];
    const pan = ((step % 5) - 2) * 0.18;

    // 1. Lead Acoustic Instrument (Grand Piano + Karplus-Strong Plucked Guitar/Harp)
    if (useGuitarFocus) {
      synthesizeKarplusStrongStringNote(
        left,
        right,
        sampleRate,
        startSec,
        noteFreq,
        stepSec * 2.4,
        0.16,
        0.995,
        0.58,
        pan
      );
      if (step % 2 === 0) {
        synthesizeGrandPianoNote(
          left,
          right,
          sampleRate,
          startSec,
          noteFreq * 0.5,
          stepSec * 2.6,
          0.085,
          -pan
        );
      }
    } else if (usePianoFocus) {
      synthesizeGrandPianoNote(
        left,
        right,
        sampleRate,
        startSec,
        noteFreq,
        stepSec * 2.8,
        0.145,
        pan
      );
      if (step % 2 === 1) {
        synthesizeKarplusStrongStringNote(
          left,
          right,
          sampleRate,
          startSec,
          noteFreq,
          stepSec * 2.1,
          0.09,
          0.994,
          0.5,
          -pan
        );
      }
    } else {
      // Full Pixar / Disney Symphonic Orchestra blend (Piano + Harp + Strings)
      synthesizeGrandPianoNote(
        left,
        right,
        sampleRate,
        startSec,
        noteFreq,
        stepSec * 2.5,
        0.125,
        pan
      );
      synthesizeKarplusStrongStringNote(
        left,
        right,
        sampleRate,
        startSec + 0.015,
        noteFreq,
        stepSec * 2.2,
        0.11,
        0.994,
        0.54,
        -pan
      );
    }

    // 2. Warm Bowed Symphonic Strings & Plucked Acoustic Bass every 4 beats
    if (step % 4 === 0 && theme.bassNotes.length > 0) {
      const bassIdx = Math.floor(step / 4) % theme.bassNotes.length;
      const bassFreq = theme.bassNotes[bassIdx];
      const chordDur = stepSec * 4.2;

      synthesizeSymphonicStringsChord(
        left,
        right,
        sampleRate,
        startSec,
        bassFreq,
        chordDur,
        0.13,
        theme.id === "ancient_desert"
      );

      // Acoustic Upright / Plucked Bass foundation
      synthesizeKarplusStrongStringNote(
        left,
        right,
        sampleRate,
        startSec,
        bassFreq,
        chordDur * 0.9,
        0.13,
        0.996,
        0.38,
        0.0
      );
    }
  }

  // Apply lush Concert Hall Stereo Reverb
  applyConcertHallReverbInPlace(left, right, sampleRate, 0.28);

  setCachedMusicBuffer(cacheKey, buffer);
  return buffer;
}

/**
 * Resolves the best real AudioBuffer for the project:
 * 1. If the user uploaded a custom MP3/WAV (`customBgMusicUrl`), decodes and returns it.
 * 2. If the user picked one of the built-in Real MP3 Studio tracks, fetches `/api/youstory/real-music/:id` (or falls back to the Concert Hall Acoustic Studio engine).
 * 3. Otherwise builds the Concert Hall Acoustic Studio Orchestra buffer (Grand Piano + Plucked Guitar/Harp + Bowed Strings).
 */
export async function resolveRealSoundtrackAudioBuffer(
  audioCtx: BaseAudioContext,
  mood: MusicMoodType,
  theme: MusicThemeDefinition | null,
  customBgMusicUrl?: string
): Promise<AudioBuffer | null> {
  if (mood === "none") return null;

  // 1. Custom uploaded MP3/WAV track takes priority when present and selected (or when customUrl is set)
  if (
    customBgMusicUrl &&
    (mood === "custom_uploaded_mp3" || customBgMusicUrl.length > 0)
  ) {
    const customBuf = await decodeRealMusicUrlToBuffer(
      customBgMusicUrl,
      audioCtx.sampleRate || 44100
    );
    if (customBuf) return customBuf;
  }

  // 2. Built-in Real Instrumental MP3/OGG stream via server proxy (if selected)
  if (
    mood === "real_orchestra_mp3" ||
    mood === "real_piano_mp3" ||
    mood === "real_guitar_mp3" ||
    mood === "real_lullaby_mp3" ||
    mood === "real_adventure_mp3"
  ) {
    const remoteBuf = await decodeRealMusicUrlToBuffer(
      `/api/youstory/real-music/${mood}`,
      audioCtx.sampleRate || 44100
    );
    if (remoteBuf) return remoteBuf;
  }

  if (!theme) return null;

  // 3. Concert Hall Acoustic Studio Orchestra Buffer (Real Physical Modeling Piano + Nylon Guitar + Harp + Bowed Strings)
  return buildRealAcousticStudioSoundtrackBuffer(audioCtx, theme, 24, mood);
}

/**
 * Schedules a continuous looped Real Music AudioBuffer across the entire movie timeline
 * inside OfflineAudioContext with smooth Studio Auto-Ducking when characters speak.
 */
export function scheduleRealSoundtrackInOfflineContext(
  offlineCtx: OfflineAudioContext,
  soundtrackBuffer: AudioBuffer,
  takeTimeline: Array<{
    startSec: number;
    durationSec: number;
  }>,
  totalMovieSec: number,
  autoDuckEnabled = true,
  musicVolumeMultiplier = 1.0
): void {
  if (!soundtrackBuffer || totalMovieSec <= 0) return;

  const musicSrc = offlineCtx.createBufferSource();
  musicSrc.buffer = soundtrackBuffer;
  musicSrc.loop = true;

  const musicGain = offlineCtx.createGain();
  const baseVol = Math.max(0.05, Math.min(2.0, musicVolumeMultiplier));
  const fullGain = 0.34 * baseVol;
  const duckedGain = autoDuckEnabled ? 0.14 * baseVol : fullGain;

  musicGain.gain.setValueAtTime(0.001, 0);
  musicGain.gain.linearRampToValueAtTime(fullGain, 0.25);

  for (const seg of takeTimeline) {
    const segStart = seg.startSec;
    const segEnd = seg.startSec + seg.durationSec;

    if (autoDuckEnabled) {
      // Gently swell during the first 0.25s transition, duck smoothly during speech, and swell at the end of the take
      musicGain.gain.setValueAtTime(fullGain, Math.max(0, segStart));
      musicGain.gain.linearRampToValueAtTime(
        duckedGain,
        Math.min(segEnd, segStart + 0.32)
      );
      musicGain.gain.setValueAtTime(
        duckedGain,
        Math.max(segStart + 0.35, segEnd - 0.38)
      );
      musicGain.gain.linearRampToValueAtTime(fullGain, segEnd);
    }
  }

  // Smooth fade-out at the end of the movie
  const fadeOutStart = Math.max(0, totalMovieSec - 0.65);
  musicGain.gain.setValueAtTime(duckedGain, fadeOutStart);
  musicGain.gain.linearRampToValueAtTime(0.0001, totalMovieSec + 0.2);

  musicSrc.connect(musicGain);
  musicGain.connect(offlineCtx.destination);
  musicSrc.start(0);
  musicSrc.stop(totalMovieSec + 0.25);
}
