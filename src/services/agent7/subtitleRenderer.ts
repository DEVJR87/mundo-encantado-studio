import { FlowTake, SubtitleStyleType } from "../../data/initialProjects";

export interface SubtitleStyleOption {
  id: SubtitleStyleType;
  label: string;
}

export const SUBTITLE_STYLE_OPTIONS: SubtitleStyleOption[] = [
  {
    id: "retention_pop",
    label: "🔥 Badge Pop Dourado (Caixa Preta + Borda Ouro + MAIÚSCULAS)",
  },
  {
    id: "big_kids",
    label: "🎈 Badge Infantil Gigante (Caixa Preta + Letras Grandes + Emojis)",
  },
  {
    id: "neon_sky_badge",
    label: "💎 Badge Neon Celeste (Caixa Azul-Noite + Borda Ciano Brilhante)",
  },
  {
    id: "emerald_kids_badge",
    label: "🌿 Badge Esmeralda Kids (Caixa Verde + Destaque Dourado/Esmeralda)",
  },
  {
    id: "parchment_gold",
    label: "📜 Badge Pergaminho Bíblico (Fundo Âmbar Escuro + Borda Ouro)",
  },
  {
    id: "shorts_impact_3d",
    label: "⚡ Shorts Impacto 3D (Letras Gigantes Soltas c/ Contorno Preto)",
  },
  {
    id: "karaoke_gold",
    label: "✨ Karaokê Dourado (2 Linhas + Barra de Progresso)",
  },
  {
    id: "cinema_clean",
    label: "🎬 Cinema Limpo (Legenda Clássica de Filme)",
  },
  {
    id: "none",
    label: "🚫 Sem Legendas (100% Vídeo Limpo)",
  },
];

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
  jumentinha: { color: "#FBBF24", emoji: "🐴" },
  pipoca: { color: "#FBBF24", emoji: "🍿" },
  vlog: { color: "#38BDF8", emoji: "📹" },
  amiguinhos: { color: "#FBBF24", emoji: "👋" },
};

export interface BadgeVisualPalette {
  boxBg: string;
  boxBorder: string;
  activeColor: string;
  inactiveColor: string;
  uppercase: boolean;
  chunkSize: number;
  hasBox: boolean;
}

