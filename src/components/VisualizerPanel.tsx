import React from 'react';
import { GoogleIcon } from './GoogleIcon';
import {
  ArrayHighlight,
  ExecutionStep,
  IndexPointer,
  JavaPrimitive,
} from '../engine/types';

interface VisualizerPanelProps {
  steps: ExecutionStep[];
  currentStepIdx: number;
  onSelectStep: (idx: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  speed: number;
  onChangeSpeed: (speed: number) => void;
  hasError: boolean;
}

function formatCellValue(val: JavaPrimitive): string {
  if (val === null) return 'null';
  if (val === '\0') return "'\\0'";
  if (typeof val === 'string') return `"${val}"`;
  return String(val);
}

const ACTION_BADGES: Record<
  ExecutionStep['actionType'],
  { label: string; className: string }
> = {
  declare: {
    label: 'Declaración',
    className:
      'bg-indigo-100 text-indigo-700 border-indigo-300 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/40',
  },
  assign: {
    label: 'Escritura',
    className:
      'bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40',
  },
  read: {
    label: 'Lectura',
    className:
      'bg-sky-100 text-sky-700 border-sky-300 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/40',
  },
  loop: {
    label: 'Ciclo',
    className:
      'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40',
  },
  condition: {
    label: 'Condición',
    className:
      'bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/40',
  },
  print: {
    label: 'Consola',
    className:
      'bg-cyan-100 text-cyan-800 border-cyan-300 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/40',
  },
  complete: {
    label: 'Completado',
    className:
      'bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40',
  },
  info: {
    label: 'Info',
    className:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-500/20 dark:text-slate-300 dark:border-slate-500/40',
  },
};

export const VisualizerPanel: React.FC<VisualizerPanelProps> = ({
  steps,
  currentStepIdx,
  onSelectStep,
  isPlaying,
  onTogglePlay,
  speed,
  onChangeSpeed,
  hasError,
}) => {
  if (steps.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center shadow-xl dark:shadow-none transition-colors">
        <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mb-4">
          <GoogleIcon name="memory" className="text-[32px] text-indigo-600 dark:text-indigo-400" />
        </div>
        <h3 className="text-xl font-semibold text-slate-800 dark:text-slate-200 mb-2">
          {hasError ? 'Corrige el error para visualizar' : 'Listo para visualizar tu código'}
        </h3>
        <p className="text-base text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
          Escribe código Java en el editor de la izquierda (o elige un ejemplo arriba) y presiona{' '}
          <span className="text-indigo-600 dark:text-indigo-300 font-semibold">Ejecutar Paso a Paso</span> para ver cómo se
          construyen y recorren tus arreglos y matrices en tiempo real.
        </p>
      </div>
    );
  }

  const step = steps[currentStepIdx] ?? steps[0];
  const totalSteps = steps.length;
  const badge = ACTION_BADGES[step.actionType] ?? ACTION_BADGES.info;

  const getCellHighlight = (
    target: string,
    indices: number[]
  ): ArrayHighlight['mode'] | null => {
    const matches = step.highlights.filter(
      (h) =>
        h.target === target &&
        (h.indices.length === 0 ||
          (h.indices.length === indices.length &&
            h.indices.every((v, idx) => v === indices[idx])))
    );
    if (matches.some((m) => m.mode === 'write')) return 'write';
    if (matches.some((m) => m.mode === 'read')) return 'read';
    if (matches.some((m) => m.mode === 'create')) return 'create';
    return null;
  };

