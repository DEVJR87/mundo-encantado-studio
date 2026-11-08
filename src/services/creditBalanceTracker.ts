const STORAGE_KEY_BALANCE = "youstory_api_credit_balance_eur_v1";
const STORAGE_KEY_SPENT = "youstory_api_credit_spent_eur_v1";
const STORAGE_KEY_SAVED_CACHE = "youstory_api_credit_saved_cache_eur_v1";
const STORAGE_KEY_LAST_OP = "youstory_api_credit_last_op_v1";

export const CREDIT_BALANCE_EVENT = "youstory-credit-balance-updated";
export const DEFAULT_INITIAL_BALANCE_EUR = 3.7;

export interface CreditBalanceSnapshot {
  balanceEur: number;
  spentEur: number;
  savedByCacheEur: number;
  lastOperationLabel: string | null;
}

export function getCreditBalanceSnapshot(): CreditBalanceSnapshot {
  if (typeof window === "undefined") {
    return {
      balanceEur: DEFAULT_INITIAL_BALANCE_EUR,
      spentEur: 0,
      savedByCacheEur: 0,
      lastOperationLabel: null,
    };
  }
  try {
    const rawBal = localStorage.getItem(STORAGE_KEY_BALANCE);
    const rawSpent = localStorage.getItem(STORAGE_KEY_SPENT);
    const rawSaved = localStorage.getItem(STORAGE_KEY_SAVED_CACHE);
    const lastOp = localStorage.getItem(STORAGE_KEY_LAST_OP);

    const parsedBal = rawBal !== null ? Number(rawBal) : NaN;
    const balanceEur = Number.isFinite(parsedBal)
      ? Math.max(0, parsedBal)
      : DEFAULT_INITIAL_BALANCE_EUR;

    if (rawBal === null) {
      localStorage.setItem(
        STORAGE_KEY_BALANCE,
        DEFAULT_INITIAL_BALANCE_EUR.toFixed(4)
      );
    }

    const spentEur = Number.isFinite(Number(rawSpent))
      ? Math.max(0, Number(rawSpent))
      : 0;
    const savedByCacheEur = Number.isFinite(Number(rawSaved))
      ? Math.max(0, Number(rawSaved))
      : 0;

    return {
      balanceEur,
      spentEur,
      savedByCacheEur,
      lastOperationLabel: lastOp || null,
    };
  } catch {
    return {
      balanceEur: DEFAULT_INITIAL_BALANCE_EUR,
      spentEur: 0,
      savedByCacheEur: 0,
      lastOperationLabel: null,
    };
  }
}

export function setManualCreditBalanceEur(newBalanceEur: number): void {
  if (typeof window === "undefined") return;
  const safeVal = Math.max(0, Number(newBalanceEur) || 0);
  try {
    localStorage.setItem(STORAGE_KEY_BALANCE, safeVal.toFixed(4));
    localStorage.setItem(
      STORAGE_KEY_LAST_OP,
      `Saldo ajustado manualmente para € ${safeVal.toFixed(2).replace(".", ",")}`
    );
    window.dispatchEvent(new CustomEvent(CREDIT_BALANCE_EVENT));
  } catch {}
}

export function resetSessionSpentCounters(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_SPENT, "0");
    localStorage.setItem(STORAGE_KEY_SAVED_CACHE, "0");
    window.dispatchEvent(new CustomEvent(CREDIT_BALANCE_EVENT));
  } catch {}
}

export function trackApiResponseCost(
  url: string,
  ok: boolean,
  parsedBody: any
): void {
  if (typeof window === "undefined" || !ok || !parsedBody) return;

  const lowerUrl = (url || "").toLowerCase();
  let costEur = 0;
  let opName = "";

  if (lowerUrl.includes("/api/youstory/render-veo-take")) {
    costEur = 0.28;
    opName = "Clipe Vídeo 3D (Veo)";
  } else if (lowerUrl.includes("/api/youstory/render-image")) {
    costEur = 0.035;
    opName = "Cena / Capa 3D Pixar";
  } else if (lowerUrl.includes("/api/youstory/tts")) {
    costEur = 0.003;
    opName = "Locução PT-BR (WAV)";
  } else if (lowerUrl.includes("/api/youstory/generate")) {
    costEur = 0.003;
    opName = "Roteiro & Pacote Completo";
  } else if (
    lowerUrl.includes("/api/youstory/ideas") ||
    lowerUrl.includes("/api/youstory/analyze-youtube-reference")
  ) {
    costEur = 0.0015;
    opName = lowerUrl.includes("analyze-youtube")
      ? "Análise de Link YouTube"
      : "6 Ideias Virais (Agente 1)";
  } else if (
    lowerUrl.includes("/api/youstory/ai-edit") ||
    lowerUrl.includes("/api/youstory/regenerate-seo")
  ) {
    costEur = 0.002;
    opName = "Edição IA / Super SEO";
  }

  if (costEur <= 0) return;

  const isCached = Boolean(parsedBody?.cached);
  const snap = getCreditBalanceSnapshot();

  try {
    if (isCached) {
      const nextSaved = snap.savedByCacheEur + costEur;
      localStorage.setItem(STORAGE_KEY_SAVED_CACHE, nextSaved.toFixed(4));
      localStorage.setItem(
        STORAGE_KEY_LAST_OP,
        `${opName}: € 0,00 (Economizado via Cache)`
      );
    } else {
      const nextBalance = Math.max(0, snap.balanceEur - costEur);
      const nextSpent = snap.spentEur + costEur;
      localStorage.setItem(STORAGE_KEY_BALANCE, nextBalance.toFixed(4));
      localStorage.setItem(STORAGE_KEY_SPENT, nextSpent.toFixed(4));
      localStorage.setItem(
        STORAGE_KEY_LAST_OP,
        `${opName}: -€ ${costEur.toFixed(3).replace(".", ",")}`
      );
    }
    window.dispatchEvent(new CustomEvent(CREDIT_BALANCE_EVENT));
  } catch {}
}
