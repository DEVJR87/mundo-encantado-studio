import React, { useState, useEffect } from "react";
import {
  Sliders,
  RotateCcw,
  CheckCircle2,
  Sparkles,
  Clock,
  Film,
  Plus,
  Trash2,
  Copy,
  Wand2,
} from "lucide-react";
import { AspectRatioType, ModelNumber } from "../data/initialProjects";
import {
  AnimationVisualStyle,
  buildDefaultGemCompetencia,
  buildElasticArcSummary,
  CustomModelConfig,
  DEFAULT_MODELS_CONFIG,
  ModelSpeechStyle,
  SPEECH_STYLE_OPTIONS,
  VISUAL_STYLE_OPTIONS,
} from "../services/modelConfigStorage";

interface ModelConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialModelId: ModelNumber;
  modelsConfig: Record<ModelNumber, CustomModelConfig>;
  onSaveModelConfig: (
    modelId: ModelNumber,
    updated: CustomModelConfig
  ) => void;
  onResetModelConfig: (modelId: ModelNumber) => void;
  onDeleteCustomModel?: (modelId: ModelNumber) => void;
  onSelectActiveModel?: (modelId: ModelNumber) => void;
}

export const ModelConfigModal: React.FC<ModelConfigModalProps> = ({
  isOpen,
  onClose,
  initialModelId,
  modelsConfig,
  onSaveModelConfig,
  onResetModelConfig,
  onDeleteCustomModel,
  onSelectActiveModel,
}) => {
  const [editingModelId, setEditingModelId] =
    useState<ModelNumber>(initialModelId);
  const [draft, setDraft] = useState<CustomModelConfig>(
    modelsConfig[initialModelId] ||
      DEFAULT_MODELS_CONFIG[initialModelId] ||
      DEFAULT_MODELS_CONFIG[5]
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const fallback =
      modelsConfig[initialModelId] ||
      DEFAULT_MODELS_CONFIG[initialModelId] ||
      DEFAULT_MODELS_CONFIG[5];
    setEditingModelId(fallback.id);
    setDraft(fallback);
    setSavedNotice(null);
  }, [initialModelId, modelsConfig, isOpen]);

  if (!isOpen) return null;

  const sortedModels = Object.values(modelsConfig).sort((a, b) => a.id - b.id);

  const handleSelectModelTab = (id: ModelNumber) => {
    const selected =
      modelsConfig[id] || DEFAULT_MODELS_CONFIG[id] || DEFAULT_MODELS_CONFIG[5];
    setEditingModelId(id);
    setDraft(selected);
    setSavedNotice(null);
  };

  const handleCreateNewGemModel = () => {
    const existingIds = Object.keys(modelsConfig)
      .map((k) => Number(k))
      .filter((n) => Number.isFinite(n));
    const nextId = Math.max(5, ...existingIds) + 1;
    const defaultName = `Modelo ${nextId} · Novo Gem Personalizado`;
    const defaultConceito =
      "História ou relato bíblico exclusivo em 3D Pixar com gancho magnético nos primeiros 3 segundos, desenvolvimento emocionante e chamada final com o Mascote.";
    const newModel: CustomModelConfig = {
      id: nextId,
      nome: defaultName,
      takesCount: 6,
      proporcao: "9:16",
      estiloFala: "lip_sync_1a_pessoa",
      estiloVisual: "disney_pixar_3d",
      conceitoInstrucao: defaultConceito,
      gemCompetencia: buildDefaultGemCompetencia(
        nextId,
        defaultName,
        6,
        "9:16",
        "lip_sync_1a_pessoa",
        defaultConceito
      ),
      isCustomized: true,
      isCustomCreated: true,
    };
    onSaveModelConfig(nextId, newModel);
    onSelectActiveModel?.(nextId);
    setEditingModelId(nextId);
    setDraft(newModel);
    setSavedNotice(
      `Novo Modelo ${nextId} (Gem) criado! Personalize a Competência abaixo e clique em Salvar.`
    );
  };

  const handleCloneFromExistingModel = (sourceId: number) => {
    const src = modelsConfig[sourceId] || DEFAULT_MODELS_CONFIG[sourceId];
    if (!src) return;
    setDraft({
      ...draft,
      proporcao: src.proporcao,
      takesCount: src.takesCount,
      estiloFala: src.estiloFala,
      estiloVisual: src.estiloVisual || "disney_pixar_3d",
      conceitoInstrucao: src.conceitoInstrucao,
      gemCompetencia: src.gemCompetencia,
    });
    setSavedNotice(
      `Competência (Gem) copiada do Modelo ${sourceId}! Revise ou edite abaixo e clique em Salvar.`
    );
  };

  const handleSyncGemWithCurrentSettings = () => {
    const updatedGem = buildDefaultGemCompetencia(
      editingModelId,
      draft.nome,
      draft.takesCount,
      draft.proporcao,
      draft.estiloFala,
      draft.conceitoInstrucao
    );
    setDraft({
      ...draft,
      gemCompetencia: updatedGem,
    });
    setSavedNotice(
      `Estrutura da Competência atualizada para ${draft.takesCount} takes (${
        draft.takesCount * 8
      }s) e proporção ${draft.proporcao}.`
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveModelConfig(editingModelId, {
      ...draft,
      id: editingModelId,
      isCustomized: true,
      isCustomCreated: editingModelId > 5 || draft.isCustomCreated,
    });
    onSelectActiveModel?.(editingModelId);
    setSavedNotice(
      `Competência (Gem) do Modelo ${editingModelId} salva com sucesso! O Agente 1 e o Motor de Roteiro já estão a usar esta Competência (${
        draft.takesCount
      } takes = ${draft.takesCount * 8}s).`
    );
  };

  const handleReset = () => {
    if (DEFAULT_MODELS_CONFIG[editingModelId]) {
      onResetModelConfig(editingModelId);
      setDraft(DEFAULT_MODELS_CONFIG[editingModelId]);
      setSavedNotice(
        `Modelo ${editingModelId} restaurado para a Competência (Gem) original de fábrica.`
      );
    } else {
      const rebuilt = buildDefaultGemCompetencia(
        editingModelId,
        draft.nome,
        draft.takesCount,
        draft.proporcao,
        draft.estiloFala,
        draft.conceitoInstrucao
      );
      setDraft({ ...draft, gemCompetencia: rebuilt });
      setSavedNotice(`Competência base do Modelo ${editingModelId} recriada.`);
    }
  };

  const handleDeleteCurrentCustomModel = () => {
    if (editingModelId <= 5 || !onDeleteCustomModel) return;
    onDeleteCustomModel(editingModelId);
    const fallbackId = 5;
    setEditingModelId(fallbackId);
    setDraft(modelsConfig[fallbackId] || DEFAULT_MODELS_CONFIG[fallbackId]);
  };

  const totalSeconds = draft.takesCount * 8;
  const isUnder50s = totalSeconds <= 50;
  const isFactoryModel = editingModelId <= 5;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-white/[0.1] rounded-2xl max-w-3xl w-full p-6 space-y-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-mono text-amber-400 uppercase">
              <Sliders className="w-3.5 h-3.5" />
              <span>
                Gems Editáveis · Competência de Cada Modelo & Arquitetura de Takes
              </span>
            </div>
            <h3 className="text-lg font-bold text-slate-100 mt-0.5 font-display">
              Configurar Modelos, Competência (Gem) & Criar Novos Modelos
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Por padrão, os Modelos 1 a 5 já trazem a sua Competência de fábrica pronta. Você pode editar a Competência de qualquer modelo existente ou criar novos Modelos (Gems) personalizados.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-400 hover:text-white px-2.5 py-1 bg-slate-800/90 border border-white/[0.08] rounded-xl cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>

        {/* Selector for All Models (1..5 + Custom Models 6+) + Create New Model Button */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-950/90 border border-white/[0.08] rounded-xl">
          {sortedModels.map((cfg) => {
            const mId = cfg.id;
            const active = editingModelId === mId;
            return (
              <button
                key={mId}
                type="button"
                onClick={() => handleSelectModelTab(mId)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? "bg-amber-400 text-slate-950 shadow-sm"
                    : "bg-transparent text-slate-300 hover:text-white hover:bg-slate-900"
                }`}
              >
                <span>Modelo {mId}</span>
                {mId > 5 && (
                  <span
                    className={`text-[9px] uppercase px-1 py-0.2 rounded font-mono ${
                      active
                        ? "bg-slate-950/25 text-slate-950"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    Gem
                  </span>
                )}
                <span
                  className={`font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded ${
                    active
                      ? "bg-slate-950/20 text-slate-950"
                      : "bg-slate-800 text-amber-400"
                  }`}
                >
                  {cfg.takesCount * 8}s ({cfg.takesCount}t)
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleCreateNewGemModel}
            className="ml-auto px-3 py-2 rounded-lg text-xs font-bold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/35 hover:border-emerald-400/60 transition-all duration-150 active:scale-[0.98] cursor-pointer inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Criar Novo Modelo (Gem)</span>
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-slate-400 mb-1 font-medium">
                Nome do Modelo {editingModelId}:
              </label>
              <input
                type="text"
                value={draft.nome}
                onChange={(e) => setDraft({ ...draft, nome: e.target.value })}
                className="w-full px-3 py-2 bg-slate-950/90 border border-white/[0.09] rounded-xl text-slate-100 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 transition-all duration-150"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-400 mb-1 font-medium">
                Proporção:
              </label>
              <select
                value={draft.proporcao}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    proporcao: e.target.value as AspectRatioType,
                  })
                }
                className="w-full px-3 py-2 bg-slate-950/90 border border-white/[0.09] rounded-xl text-slate-100 focus:outline-none focus:border-amber-400/80 transition-all duration-150"
              >
                <option value="9:16">9:16 (Vertical)</option>
                <option value="16:9">16:9 (Horizontal)</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-slate-400 mb-1 font-medium">
                Estilo de Fala / Narração:
              </label>
              <select
                value={draft.estiloFala}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    estiloFala: e.target.value as ModelSpeechStyle,
                  })
                }
                className="w-full px-3 py-2 bg-slate-950/90 border border-white/[0.09] rounded-xl text-slate-100 focus:outline-none focus:border-amber-400/80 transition-all duration-150"
              >
                {SPEECH_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-amber-300 mb-1 font-medium">
                Estilo Visual Infantil:
              </label>
              <select
                value={draft.estiloVisual || "disney_pixar_3d"}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    estiloVisual: e.target.value as AnimationVisualStyle,
                  })
                }
                className="w-full px-3 py-2 bg-slate-950/90 border border-amber-400/35 rounded-xl text-slate-100 focus:outline-none focus:border-amber-400/80 transition-all duration-150"
              >
                {VISUAL_STYLE_OPTIONS.map((vOpt) => (
                  <option key={vOpt.id} value={vOpt.id}>
                    {vOpt.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Takes Count & Duration Controller */}
          <div className="p-4 bg-slate-950/90 border border-white/[0.08] rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Film className="w-4 h-4 text-amber-400" />
                <span className="font-semibold text-slate-100">
                  Quantidade de Takes (8 segundos por take):
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-300 font-mono tabular-nums font-bold">
                  {draft.takesCount} Takes = {totalSeconds} Segundos
                </span>
                {draft.proporcao === "9:16" && (
                  <span
                    className={`px-2 py-1 rounded-lg font-mono tabular-nums text-[11px] ${
                      isUnder50s
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    }`}
                  >
                    {isUnder50s ? "✓ ≤ 50s (Ideal Shorts)" : "> 50s"}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="range"
                min={3}
                max={16}
                step={1}
                value={draft.takesCount}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    takesCount: Number(e.target.value),
                  })
                }
                className="flex-1 accent-amber-400 cursor-pointer"
              />
              <div className="flex gap-1.5">
                {[5, 6, 8, 12, 15].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDraft({ ...draft, takesCount: preset })}
                    className={`px-2 py-1 rounded-lg font-mono tabular-nums text-[11px] cursor-pointer border transition-colors duration-150 ${
                      draft.takesCount === preset
                        ? "bg-amber-400 text-slate-950 border-amber-400 font-bold"
                        : "bg-slate-900 text-slate-400 border-white/[0.08] hover:text-white"
                    }`}
                  >
                    {preset}t ({preset * 8}s)
                  </button>
                ))}
              </div>
            </div>

            <div className="p-2.5 bg-slate-900/90 border border-white/[0.07] rounded-xl text-[11px] text-emerald-300 font-mono flex items-start gap-2">
              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>Divisão Inteligente da IA:</strong>{" "}
                {buildElasticArcSummary(draft.takesCount)}
              </span>
            </div>
          </div>

          {/* Short Concept Summary for Agent 1 */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-slate-300 font-medium">
                Resumo Rápido do Modelo (Guia o Caçador de Ideias Virais · Agente 1):
              </label>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    proporcao: "9:16",
                    takesCount: 6,
                    estiloFala: "lip_sync_1a_pessoa",
                    conceitoInstrucao:
                      "Relato impactante em 1ª pessoa onde um personagem bíblico conta diretamente para a câmara um momento decisivo da Bíblia (ex: Pôncio Pilatos falando como foi lavar as mãos, Pedro falando sobre a negação e o perdão, Jonas dentro do peixe), com gancho forte de alto CTR no início e lição clara antes da chamada final.",
                    gemCompetencia: DEFAULT_MODELS_CONFIG[4].gemCompetencia,
                  })
                }
                className="text-[11px] text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>
                  Usar Preset: Personagem Bíblico em 1ª Pessoa (Pilatos / 48s)
                </span>
              </button>
            </div>
            <textarea
              rows={2}
              value={draft.conceitoInstrucao}
              onChange={(e) =>
                setDraft({ ...draft, conceitoInstrucao: e.target.value })
              }
              className="w-full p-2.5 bg-slate-950/90 border border-white/[0.09] rounded-xl text-slate-100 focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 leading-relaxed transition-all duration-150"
              placeholder="Resumo do estilo de vídeo e ideias que o Agente 1 deve sugerir..."
            />
          </div>

          {/* Full Editable GEM / COMPETÊNCIA Instructions */}
          <div className="p-4 bg-slate-950/95 border border-amber-400/25 rounded-xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-amber-400" />
                <div>
                  <span className="font-bold text-slate-100">
                    Competência do Modelo (Gem Editável · Instrução Completa da IA):
                  </span>
                  <span className="ml-2 px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 font-mono text-[10px]">
                    {draft.isCustomized ? "Gem Personalizado" : "Gem Padrão de Fábrica"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value=""
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    if (id) handleCloneFromExistingModel(id);
                  }}
                  className="px-2.5 py-1 bg-slate-900 border border-white/[0.1] rounded-lg text-[11px] text-slate-300 focus:outline-none focus:border-amber-400 cursor-pointer"
                >
                  <option value="">Clonar Competência de...</option>
                  {sortedModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      Copiar do Modelo {m.id} ({m.nome.slice(0, 28)})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleSyncGemWithCurrentSettings}
                  title="Atualiza automaticamente os números de takes e proporção dentro do texto da Competência abaixo"
                  className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-white/[0.1] rounded-lg text-[11px] text-emerald-300 inline-flex items-center gap-1 cursor-pointer transition-colors duration-150"
                >
                  <Copy className="w-3 h-3" />
                  <span>Sincronizar Takes no Gem</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Esta é a <strong>Competência (Gem)</strong> que comanda como o Gemini constrói cada take, o gancho inicial, o desenvolvimento, as falas em PT-BR e a chamada final deste modelo. Por padrão já está configurada; edite livremente se quiser alterar o comportamento da IA:
            </p>

            <textarea
              rows={8}
              value={draft.gemCompetencia}
              onChange={(e) =>
                setDraft({ ...draft, gemCompetencia: e.target.value })
              }
              className="w-full p-3 bg-slate-900/95 border border-white/[0.1] rounded-xl text-slate-100 font-mono text-[11px] focus:outline-none focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 leading-relaxed transition-all duration-150"
              placeholder="Escreva aqui as diretrizes completas de Competência (Gem) deste Modelo..."
            />
          </div>

          {savedNotice && (
            <div className="p-3 bg-emerald-950/70 border border-emerald-500/40 rounded-xl text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/90 hover:bg-slate-700 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {isFactoryModel
                    ? `Restaurar Padrão do Modelo ${editingModelId}`
                    : `Regenerar Competência Base`}
                </span>
              </button>

              {!isFactoryModel && onDeleteCustomModel && (
                <button
                  type="button"
                  onClick={handleDeleteCurrentCustomModel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-300 hover:text-white bg-rose-950/60 hover:bg-rose-600 border border-rose-500/30 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir Modelo {editingModelId}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800/90 hover:bg-slate-700 border border-white/[0.08] rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
              >
                Concluir
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 rounded-xl transition-all duration-150 active:scale-[0.98] cursor-pointer"
              >
                Salvar Competência do Modelo {editingModelId}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
