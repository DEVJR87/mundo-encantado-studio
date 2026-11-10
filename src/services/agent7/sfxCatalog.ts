import { FlowTake, TransitionStyleType } from "../../data/initialProjects";

// Synthesizes Realistic Transition Sound Effects (Page Turn Paper Rustle, Digital Glitch, Magic Whoosh, Cartoon Iris Pop, Wand Chime) 1:1 with Visual Transition Style
export function triggerTransitionSFX(
  audioCtx: BaseAudioContext,
  destNode: AudioNode,
  transitionStyle: TransitionStyleType = "page_turn",
  startTimeSec?: number
): void {
  const now =
    typeof startTimeSec === "number" ? startTimeSec : audioCtx.currentTime;

  try {
    if (transitionStyle === "smooth_fade") {
      return;
    }

    if (transitionStyle === "page_turn") {
      // 1. Authentic Paper Page-Turn Rustle (Shaped Noise Buffer + Sweeping Bandpass Filter)
      const durationSec = 0.28;
      const sampleRate = audioCtx.sampleRate;
      const frameCount = Math.floor(sampleRate * durationSec);
      const noiseBuf = audioCtx.createBuffer(1, frameCount, sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        const progress = i / frameCount;
        // Crisp paper friction envelope: quick rise, double rustle peak, smooth decay
        const env =
          Math.sin(progress * Math.PI) *
          (0.75 + 0.25 * Math.sin(progress * Math.PI * 6));
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const noiseSource = audioCtx.createBufferSource();
      noiseSource.buffer = noiseBuf;

      const bandpass = audioCtx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.Q.setValueAtTime(2.2, now);
      bandpass.frequency.setValueAtTime(950, now);
      bandpass.frequency.exponentialRampToValueAtTime(2800, now + 0.14);
      bandpass.frequency.exponentialRampToValueAtTime(1150, now + durationSec);

      const rustleGain = audioCtx.createGain();
      rustleGain.gain.setValueAtTime(0.01, now);
      rustleGain.gain.linearRampToValueAtTime(0.34, now + 0.06);
      rustleGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      noiseSource.connect(bandpass);
      bandpass.connect(rustleGain);
      rustleGain.connect(destNode);
      noiseSource.start(now);
      noiseSource.stop(now + durationSec);

      // 2. Subtle Warm Storybook Spine Thump
      const thumpOsc = audioCtx.createOscillator();
      const thumpGain = audioCtx.createGain();
      thumpOsc.type = "sine";
      thumpOsc.frequency.setValueAtTime(150, now + 0.02);
      thumpOsc.frequency.exponentialRampToValueAtTime(65, now + 0.14);
      thumpGain.gain.setValueAtTime(0.14, now + 0.02);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      thumpOsc.connect(thumpGain);
      thumpGain.connect(destNode);
      thumpOsc.start(now + 0.02);
      thumpOsc.stop(now + 0.16);
      return;
    }

    if (transitionStyle === "glitch_flash") {
      // Digital Shorts Glitch Stutter + Cyber Flash Zap
      const glitchSteps = [480, 1680, 260, 1920, 340, 1240];
      glitchSteps.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = idx % 2 === 0 ? "sawtooth" : "square";
        const tStart = now + idx * 0.028;
        osc.frequency.setValueAtTime(freq, tStart);
        gain.gain.setValueAtTime(0.12, tStart);
        gain.gain.exponentialRampToValueAtTime(0.002, tStart + 0.026);
        osc.connect(gain);
        gain.connect(destNode);
        osc.start(tStart);
        osc.stop(tStart + 0.028);
      });

      // Short Static Burst
      const burstLen = Math.floor(audioCtx.sampleRate * 0.14);
      const burstBuf = audioCtx.createBuffer(1, burstLen, audioCtx.sampleRate);
      const bData = burstBuf.getChannelData(0);
      for (let i = 0; i < burstLen; i++) {
        bData[i] = (Math.random() * 2 - 1) * 0.5;
      }
      const burstSrc = audioCtx.createBufferSource();
      burstSrc.buffer = burstBuf;
      const hp = audioCtx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(1800, now);
      const bGain = audioCtx.createGain();
      bGain.gain.setValueAtTime(0.16, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      burstSrc.connect(hp);
      hp.connect(bGain);
      bGain.connect(destNode);
      burstSrc.start(now);
      burstSrc.stop(now + 0.14);
      return;
    }

    if (transitionStyle === "starlight_curtain" || transitionStyle === "zoom_punch") {
      // Cinematic Air Whoosh Sweep + Shimmer
      const dur = 0.26;
      const len = Math.floor(audioCtx.sampleRate * dur);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      }
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.setValueAtTime(1.8, now);
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(1750, now + dur * 0.5);
      filter.frequency.exponentialRampToValueAtTime(380, now + dur);

      const whooshGain = audioCtx.createGain();
      whooshGain.gain.setValueAtTime(0.01, now);
      whooshGain.gain.linearRampToValueAtTime(0.28, now + dur * 0.45);
      whooshGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(whooshGain);
      whooshGain.connect(destNode);
      src.start(now);
      src.stop(now + dur);

      if (transitionStyle === "starlight_curtain") {
        const starNotes = [1046.5, 1318.5, 1567.98];
        starNotes.forEach((f, idx) => {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = "sine";
          const t = now + 0.04 + idx * 0.045;
          osc.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.11, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
          osc.connect(g);
          g.connect(destNode);
          osc.start(t);
          osc.stop(t + 0.24);
        });
      }
      return;
    }

    if (transitionStyle === "circle_iris") {
      // Playful Cartoon Iris Slide + Pop
      const slideOsc = audioCtx.createOscillator();
      const slideGain = audioCtx.createGain();
      slideOsc.type = "triangle";
      slideOsc.frequency.setValueAtTime(860, now);
      slideOsc.frequency.exponentialRampToValueAtTime(340, now + 0.16);
      slideGain.gain.setValueAtTime(0.18, now);
      slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      slideOsc.connect(slideGain);
      slideGain.connect(destNode);
      slideOsc.start(now);
      slideOsc.stop(now + 0.19);

      const popOsc = audioCtx.createOscillator();
      const popGain = audioCtx.createGain();
      popOsc.type = "sine";
      popOsc.frequency.setValueAtTime(420, now + 0.15);
      popOsc.frequency.exponentialRampToValueAtTime(780, now + 0.23);
      popGain.gain.setValueAtTime(0.2, now + 0.15);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      popOsc.connect(popGain);
      popGain.connect(destNode);
      popOsc.start(now + 0.15);
      popOsc.stop(now + 0.26);
      return;
    }

    // Default ("magic_flash" | "celestial_glow_fade"): Sparkling Wand Crystal Chime
    const chimeNotes = [1046.5, 1318.5, 1567.98, 2093.0];
    chimeNotes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
      osc.connect(gain);
      gain.connect(destNode);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  } catch {
    // Ignore audio context scheduling errors gracefully
  }
}

