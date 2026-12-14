import { FlowTake } from "../data/initialProjects";
import { trackApiResponseCost } from "./creditBalanceTracker";

export const STUDIO_SESSION_EXPIRED_EVENT = "studio-shield:session-expired";

export interface StudioSessionExpiredDetail {
  status: number;
  url: string;
  code?: string;
  message?: string;
}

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

// Determines whether a take with a Veo or uploaded MP4/WebM clip should use its native video audio instead of a separate WAV voiceover
export function shouldUseNativeVeoAudio(
  _take: FlowTake,
  veoUrl: string | null | undefined,
  audUrl: string | null | undefined,
  preferVeoNativeAudio: boolean
): boolean {
  if (!veoUrl) return false;
  if (preferVeoNativeAudio) return true;
  if (!audUrl) return true;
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

// Unified helper to detect true 402 Gemini API prepayment credit depletion (never confuse 401/403/503 auth or transient 429 RPM rate-limits with zero balance)
export function isCreditDepletionError(
  status: number,
  resultOrError: any
): boolean {
  if (status === 401 || status === 403 || status === 503) {
    return false;
  }
  const code = String(resultOrError?.code || "");
  if (
    code === "STUDIO_AUTH_REQUIRED" ||
    code === "STUDIO_SHIELD_MISCONFIGURED" ||
    code === "STUDIO_ORIGIN_FORBIDDEN" ||
    code === "STUDIO_ORIGIN_REQUIRED" ||
    code === "STUDIO_RATE_LIMITED"
  ) {
    return false;
  }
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

function notifyStudioSessionExpiredIfNeeded(
  response: Response,
  parsed: any
): void {
  if (typeof window === "undefined") return;
  const url = String(response.url || "");
  const isProtectedStudioApi = url.includes("/api/youstory/");
  if (!isProtectedStudioApi) return;

  const isAuthExpired =
    response.status === 401 ||
    (response.status === 503 &&
      parsed?.code === "STUDIO_SHIELD_MISCONFIGURED");

  if (!isAuthExpired) return;

  const detail: StudioSessionExpiredDetail = {
    status: response.status,
    url,
    code: parsed?.code,
    message:
      parsed?.error ||
      "A sessão do estúdio expirou. Reautentique-se para continuar.",
  };

  try {
    window.dispatchEvent(
      new CustomEvent<StudioSessionExpiredDetail>(STUDIO_SESSION_EXPIRED_EVENT, {
        detail,
      })
    );
  } catch {}
}

// Safely parses JSON from API responses so HTML/plain-text server errors never crash with "Unexpected token 'A'"
export async function parseApiJsonResponse<T = any>(
  response: Response
): Promise<T> {
  const rawText = await response.text();
  try {
    const parsed = JSON.parse(rawText) as T;
    notifyStudioSessionExpiredIfNeeded(response, parsed);
    trackApiResponseCost(response.url, response.ok, parsed);
    return parsed;
  } catch {
    const snippet = rawText.replace(/<[^>]*>/g, " ").trim().slice(0, 140);
    const fallback = {
      success: false,
      code:
        response.status === 401 ? "STUDIO_AUTH_REQUIRED" : undefined,
      error:
        response.status === 401
          ? "Sessão do estúdio expirada. Introduza a senha de administrador para continuar."
          : `Erro no servidor da API (HTTP ${response.status}): ${
              snippet || "Resposta inválida do servidor."
            }`,
    };
    notifyStudioSessionExpiredIfNeeded(response, fallback);
    return fallback as unknown as T;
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

// Safely revokes any transient blob: ObjectURL to prevent browser RAM memory leaks when takes/projects are replaced or deleted
export function revokeObjectUrlSafe(url?: string | null): void {
  if (!url || typeof url !== "string") return;
  if (url.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(url);
    } catch {}
  }
}

// Compresses a scene image Data URL or Blob URL into a lightweight JPEG Data URL (< 600 KB) so Vercel serverless functions never fail with HTTP 413 (4.5 MB payload limit)
export async function compressImageDataUrlForApi(
  imageUrl?: string | null,
  maxDimension = 1280,
  quality = 0.84
): Promise<string | undefined> {
  if (!imageUrl || imageUrl.startsWith("data:image/svg+xml")) return undefined;
  try {
    const img = await loadImageElementSafe(imageUrl);
    if (!img || !img.naturalWidth || !img.naturalHeight) {
      return imageUrl.startsWith("data:") ? imageUrl : undefined;
    }
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (w > maxDimension || h > maxDimension) {
      const scale = maxDimension / Math.max(w, h);
      w = Math.max(1, Math.round(w * scale));
      h = Math.max(1, Math.round(h * scale));
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return imageUrl.startsWith("data:") ? imageUrl : undefined;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", quality);
  } catch {
    return imageUrl.startsWith("data:") ? imageUrl : undefined;
  }
}
