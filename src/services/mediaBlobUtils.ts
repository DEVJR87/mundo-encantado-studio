import { FlowTake } from "../data/initialProjects";
import { trackApiResponseCost } from "./creditBalanceTracker";

// Converts a recorded WebM Blob into a persistent data:video/webm;base64,... URL so IndexedDB keeps the final compiled movie across page reloads
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Falha ao converter vídeo para Data URL."));
      }
    };
    reader.onerror = () =>
      reject(reader.error || new Error("Erro de leitura do Blob."));
    reader.readAsDataURL(blob);
  });
}

// Loads an HTMLImageElement safely with CORS and timeout protection
export function loadImageElementSafe(
  src?: string | null
): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

// Determines whether a take with a Veo MP4 clip should use its native lip-sync speech instead of a separate WAV voiceover
export function shouldUseNativeVeoAudio(
  take: FlowTake,
  veoUrl: string | null | undefined,
  audUrl: string | null | undefined,
  preferVeoNativeAudio: boolean
): boolean {
  if (!veoUrl) return false;
  if (!audUrl) return true;
  if (preferVeoNativeAudio && take.tipo_audio !== "voice_over") {
    return true;
  }
  return false;
}

export type VeoDurationMode = "auto" | "5" | "6" | "8";

// FinOps Duration Optimizer: calculates exact needed seconds (5s, 6s, or 8s) from PT-BR speech word count so no Veo seconds are wasted
export function resolveOptimalVeoDurationSeconds(
  falaPtBr: string,
  durationMode: VeoDurationMode
): 5 | 6 | 8 {
  if (durationMode === "5") return 5;
  if (durationMode === "6") return 6;
  if (durationMode === "8") return 8;

  const words = (falaPtBr || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (words <= 12) return 5;
  if (words <= 17) return 6;
  return 8;
}

// Returns true only when thumbnailUrl is a real rendered PNG/JPEG/WebP 3D Pixar cover (never an SVG loading placeholder)
export function isRealRenderedThumbnail(url?: string | null): boolean {
  if (!url) return false;
  if (url.startsWith("data:image/svg+xml")) return false;
  return url.startsWith("data:image/");
}

// Unified helper to detect true 402 Gemini API prepayment credit depletion (never confuse transient 429 RPM rate-limits with zero balance)
export function isCreditDepletionError(
  status: number,
  resultOrError: any
): boolean {
  const errText = String(
    resultOrError?.error || resultOrError?.message || ""
  ).trim();
  const lower = errText.toLowerCase();
  return (
    status === 402 ||
    Boolean(resultOrError?.creditDepleted) ||
    lower.includes("402") ||
    lower.includes("saldo de créditos esgotado") ||
    lower.includes("prepayment credits")
  );
}

// Safely parses JSON from API responses so HTML/plain-text server errors never crash with "Unexpected token 'A'"
export async function parseApiJsonResponse<T = any>(
  response: Response
): Promise<T> {
  const rawText = await response.text();
  try {
    const parsed = JSON.parse(rawText) as T;
    trackApiResponseCost(response.url, response.ok, parsed);
    return parsed;
  } catch {
    const snippet = rawText.replace(/<[^>]*>/g, " ").trim().slice(0, 140);
    return {
      success: false,
      error: `Erro no servidor da API (HTTP ${response.status}): ${
        snippet || "Resposta inválida do servidor."
      }`,
    } as unknown as T;
  }
}

// Unified helper to resolve a video Blob from either an in-memory Blob or a persisted data:/blob: URL
export async function resolveProjectVideoBlob(
  assembledBlob?: Blob | null,
  compiledVideoUrl?: string | null
): Promise<Blob | null> {
  if (assembledBlob) return assembledBlob;
  if (!compiledVideoUrl) return null;
  try {
    const resp = await fetch(compiledVideoUrl);
    if (resp.ok) {
      return await resp.blob();
    }
  } catch {}
  return null;
}