let previewSfxCtx: AudioContext | null = null;

// Instant 1-Click Live Preview for the user to listen to the selected Transition Sound Effect in Agent 7
export function playLiveTransitionSfxSample(
  transitionStyle: TransitionStyleType
): void {
  try {
    if (previewSfxCtx) {
      previewSfxCtx.close().catch(() => {});
    }
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    previewSfxCtx = new AudioCtx();
    triggerTransitionSFX(
      previewSfxCtx,
      previewSfxCtx.destination,
      transitionStyle
    );
  } catch {}
}

// Synthesizes Clear, Audible Context-Aware Magical Sound Effects + Transition SFX across ALL takes
export function triggerContextualTakeSFX(
  audioCtx: BaseAudioContext,
  destNode: AudioNode,
  _take: FlowTake,
  takeIdx: number,
  totalTakes: number,
  _variationSeed = 1,
  transitionStyle: TransitionStyleType = "page_turn",
  startTimeSec?: number
): void {
  const now =
    typeof startTimeSec === "number" ? startTimeSec : audioCtx.currentTime;

  try {
    // 1. TAKE 01 (Opening Hook): Bright Rising Magical Harp Glissando
    if (takeIdx === 0) {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.055);
        gain.gain.setValueAtTime(0.001, now + i * 0.055);
        gain.gain.linearRampToValueAtTime(0.18, now + i * 0.055 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.055 + 0.34);
        osc.connect(gain);
        gain.connect(destNode);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.36);
      });
      return;
    }

    // 2. EVERY TAKE CHANGE (Take 02 .. Final Take): Play the synchronized Transition SFX (Page Turn, Glitch, Whoosh, Iris, etc.)
    triggerTransitionSFX(audioCtx, destNode, transitionStyle, now);

    // 3. FINAL TAKE (Closing CTA + 3D Subscribe/Like Buttons): Also add Celebratory Golden Bell Chime
    if (takeIdx === totalTakes - 1) {
      const bellNotes = [1046.5, 1318.5, 1567.98];
      bellNotes.forEach((freq, idx) => {
        const bellOsc = audioCtx.createOscillator();
        const bellGain = audioCtx.createGain();
        bellOsc.type = "sine";
        const tStart = now + 0.22 + idx * 0.08;
        bellOsc.frequency.setValueAtTime(freq, tStart);
        bellGain.gain.setValueAtTime(0.18, tStart);
        bellGain.gain.exponentialRampToValueAtTime(0.0008, tStart + 0.55);
        bellOsc.connect(bellGain);
        bellGain.connect(destNode);
        bellOsc.start(tStart);
        bellOsc.stop(tStart + 0.58);
      });
    }
  } catch {
    // Ignore audio context scheduling errors gracefully
  }
}