  const getPointersFor = (
    targetName: string,
    dimension: 0 | 1,
    index: number
  ): IndexPointer[] => {
    return step.pointers.filter(
      (p) => p.targetName === targetName && p.dimension === dimension && p.value === index
    );
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl dark:shadow-2xl transition-colors">
      {/* Playback Controls Header */}
      <div className="px-4 py-3 bg-slate-100/90 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onSelectStep(0)}
            disabled={currentStepIdx === 0}
            title="Ir al inicio"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <GoogleIcon name="first_page" className="text-[20px]" />
          </button>
          <button
            onClick={() => onSelectStep(Math.max(0, currentStepIdx - 1))}
            disabled={currentStepIdx === 0}
            title="Paso anterior"
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <GoogleIcon name="chevron_left" className="text-[20px]" />
          </button>

          <button
            onClick={onTogglePlay}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${isPlaying
                ? 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200/80 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40 dark:hover:bg-amber-500/30'
                : 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200/80 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40 dark:hover:bg-emerald-500/30'
              }`}
          >
            {isPlaying ? (
              <>
                <GoogleIcon name="pause" filled className="text-[18px]" />
                Pausar
              </>
            ) : (
              <>
                <GoogleIcon name="play_arrow" filled className="text-[18px]" />
                Reproducir
              </>
            )}
          </button>

          <button
            onClick={() => onSelectStep(Math.min(totalSteps - 1, currentStepIdx + 1))}
            disabled={currentStepIdx >= totalSteps - 1}
            title="Siguiente paso"
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <GoogleIcon name="chevron_right" className="text-[20px]" />
          </button>
          <button
            onClick={() => onSelectStep(totalSteps - 1)}
            disabled={currentStepIdx >= totalSteps - 1}
            title="Ir al final"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <GoogleIcon name="last_page" className="text-[20px]" />
          </button>
        </div>

        {/* Step Scrubber & Speed */}
        <div className="flex items-center gap-3 flex-1 min-w-[200px] justify-end">
          <input
            type="range"
            min={0}
            max={Math.max(0, totalSteps - 1)}
            value={currentStepIdx}
            onChange={(e) => onSelectStep(Number(e.target.value))}
            className="w-28 sm:w-44 accent-indigo-600 dark:accent-indigo-500 cursor-pointer"
            title="Desliza para viajar en la ejecución"
          />
          <span className="text-sm font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
            Paso <strong className="text-slate-900 dark:text-slate-100">{currentStepIdx + 1}</strong> / {totalSteps}
          </span>
          <select
            value={speed}
            onChange={(e) => onChangeSpeed(Number(e.target.value))}
            className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500 cursor-pointer"
            title="Velocidad de reproducción"
          >
            <option value={1400}>0.5x</option>
            <option value={800}>1x</option>
            <option value={400}>2x</option>
            <option value={180}>4x</option>
          </select>
        </div>
      </div>

      {/* Step Explanation Banner */}
      <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center gap-3">
        <span
          className={`px-3 py-1 text-xs font-semibold rounded-full border shrink-0 ${badge.className}`}
        >
          {badge.label}
        </span>
        <span className="text-xs sm:text-sm font-mono font-semibold text-amber-700 dark:text-amber-300/90 bg-amber-100 dark:bg-amber-500/10 px-2.5 py-0.5 rounded border border-amber-300 dark:border-amber-500/20 shrink-0">
          Línea {step.line}
        </span>
        <p className="text-base sm:text-lg text-slate-800 dark:text-slate-100 font-medium leading-snug">
          {step.description}
        </p>
      </div>

      {/* Main Graphical Visualization Area */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5 bg-slate-50/40 dark:bg-transparent">
        {/* 1D Arrays Section */}
        {step.arrays.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <GoogleIcon name="view_array" className="text-[18px] text-indigo-600 dark:text-indigo-400" />
              <span>Arreglos (1D)</span>
            </div>

            <div className="space-y-4">
              {step.arrays.map((arr) => (
                <div
                  key={arr.name}
                  className="bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 shadow-sm dark:shadow-none"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-base font-bold text-indigo-700 dark:text-indigo-300">
                        {arr.name}
                      </span>
                      <span className="text-sm font-mono font-semibold text-cyan-700 dark:text-cyan-300">
                        {arr.elementType}[{arr.length}]
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      .length = {arr.length}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-6 pb-1">
                    {arr.values.map((val, idx) => {
                      const mode = getCellHighlight(arr.name, [idx]);
                      const ptrs = getPointersFor(arr.name, 0, idx);

                      let cellStyle =
                        'bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700/80 text-slate-800 dark:text-slate-200';
                      if (mode === 'write') {
                        cellStyle =
                          'bg-emerald-100 dark:bg-emerald-500/20 border-emerald-500 dark:border-emerald-400 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/30 shadow-lg shadow-emerald-500/10 animate-cell-pop';
                      } else if (mode === 'read') {
                        cellStyle =
                          'bg-sky-100 dark:bg-sky-500/20 border-sky-500 dark:border-sky-400 text-sky-900 dark:text-sky-200 ring-2 ring-sky-500/30 shadow-lg shadow-sky-500/10';
                      } else if (mode === 'create') {
                        cellStyle =
                          'bg-indigo-100 dark:bg-indigo-500/15 border-indigo-500 dark:border-indigo-400/70 text-indigo-900 dark:text-indigo-200 animate-cell-pop';
                      }

                      return (
                        <div key={idx} className="relative flex flex-col items-center">
                          {/* Floating Index Pointers */}
                          {ptrs.length > 0 && (
                            <div className="absolute -top-7 flex items-center gap-1 whitespace-nowrap">
                              {ptrs.map((p, pIdx) => (
                                <span
                                  key={pIdx}
                                  className="px-2 py-0.5 text-xs font-mono font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400 dark:border-amber-500/40 rounded-md shadow-sm"
                                >
                                  {p.varName} ↓
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Cell Box */}
                          <div
                            className={`min-w-[4.5rem] h-[4.5rem] px-3.5 rounded-xl border-2 flex items-center justify-center font-mono text-xl font-bold transition-all duration-200 ${cellStyle}`}
                          >
                            <span className={val === null ? 'text-slate-400 dark:text-slate-500 italic text-sm' : ''}>
                              {formatCellValue(val)}
                            </span>
                          </div>

                          {/* Index Label */}
                          <span className="mt-1.5 text-xs sm:text-sm font-mono font-semibold text-slate-700 dark:text-slate-200">
                            [{idx}]
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 2D Matrices Section */}
        {step.matrices.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <GoogleIcon name="grid_on" className="text-[18px] text-violet-600 dark:text-violet-400" />
              <span>Matrices (2D)</span>
            </div>

            <div className="space-y-4">
              {step.matrices.map((mat) => (
                <div
                  key={mat.name}
                  className="bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/90 rounded-xl p-5 overflow-x-auto shadow-sm dark:shadow-none"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-base font-bold text-violet-700 dark:text-violet-300">
                        {mat.name}
                      </span>
                      <span className="text-sm font-mono font-semibold text-cyan-700 dark:text-cyan-300">
                        {mat.elementType}[{mat.rows}][{mat.cols}]
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {mat.rows} filas × {mat.cols} cols
                    </span>
                  </div>

                  <div className="inline-block">
                    {/* Column Headers */}
                    <div className="flex items-end mb-2 ml-16">
                      {Array.from({ length: mat.cols }).map((_, cIdx) => {
                        const colPtrs = getPointersFor(mat.name, 1, cIdx);
                        return (
                          <div
                            key={cIdx}
                            className="w-[4.5rem] mx-1 flex flex-col items-center justify-end"
                          >
                            {colPtrs.map((p, pIdx) => (
                              <span
                                key={pIdx}
                                className="mb-1 px-2 py-0.5 text-xs font-mono font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400 dark:border-amber-500/40 rounded"
                              >
                                {p.varName} ↓
                              </span>
                            ))}
                            <span className="text-xs sm:text-sm font-mono font-semibold text-slate-700 dark:text-slate-200">
                              [{cIdx}]
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Rows */}
                    <div className="space-y-2">
                      {mat.values.map((row, rIdx) => {
                        const rowPtrs = getPointersFor(mat.name, 0, rIdx);
                        const isRowHighlighted = rowPtrs.length > 0;

                        return (
                          <div key={rIdx} className="flex items-center">
                            {/* Row Header */}
                            <div className="w-16 pr-2.5 flex items-center justify-end gap-1 shrink-0">
                              {rowPtrs.map((p, pIdx) => (
                                <span
                                  key={pIdx}
                                  className="px-1.5 py-0.5 text-xs font-mono font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400 dark:border-amber-500/40 rounded"
                                >
                                  {p.varName}→
                                </span>
                              ))}
                              <span
                                className={`text-xs sm:text-sm font-mono font-semibold ${isRowHighlighted
                                    ? 'text-amber-600 dark:text-amber-300 font-bold'
                                    : 'text-slate-700 dark:text-slate-200'
                                  }`}
                              >
                                [{rIdx}]
                              </span>
                            </div>

                            {/* Cells */}
                            {row.map((val, cIdx) => {
                              const mode = getCellHighlight(mat.name, [rIdx, cIdx]);
                              const colPtrs = getPointersFor(mat.name, 1, cIdx);
                              const isCrosshair = isRowHighlighted || colPtrs.length > 0;

                              let cellStyle = isCrosshair
                                ? 'bg-slate-200/70 dark:bg-slate-800/90 border-slate-400 dark:border-slate-600 text-slate-900 dark:text-slate-200'
                                : 'bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700/80 text-slate-800 dark:text-slate-200';

                              if (mode === 'write') {
                                cellStyle =
                                  'bg-emerald-100 dark:bg-emerald-500/25 border-emerald-500 dark:border-emerald-400 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/30 animate-cell-pop';
                              } else if (mode === 'read') {
                                cellStyle =
                                  'bg-sky-100 dark:bg-sky-500/25 border-sky-500 dark:border-sky-400 text-sky-900 dark:text-sky-200 ring-2 ring-sky-500/30';
                              } else if (mode === 'create') {
                                cellStyle =
                                  'bg-violet-100 dark:bg-violet-500/15 border-violet-500 dark:border-violet-400/70 text-violet-900 dark:text-violet-200 animate-cell-pop';
                              }

                              return (
                                <div
                                  key={cIdx}
                                  className={`w-[4.5rem] h-16 mx-1 rounded-xl border-2 flex items-center justify-center font-mono text-xl font-bold transition-all duration-200 ${cellStyle}`}
                                >
                                  {formatCellValue(val)}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Scalar Variables Section */}
        {step.variables.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <GoogleIcon name="data_object" className="text-[18px] text-emerald-600 dark:text-emerald-400" />
              <span>Variables</span>
            </div>

            <div className="flex flex-wrap gap-3">
              {step.variables.map((v) => (
                <div
                  key={v.name}
                  className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl border font-mono text-base transition-all duration-200 ${v.changed
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 dark:border-emerald-400/60 text-emerald-900 dark:text-emerald-200 shadow-sm shadow-emerald-500/10'
                      : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                >
                  <span className="font-semibold text-cyan-700 dark:text-cyan-300">{v.type}</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">{v.name}</span>
                  <span className="text-slate-500 dark:text-slate-400">=</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-300">
                    {formatCellValue(v.value)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Legend */}
        {(step.arrays.length > 0 || step.matrices.length > 0) && (
          <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-slate-200 dark:border-slate-800/70 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-emerald-200 dark:bg-emerald-500/30 border border-emerald-500 dark:border-emerald-400" />
              Escritura (asignación)
            </span>
            <span className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-sky-200 dark:bg-sky-500/30 border border-sky-500 dark:border-sky-400" />
              Lectura (consulta)
            </span>
            <span className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-amber-200 dark:bg-amber-500/30 border border-amber-500 dark:border-amber-400" />
              Puntero de índice (ej. i, j)
            </span>
          </div>
        )}

      </div>

      {/* Console Output Panel (Raised & Larger for Projection) */}
      <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-950/90">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
            <GoogleIcon name="terminal" className="text-[18px] text-cyan-600 dark:text-cyan-400" />
            <span>Consola (System.out)</span>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            {step.consoleOutput.length} {step.consoleOutput.length === 1 ? 'línea' : 'líneas'}
          </span>
        </div>
        <div className="h-44 overflow-y-auto px-4 py-3 font-mono text-[15px] space-y-1.5">
          {step.consoleOutput.length === 0 ? (
            <span className="text-slate-400 dark:text-slate-600 italic">
              Sin salida en consola todavía...
            </span>
          ) : (
            step.consoleOutput.map((line, i) => (
              <div key={i} className="text-cyan-800 dark:text-cyan-200/95 flex items-start gap-2">
                <span className="text-slate-400 dark:text-slate-600 select-none">&gt;</span>
                <span>{line}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
