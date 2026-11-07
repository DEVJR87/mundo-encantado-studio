import { FlowTake } from "../../data/initialProjects";

// Synthesizes Clear, Audible Context-Aware Magical Sound Effects across ALL takes (Opening Hook, Miracle/Heroic/Water middle takes, Closing CTA Bell)
export function triggerContextualTakeSFX(
  audioCtx: AudioContext,
  destNode: AudioNode,
  take: FlowTake,
  takeIdx: number,
  totalTakes: number,
  variationSeed = 1
): void {
  const now = audioCtx.currentTime;
  const textLower = `${take.fala_ptbr} ${take.prompt_veo_en}`.toLowerCase();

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

    // 2. FINAL TAKE (Closing CTA + 3D Subscribe/Like Buttons): Celebratory Golden Bell Chime + Pop
    if (takeIdx === totalTakes - 1) {
      const popOsc = audioCtx.createOscillator();
      const popGain = audioCtx.createGain();
      popOsc.type = "triangle";
      popOsc.frequency.setValueAtTime(320, now + 0.05);
      popOsc.frequency.exponentialRampToValueAtTime(760, now + 0.16);
      popGain.gain.setValueAtTime(0.22, now + 0.05);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      popOsc.connect(popGain);
      popGain.connect(destNode);
      popOsc.start(now + 0.05);
      popOsc.stop(now + 0.26);

      const bellNotes = [1046.5, 1318.5, 1567.98];
      bellNotes.forEach((freq, idx) => {
        const bellOsc = audioCtx.createOscillator();
        const bellGain = audioCtx.createGain();
        bellOsc.type = "sine";
        const tStart = now + 0.26 + idx * 0.09;
        bellOsc.frequency.setValueAtTime(freq, tStart);
        bellGain.gain.setValueAtTime(0.2, tStart);
        bellGain.gain.exponentialRampToValueAtTime(0.0008, tStart + 0.65);
        bellOsc.connect(bellGain);
        bellGain.connect(destNode);
        bellOsc.start(tStart);
        bellOsc.stop(tStart + 0.68);
      });
      return;
    }

    // 3. MIDDLE TAKES: Context-Aware Sound Design based on scene words
    if (
      textLower.includes("milagre") ||
      textLower.includes("jesus") ||
      textLower.includes("brilh") ||
      textLower.includes("luz") ||
      textLower.includes("anjo") ||
      textLower.includes("céu")
    ) {
      const chord = [659.25, 880.0, 1046.5, 1318.5];
      chord.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        const t = now + i * 0.06;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.5);
        osc.connect(gain);
        gain.connect(destNode);
        osc.start(t);
        osc.stop(t + 0.52);
      });
    } else if (
      textLower.includes("força") ||
      textLower.includes("forte") ||
      textLower.includes("gigante") ||
      textLower.includes("venceu") ||
      textLower.includes("coragem") ||
      textLower.includes("herói") ||
      textLower.includes("trombeta")
    ) {
      const fanfare = [392.0, 523.25, 659.25];
      fanfare.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "triangle";
        const t = now + i * 0.07;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        osc.connect(gain);
        gain.connect(destNode);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    } else if (
      textLower.includes("água") ||
      textLower.includes("mar") ||
      textLower.includes("peixe") ||
      textLower.includes("chuva") ||
      textLower.includes("arca")
    ) {
      const waveNotes = [392.0, 493.88, 587.33, 783.99];
      waveNotes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        const t = now + i * 0.065;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        osc.connect(gain);
        gain.connect(destNode);
        osc.start(t);
        osc.stop(t + 0.42);
      });
    } else {
      const baseFreq =
        (takeIdx + variationSeed) % 2 === 0 ? 587.33 : 659.25;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.18);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(destNode);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  } catch {
    // Ignore audio context scheduling errors gracefully
  }
}
