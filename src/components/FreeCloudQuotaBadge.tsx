import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Cloud,
  Clock,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { parseApiJsonResponse } from "../services/mediaBlobUtils";

interface ZeroGpuRunsWindow {
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string | null;
}

interface ZeroGpuQuotaSnapshot {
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

interface FreeCloudProviderQuotaReport {
  providerId: string;
  providerName: string;
  configured: boolean;
  status: "ok" | "unconfigured" | "auth_error" | "rate_limited" | "unavailable";
  code: string;
  canGenerateFree: boolean;
  message: string;
  checkedAt: string;
  quota: ZeroGpuQuotaSnapshot | null;
}

interface FreeCloudQuotaSummaryResponse {
  success: boolean;
  checkedAt: string;
  readOnlyDiagnostic: true;
  disclaimer: string;
  primaryProvider: string;
  providers: FreeCloudProviderQuotaReport[];
}

interface FreeCloudQuotaBadgeProps {
  isAuthenticated: boolean;
}

function formatGpuDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins <= 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

function formatResetTimestamp(
  resetsAt: string | null,
  usedSeconds: number
): string {
  if (!resetsAt) {
    return usedSeconds === 0
      ? "Ciclo ainda não iniciado (24h após 1.º uso)"
      : "Não informado pela API";
  }
  const parsed = new Date(resetsAt);
  if (Number.isNaN(parsed.getTime())) {
    return "Não informado pela API";
  }
  try {
    return parsed.toLocaleString("pt-PT", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return parsed.toISOString();
  }
}

export const FreeCloudQuotaBadge: React.FC<FreeCloudQuotaBadgeProps> = ({
  isAuthenticated,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<FreeCloudProviderQuotaReport | null>(
    null
  );
  const [disclaimer, setDisclaimer] = useState<string>(
    "Consulta somente leitura. Estimativas não constituem garantia absoluta de ausência de custos."
  );
  const [fetchError, setFetchError] = useState<string | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const fetchQuota = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setFetchError(null);
    try {
      const resp = await fetch("/api/youstory/free-cloud/quota", {
        method: "GET",
        credentials: "same-origin",
      });
      const data = (await parseApiJsonResponse(
        resp
      )) as Partial<FreeCloudQuotaSummaryResponse> & { error?: string };

      if (!resp.ok) {
        setReport(null);
        setFetchError(
          data?.error ||
            `Não foi possível consultar a quota Free Cloud (HTTP ${resp.status}).`
        );
        return;
      }

      const primary =
        Array.isArray(data?.providers) && data.providers.length > 0
          ? data.providers[0]
          : null;

      if (!primary) {
        setReport(null);
        setFetchError("Resposta de diagnóstico sem dados de fornecedor.");
        return;
      }

      setReport(primary);
      if (typeof data.disclaimer === "string" && data.disclaimer.trim()) {
        setDisclaimer(data.disclaimer);
      }
    } catch {
      setReport(null);
      setFetchError(
        "Falha de comunicação ao consultar o diagnóstico Free Cloud."
      );
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void fetchQuota();
  }, [isAuthenticated, fetchQuota]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const quota = report?.status === "ok" ? report.quota : null;
  const hasOverquota = Boolean(quota && quota.overquotaUsedSeconds > 0);

  let pillLabel = "Free Cloud: --";
  let pillTone =
    "bg-slate-900/90 border-white/[0.1] text-slate-300 hover:bg-slate-800";

  if (loading && !report) {
    pillLabel = "Free Cloud...";
  } else if (quota) {
    pillLabel = `ZeroGPU: ${formatGpuDuration(quota.remainingSeconds)}`;
    if (hasOverquota || !report?.canGenerateFree) {
      pillTone =
        "bg-amber-950/80 border-amber-500/50 text-amber-300 hover:bg-amber-900/70";
    } else {
      pillTone =
        "bg-sky-950/75 border-sky-500/40 text-sky-200 hover:bg-sky-900/65";
    }
  } else if (report?.status === "unconfigured") {
    pillLabel = "ZeroGPU: Sem Token";
    pillTone =
      "bg-slate-900/90 border-amber-500/35 text-amber-200 hover:bg-slate-800";
  } else if (report?.status === "auth_error") {
    pillLabel = "ZeroGPU: Auth Erro";
    pillTone =
      "bg-rose-950/80 border-rose-500/50 text-rose-200 hover:bg-rose-900/70";
  } else if (fetchError || report?.status === "unavailable" || report?.status === "rate_limited") {
    pillLabel = "ZeroGPU: Indisponível";
    pillTone =
      "bg-amber-950/75 border-amber-500/40 text-amber-200 hover:bg-amber-900/65";
  }

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="free-cloud-quota-badge-btn"
        onClick={() => setIsOpen((v) => !v)}
        title="Free Cloud Guardian — Diagnóstico de Quota Hugging Face ZeroGPU (somente leitura)"
        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap ${pillTone}`}
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
        ) : (
          <Cloud className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        )}
        <span>{pillLabel}</span>
      </button>

      {isOpen && (
        <div
          data-testid="free-cloud-quota-popover"
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-white/[0.12] shadow-[0_20px_50px_rgba(0,0,0,0.75)] p-4 z-50 text-xs space-y-3"
        >
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <div className="font-bold text-slate-100">
                  Free Cloud Guardian · ZeroGPU
                </div>
                <div className="text-[10px] text-slate-400">
                  Diagnóstico somente leitura (HF_TOKEN no servidor)
                </div>
              </div>
            </div>
            <button
              type="button"
              data-testid="free-cloud-quota-refresh-btn"
              disabled={loading}
              onClick={() => void fetchQuota()}
              title="Atualizar quota ZeroGPU em tempo real"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3 h-3 ${loading ? "animate-spin" : ""}`}
              />
              <span>Atualizar</span>
            </button>
          </div>

          {quota ? (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-950/90 border border-white/[0.08]">
                  <div className="text-[10px] text-slate-400">Quota Total</div>
                  <div
                    data-testid="free-cloud-quota-total"
                    className="text-sm font-bold text-slate-100 mt-0.5"
                  >
                    {formatGpuDuration(quota.totalSeconds)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {quota.totalSeconds}s
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-slate-950/90 border border-amber-500/25">
                  <div className="text-[10px] text-slate-400">Utilizada</div>
                  <div
                    data-testid="free-cloud-quota-used"
                    className="text-sm font-bold text-amber-300 mt-0.5"
                  >
                    {formatGpuDuration(quota.usedSeconds)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {quota.usedSeconds}s
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-slate-950/90 border border-sky-500/30">
                  <div className="text-[10px] text-slate-400">Restante</div>
                  <div
                    data-testid="free-cloud-quota-remaining"
                    className="text-sm font-extrabold text-sky-300 mt-0.5"
                  >
                    {formatGpuDuration(quota.remainingSeconds)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {quota.remainingSeconds}s
                  </div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-950/85 border border-white/[0.07] space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Próxima renovação:</span>
                  </span>
                  <span
                    data-testid="free-cloud-quota-reset"
                    className="font-semibold text-slate-100 text-right"
                  >
                    {formatResetTimestamp(quota.resetsAt, quota.usedSeconds)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span className="text-slate-400">
                    Estimativa conservadora (LTX):
                  </span>
                  <span className="font-bold text-emerald-300">
                    ~{quota.conservativeEstimate.estimatedTakesRemaining} takes
                  </span>
                </div>
                <div className="text-[10px] text-slate-500">
                  Base: {quota.conservativeEstimate.profileLabel} ·{" "}
                  {quota.conservativeEstimate.estimatedSecondsPerTake}s GPU/take
                  + {quota.conservativeEstimate.safetyMarginSeconds}s margem.
                </div>
              </div>

              {hasOverquota ? (
                <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500/50 text-[11px] text-rose-200 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Overquota detetado:</strong>{" "}
                    {quota.overquotaUsedSeconds}s acima da quota gratuita.
                    Gerações gratuitas devem permanecer bloqueadas.
                  </span>
                </div>
              ) : (
                <div className="p-2 rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-[11px] text-emerald-200 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{report?.message}</span>
                </div>
              )}
            </>
          ) : (
            <div
              data-testid="free-cloud-quota-error"
              className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-[11px] text-amber-100 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-amber-200">
                  {report?.code || "QUOTA_INDISPONIVEL"}
                </div>
                <p className="text-amber-100/90 leading-relaxed">
                  {fetchError ||
                    report?.message ||
                    "Sem dados de quota disponíveis neste momento."}
                </p>
              </div>
            </div>
          )}

          <p className="text-[10px] text-slate-500 leading-relaxed border-t border-white/[0.06] pt-2">
            {disclaimer}
          </p>
        </div>
      )}
    </div>
  );
};