export function getSubtitleBadgePalette(
  style: SubtitleStyleType
): BadgeVisualPalette {
  switch (style) {
    case "big_kids":
      return {
        boxBg: "rgba(9, 13, 22, 0.90)",
        boxBorder: "rgba(251, 191, 36, 0.78)",
        activeColor: "#FBBF24",
        inactiveColor: "#FFFFFF",
        uppercase: true,
        chunkSize: 3,
        hasBox: true,
      };
    case "neon_sky_badge":
      return {
        boxBg: "rgba(8, 20, 38, 0.90)",
        boxBorder: "rgba(56, 189, 248, 0.85)",
        activeColor: "#38BDF8",
        inactiveColor: "#F8FAFC",
        uppercase: true,
        chunkSize: 4,
        hasBox: true,
      };
    case "emerald_kids_badge":
      return {
        boxBg: "rgba(6, 28, 22, 0.90)",
        boxBorder: "rgba(52, 211, 153, 0.82)",
        activeColor: "#34D399",
        inactiveColor: "#FFFFFF",
        uppercase: true,
        chunkSize: 4,
        hasBox: true,
      };
    case "parchment_gold":
      return {
        boxBg: "rgba(28, 19, 8, 0.92)",
        boxBorder: "rgba(245, 158, 11, 0.85)",
        activeColor: "#FDE047",
        inactiveColor: "#FEF3C7",
        uppercase: true,
        chunkSize: 4,
        hasBox: true,
      };
    case "shorts_impact_3d":
      return {
        boxBg: "transparent",
        boxBorder: "transparent",
        activeColor: "#FACC15",
        inactiveColor: "#FFFFFF",
        uppercase: true,
        chunkSize: 3,
        hasBox: false,
      };
    case "retention_pop":
    default:
      return {
        boxBg: "rgba(9, 13, 22, 0.88)",
        boxBorder: "rgba(251, 191, 36, 0.72)",
        activeColor: "#FBBF24",
        inactiveColor: "#FFFFFF",
        uppercase: true,
        chunkSize: 4,
        hasBox: true,
      };
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

// High-Retention Animated Subtitles on <canvas> — 100% Visually Identical to the Bottom Monitor Preview!
export function drawHighRetentionSubtitles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressRatio: number,
  take: FlowTake,
  subtitleStyle: SubtitleStyleType
): void {
  if (!subtitleStyle || subtitleStyle === "none") return;

  const words = take.fala_ptbr.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const activeWordIndex = Math.min(
    words.length - 1,
    Math.floor(progressRatio * words.length)
  );

  // Badge / Chunk Modes (retention_pop, big_kids, neon_sky_badge, emerald_kids_badge, parchment_gold, shorts_impact_3d)
  if (subtitleStyle !== "karaoke_gold" && subtitleStyle !== "cinema_clean") {
    const palette = getSubtitleBadgePalette(subtitleStyle);
    const chunkSize = palette.chunkSize;
    const chunkStart = Math.floor(activeWordIndex / chunkSize) * chunkSize;
    const rawChunkWords = words.slice(chunkStart, chunkStart + chunkSize);
    const displayWords = rawChunkWords.map((w, i) => {
      const text = palette.uppercase ? w.toUpperCase() : w;
      const globalIdx = chunkStart + i;
      const isCurrent = globalIdx === activeWordIndex;
      const cleanKey = w
        .toLowerCase()
        .replace(/[^a-záàâãéêíóôõúç]/g, "");
      const emo = EMOTION_KEYWORDS[cleanKey];
      return {
        text: isCurrent && emo?.emoji ? `${text} ${emo.emoji}` : text,
        isCurrent,
        emo,
      };
    });

    const baseFontSize =
      subtitleStyle === "big_kids" || subtitleStyle === "shorts_impact_3d"
        ? width < 800
          ? 36
          : 44
        : width < 800
        ? 30
        : 36;

    ctx.save();
    ctx.font = `900 ${baseFontSize}px 'Plus Jakarta Sans', sans-serif`;
    ctx.textBaseline = "middle";

    const wordWidths = displayWords.map((dw) => ctx.measureText(dw.text).width);
    const spaceWidth = Math.max(
      baseFontSize * 0.44,
      ctx.measureText(" ").width * 2.15
    );
    const totalChunkWidth =
      wordWidths.reduce((a, b) => a + b, 0) +
      spaceWidth * Math.max(0, displayWords.length - 1);

    const centerY = height - (width < 800 ? 130 : 96);

    // Draw the exact dark rounded badge box with golden/neon border (GPU-fast solid shadow, zero CPU shadowBlur!)
    if (palette.hasBox) {
      const padX = width < 800 ? 30 : 38;
      const padY = width < 800 ? 18 : 22;
      const boxW = Math.min(width - 36, totalChunkWidth + padX * 2);
      const boxH = baseFontSize + padY * 2;
      const boxX = (width - boxW) / 2;
      const boxY = centerY - boxH / 2;

      ctx.save();
      drawRoundedRectPath(ctx, boxX, boxY + 5, boxW, boxH, 20);
      ctx.fillStyle = "rgba(2, 6, 23, 0.58)";
      ctx.fill();

      drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 20);
      ctx.fillStyle = palette.boxBg;
      ctx.fill();

      ctx.lineWidth = 2.6;
      ctx.strokeStyle = palette.boxBorder;
      ctx.stroke();
      ctx.restore();
    }

    let cursorX = (width - totalChunkWidth) / 2;

    displayWords.forEach((dw, idxInChunk) => {
      const wWidth = wordWidths[idxInChunk];
      const wordCenterX = cursorX + wWidth / 2;

      ctx.save();
      const popScale = dw.isCurrent ? 1.07 : 1.0;
      ctx.translate(wordCenterX, centerY);
      ctx.scale(popScale, popScale);
      ctx.font = `900 ${baseFontSize}px 'Plus Jakarta Sans', sans-serif`;
      ctx.textAlign = "center";

      if (!palette.hasBox) {
        ctx.strokeStyle = "rgba(2, 6, 23, 0.98)";
        ctx.lineWidth = 8;
        ctx.lineJoin = "round";
        ctx.strokeText(dw.text, 0, 0);
      } else {
        ctx.fillStyle = "rgba(2, 6, 23, 0.92)";
        ctx.fillText(dw.text, 0, 2.5);
      }

      ctx.fillStyle = dw.isCurrent
        ? dw.emo?.color || palette.activeColor
        : palette.inactiveColor;
      ctx.fillText(dw.text, 0, 0);
      ctx.restore();

      cursorX += wWidth + spaceWidth;
    });

    ctx.restore();
    return;
  }

  // Modes "karaoke_gold" and "cinema_clean" (Centered 2-line layout inside a sleek dark pill box)
  const fontSize = width < 800 ? 26 : 30;
  ctx.save();
  ctx.font = `800 ${fontSize}px 'Plus Jakarta Sans', sans-serif`;
  ctx.textBaseline = "alphabetic";
  const maxWidth = width - 110;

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

  const activeLineIdx = lines.findIndex((ln) =>
    ln.some((tok) => tok.globalIdx === activeWordIndex)
  );
  const startLine = Math.max(0, activeLineIdx > 0 ? activeLineIdx - 1 : 0);
  const visibleLines = lines.slice(startLine, startLine + 2);

  const lineHeight = 38;
  const boxH = visibleLines.length * lineHeight + 28;
  const boxW = Math.min(width - 64, maxWidth + 48);
  const boxX = (width - boxW) / 2;
  const startY = height - (visibleLines.length === 1 ? 66 : 94);
  const boxY = startY - fontSize - 10;

  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 18);
  ctx.fillStyle = "rgba(9, 13, 22, 0.86)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle =
    subtitleStyle === "karaoke_gold"
      ? "rgba(251, 191, 36, 0.65)"
      : "rgba(255, 255, 255, 0.22)";
  ctx.stroke();

  visibleLines.forEach((lineTokens, lineOffset) => {
    const lineStr = lineTokens.map((t) => t.word).join(" ");
    const totalLineWidth = ctx.measureText(lineStr).width;
    let xCursor = (width - totalLineWidth) / 2;
    const yPos = startY + lineOffset * lineHeight;

    lineTokens.forEach((token) => {
      const wordWithSpace = token.word + " ";
      const wordW = ctx.measureText(wordWithSpace).width;

      ctx.strokeStyle = "rgba(2, 6, 23, 0.95)";
      ctx.lineWidth = 5;
      ctx.lineJoin = "round";
      ctx.strokeText(token.word, xCursor, yPos);

      if (subtitleStyle === "karaoke_gold") {
        if (token.globalIdx === activeWordIndex) {
          ctx.fillStyle = "#FACC15";
        } else if (token.globalIdx < activeWordIndex) {
          ctx.fillStyle = "#FDE68A";
        } else {
          ctx.fillStyle = "#F8FAFC";
        }
      } else {
        ctx.fillStyle =
          token.globalIdx === activeWordIndex ? "#38BDF8" : "#F8FAFC";
      }

      ctx.fillText(token.word, xCursor, yPos);
      xCursor += wordW;
    });
  });

  if (subtitleStyle === "karaoke_gold") {
    const barW = Math.min(280, boxW - 40);
    const barX = (width - barW) / 2;
    const barY = boxY + boxH - 8;
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(barX, barY, barW, 4);
    ctx.fillStyle = "#FBBF24";
    ctx.fillRect(barX, barY, barW * progressRatio, 4);
  }
  ctx.restore();
}
