import type { Request, Response } from "express";

export type FreeCloudProviderId = "huggingface_zerogpu";

export type FreeCloudQuotaStatus =
  | "ok"
  | "unconfigured"
  | "auth_error"
  | "rate_limited"
  | "unavailable";

export type FreeCloudQuotaCode =
  | "OK"
  | "HF_TOKEN_MISSING"
  | "HF_AUTH_INVALID"
  | "HF_QUOTA_RATE_LIMITED"
  | "HF_QUOTA_UPSTREAM_ERROR"
  | "HF_QUOTA_TIMEOUT"
  | "HF_QUOTA_NETWORK_ERROR"
  | "HF_QUOTA_INVALID_PAYLOAD";

export interface ZeroGpuRunsWindow {
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string | null;
}

export interface ZeroGpuQuotaSnapshot {
  totalSeconds: number;
  usedSeconds: number;
  remainingSeconds: number;
  overquotaUsedSeconds: number;
  resetsAt: string | null;
  runs: ZeroGpuRunsWindow | null;
  conservativeEstimate: {
    profileLabel: string;
    estimatedSecondsPerTake: number;
    safetyMarginSeconds: number;
    estimatedTakesRemaining: number;
  };
}

export interface FreeCloudProviderQuotaReport {
  providerId: FreeCloudProviderId;
  providerName: string;
  configured: boolean;
  status: FreeCloudQuotaStatus;
  code: FreeCloudQuotaCode;
  canGenerateFree: boolean;
  message: string;
  checkedAt: string;
  quota: ZeroGpuQuotaSnapshot | null;
}

export interface FreeCloudQuotaSummaryResponse {
  success: boolean;
  checkedAt: string;
  readOnlyDiagnostic: true;
  disclaimer: string;
  primaryProvider: FreeCloudProviderId;
  providers: FreeCloudProviderQuotaReport[];
}

export const HF_ZERO_GPU_QUOTA_URL =
  "https://huggingface.co/api/spaces/zero-gpu/quota";

const HF_QUOTA_TIMEOUT_MS = 8000;
const LTX_ECO_ESTIMATED_GPU_SECONDS = 55;
const QUOTA_SAFETY_MARGIN_SECONDS = 15;

const PLACEHOLDER_HF_TOKENS = new Set([
  "my_hf_token",
  "your_hf_token",
  "your_hf_token_here",
  "hf_your_token_here",
  "hf_xxx",
  "change_me",
  "replace_me",
]);

function readSanitizedHfToken(): string | null {
  const raw = process.env.HF_TOKEN;
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/^["']|["']$/g, "");
  if (!trimmed) return null;
  if (PLACEHOLDER_HF_TOKENS.has(trimmed.toLowerCase())) return null;
  return trimmed;
}

function parseFiniteNonNegative(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}

function parseIsoOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? trimmed : null;
}

function parseRunsWindow(rawRuns: unknown): ZeroGpuRunsWindow | null {
  if (!rawRuns || typeof rawRuns !== "object") return null;
  const obj = rawRuns as Record<string, unknown>;
  const used = parseFiniteNonNegative(obj.used);
  const limit = parseFiniteNonNegative(obj.limit);
  const remaining = parseFiniteNonNegative(obj.remaining);
  if (used === null || limit === null || remaining === null) return null;
  return {
    used,
    limit,
    remaining,
    resetsAt: parseIsoOrNull(obj.resetsAt),
  };
}

export interface FetchZeroGpuQuotaOptions {
  fetchImpl?: typeof fetch;
  endpointUrl?: string;
  timeoutMs?: number;
}

/**
 * Queries the official Hugging Face ZeroGPU quota endpoint exclusively server-side
 * using process.env.HF_TOKEN. Never fabricates numeric values when unavailable,
 * never logs or echoes the secret token, and never performs paid operations.
 */
