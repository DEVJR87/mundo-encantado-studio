import React, { useEffect, useRef, useState } from "react";
import {
  Coins,
  ExternalLink,
  Plus,
  RefreshCw,
  Check,
  Sparkles,
} from "lucide-react";
import {
  CREDIT_BALANCE_EVENT,
  CreditBalanceSnapshot,
  getCreditBalanceSnapshot,
  resetSessionSpentCounters,
  setManualCreditBalanceEur,
} from "../services/creditBalanceTracker";

export const ApiCreditBalanceBadge: React.FC = () => {
  const [snapshot, setSnapshot] = useState<CreditBalanceSnapshot>(() =>
    getCreditBalanceSnapshot()
  );
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState<string>(() =>
    getCreditBalanceSnapshot().balanceEur.toFixed(2).replace(".", ",")
  );
  const [justUpdatedPulse, setJustUpdatedPulse] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleUpdate = () => {
      const next = getCreditBalanceSnapshot();
      setSnapshot(next);
      setInputValue(next.balanceEur.toFixed(2).replace(".", ","));
      setJustUpdatedPulse(true);
      setTimeout(() => setJustUpdatedPulse(false), 900);
    };

    window.addEventListener(CREDIT_BALANCE_EVENT, handleUpdate);
    return () => {
      window.removeEventListener(CREDIT_BALANCE_EVENT, handleUpdate);
    };
  }, []);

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

  const handleSaveManualBalance = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = parseFloat(inputValue.replace(",", ".").trim());
    if (Number.isFinite(normalized) && normalized >= 0) {
      setManualCreditBalanceEur(normalized);
    }
  };

  const handleQuickAdd = (amount: number) => {
    const next = snapshot.balanceEur + amount;
    setManualCreditBalanceEur(next);
  };

  const formattedBalance = snapshot.balanceEur.toFixed(2).replace(".", ",");
  const formattedSpent = snapshot.spentEur.toFixed(2).replace(".", ",");
  const formattedSaved = snapshot.savedByCacheEur.toFixed(2).replace(".", ",");

  const estimatedImagesLeft = Math.floor(snapshot.balanceEur / 0.035);
  const estimatedStoryVideosLeft = Math.floor(snapshot.balanceEur / 0.25);

  const isLow = snapshot.balanceEur <= 0.5;

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        title="Saldo Estimado de Créditos da API Google Gemini (Atualiza automaticamente a cada geração)"
        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap ${
          justUpdatedPulse
            ? "bg-amber-500/25 border-amber-400 text-amber-200 scale-[1.03]"
            : isLow
            ? "bg-amber-950/80 border-amber-500/50 text-amber-300 hover:bg-amber-900/70"
            : "bg-emerald-950/70 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/60"
        }`}
      >
        <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>Saldo: € {formattedBalance}</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-white/[0.12] shadow-[0_20px_50px_rgba(0,0,0,0.75)] p-4 z-50 text-xs space-y-3.5">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
            <div className="flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-400" />
              <span className="font-bold text-slate-100">
                Controle de Saldo API Gemini
              </span>
            </div>
            <a
              href="https://aistudio.google.com/billing"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300"
            >
              <span>Faturamento</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 rounded-xl bg-slate-950/90 border border-emerald-500/25">
              <div className="text-[10px] text-slate-400">Saldo Atual</div>
              <div className="text-sm font-extrabold text-emerald-300 mt-0.5">
                € {formattedBalance}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-slate-950/90 border border-white/[0.07]">
              <div className="text-[10px] text-slate-400">Gasto no App</div>
              <div className="text-sm font-bold text-amber-300 mt-0.5">
                € {formattedSpent}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-slate-950/90 border border-sky-500/25">
              <div className="text-[10px] text-slate-400">Poupado Cache</div>
              <div className="text-sm font-bold text-sky-300 mt-0.5">
                € {formattedSaved}
              </div>
            </div>
          </div>

          {snapshot.lastOperationLabel && (
            <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-white/[0.06] text-[11px] text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{snapshot.lastOperationLabel}</span>
            </div>
          )}

          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-slate-200 space-y-1">
            <div className="font-semibold text-amber-300">
              Estimativa de Produção com € {formattedBalance}:
            </div>
            <div className="text-slate-300">
              • Até <strong>~{estimatedImagesLeft} cenas/capas 3D Pixar</strong>{" "}
              avulsas
            </div>
            <div className="text-slate-300">
              • Ou <strong>~{estimatedStoryVideosLeft} vídeos completos</strong>{" "}
              (Modo Storyboard 3D + Voz PT-BR)
            </div>
          </div>

          <form onSubmit={handleSaveManualBalance} className="space-y-2">
            <label className="block text-[11px] font-medium text-slate-400">
              Sincronizar / Atualizar Saldo Atual (€):
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ex: 3,70"
                className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-white/[0.12] text-slate-100 font-semibold focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Salvar</span>
              </button>
            </div>
          </form>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickAdd(5)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-semibold cursor-pointer text-[11px]"
              >
                <Plus className="w-3 h-3" />
                <span>€ 5,00</span>
              </button>
              <button
                type="button"
                onClick={() => setManualCreditBalanceEur(3.7)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium cursor-pointer text-[11px]"
              >
                € 3,70
              </button>
            </div>

            <button
              type="button"
              onClick={resetSessionSpentCounters}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
              title="Zerar contadores de gasto/economia desta sessão"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Zerar Gasto</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