export async function fetchHuggingFaceZeroGpuQuota(
  options: FetchZeroGpuQuotaOptions = {}
): Promise<FreeCloudProviderQuotaReport> {
  const checkedAt = new Date().toISOString();
  const baseMeta = {
    providerId: "huggingface_zerogpu" as const,
    providerName: "Hugging Face ZeroGPU",
    checkedAt,
  };

  const token = readSanitizedHfToken();
  if (!token) {
    return {
      ...baseMeta,
      configured: false,
      status: "unconfigured",
      code: "HF_TOKEN_MISSING",
      canGenerateFree: false,
      message:
        "Variável secreta HF_TOKEN não configurada no servidor. Configure um token Fine-grained com permissão de leitura de faturação.",
      quota: null,
    };
  }

  const fetchFn = options.fetchImpl || globalThis.fetch;
  const endpointUrl = options.endpointUrl || HF_ZERO_GPU_QUOTA_URL;
  const timeoutMs = options.timeoutMs ?? HF_QUOTA_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: globalThis.Response;
  try {
    response = await fetchFn(endpointUrl, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "User-Agent": "MundoEncantadoStudio/1.0 (FreeCloudGuardian)",
      },
      signal: controller.signal,
    });
  } catch (err: unknown) {
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" ||
        err.message.toLowerCase().includes("abort"));
    return {
      ...baseMeta,
      configured: true,
      status: "unavailable",
      code: isAbort ? "HF_QUOTA_TIMEOUT" : "HF_QUOTA_NETWORK_ERROR",
      canGenerateFree: false,
      message: isAbort
        ? "Tempo limite excedido ao consultar a quota ZeroGPU na Hugging Face."
        : "Falha de comunicação ao consultar a quota ZeroGPU na Hugging Face.",
      quota: null,
    };
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 401 || response.status === 403) {
    return {
      ...baseMeta,
      configured: true,
      status: "auth_error",
      code: "HF_AUTH_INVALID",
      canGenerateFree: false,
      message:
        "HF_TOKEN inválido, expirado ou sem permissão de leitura de faturação (Billing > Read billing usage and payment method status).",
      quota: null,
    };
  }

  if (response.status === 429) {
    return {
      ...baseMeta,
      configured: true,
      status: "rate_limited",
      code: "HF_QUOTA_RATE_LIMITED",
      canGenerateFree: false,
      message:
        "Limite temporário de consultas à API da Hugging Face atingido. Tente novamente em instantes.",
      quota: null,
    };
  }

  if (!response.ok) {
    return {
      ...baseMeta,
      configured: true,
      status: "unavailable",
      code: "HF_QUOTA_UPSTREAM_ERROR",
      canGenerateFree: false,
      message: `API de quota Hugging Face indisponível (HTTP ${response.status}).`,
      quota: null,
    };
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    return {
      ...baseMeta,
      configured: true,
      status: "unavailable",
      code: "HF_QUOTA_INVALID_PAYLOAD",
      canGenerateFree: false,
      message:
        "Resposta inesperada (não JSON) da API de quota ZeroGPU da Hugging Face.",
      quota: null,
    };
  }

  if (!parsed || typeof parsed !== "object") {
    return {
      ...baseMeta,
      configured: true,
      status: "unavailable",
      code: "HF_QUOTA_INVALID_PAYLOAD",
      canGenerateFree: false,
      message:
        "Estrutura de resposta inválida devolvida pela API de quota ZeroGPU.",
      quota: null,
    };
  }

  const obj = parsed as Record<string, unknown>;
  const totalSeconds = parseFiniteNonNegative(obj.base);
  const remainingSeconds = parseFiniteNonNegative(obj.current);

  if (totalSeconds === null || remainingSeconds === null) {
    return {
      ...baseMeta,
      configured: true,
      status: "unavailable",
      code: "HF_QUOTA_INVALID_PAYLOAD",
      canGenerateFree: false,
      message:
        "Campos numéricos obrigatórios (base/current) ausentes na resposta de quota ZeroGPU.",
      quota: null,
    };
  }

  const usedSeconds = Math.max(
    0,
    Math.round((totalSeconds - remainingSeconds) * 100) / 100
  );
  const overquotaUsedSeconds = parseFiniteNonNegative(obj.overquotaUsed) ?? 0;
  const resetsAt = parseIsoOrNull(obj.resetsAt);
  const runs = parseRunsWindow(obj.runs);

  const usableSeconds = Math.max(
    0,
    remainingSeconds - QUOTA_SAFETY_MARGIN_SECONDS
  );
  const estimatedTakesRemaining =
    overquotaUsedSeconds > 0
      ? 0
      : Math.floor(usableSeconds / LTX_ECO_ESTIMATED_GPU_SECONDS);

  const canGenerateFree =
    overquotaUsedSeconds === 0 &&
    remainingSeconds >=
      LTX_ECO_ESTIMATED_GPU_SECONDS + QUOTA_SAFETY_MARGIN_SECONDS;

  let message =
    "Quota ZeroGPU consultada em tempo real (modo diagnóstico somente leitura).";
  if (overquotaUsedSeconds > 0) {
    message =
      "Consumo acima da quota gratuita detetado (overquotaUsed > 0). Novas gerações gratuitas devem permanecer bloqueadas.";
  } else if (!canGenerateFree) {
    message =
      "Quota gratuita ZeroGPU insuficiente para uma estimativa conservadora de geração LTX.";
  }

  return {
    ...baseMeta,
    configured: true,
    status: "ok",
    code: "OK",
    canGenerateFree,
    message,
    quota: {
      totalSeconds,
      usedSeconds,
      remainingSeconds,
      overquotaUsedSeconds,
      resetsAt,
      runs,
      conservativeEstimate: {
        profileLabel: "LTX 13B Económico (448×768 · 8,5s)",
        estimatedSecondsPerTake: LTX_ECO_ESTIMATED_GPU_SECONDS,
        safetyMarginSeconds: QUOTA_SAFETY_MARGIN_SECONDS,
        estimatedTakesRemaining,
      },
    },
  };
}

export async function getFreeCloudQuotaSummary(
  options: FetchZeroGpuQuotaOptions = {}
): Promise<FreeCloudQuotaSummaryResponse> {
  const hfReport = await fetchHuggingFaceZeroGpuQuota(options);
  return {
    success: hfReport.status === "ok",
    checkedAt: hfReport.checkedAt,
    readOnlyDiagnostic: true,
    disclaimer:
      "A consulta de quota é informativa e baseada em estimativas conservadoras de consumo GPU. Não constitui garantia absoluta de ausência de custos nem controlo distribuído entre múltiplas instâncias.",
    primaryProvider: "huggingface_zerogpu",
    providers: [hfReport],
  };
}

export async function handleFreeCloudQuotaGet(
  _req: Request,
  res: Response
): Promise<void> {
  res.setHeader("Cache-Control", "no-store, private");
  const summary = await getFreeCloudQuotaSummary();
  res.status(200).json(summary);
}
