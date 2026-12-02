import React, { useRef } from 'react';
import { highlightJavaLine } from '../utils/javaHighlighter';
import { GoogleIcon } from './GoogleIcon';

interface CodeEditorProps {
  code: string;
  onChange: (newCode: string) => void;
  activeLine: number | null;
  errorLine?: number | null;
  errorMessage?: string | null;
  onRun: () => void;
  onReset: () => void;
  isExecuted: boolean;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  code,
  onChange,
  activeLine,
  errorLine,
  errorMessage,
  onRun,
  onReset,
  isExecuted,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLDivElement>(null);
  const syntaxRef = useRef<HTMLPreElement>(null);

  const lines = code.split('\n');

  const handleScroll = () => {
    if (!textareaRef.current) return;
    const { scrollTop, scrollLeft } = textareaRef.current;
    if (gutterRef.current) gutterRef.current.scrollTop = scrollTop;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = scrollTop;
      highlightRef.current.scrollLeft = scrollLeft;
    }
    if (syntaxRef.current) {
      syntaxRef.current.scrollTop = scrollTop;
      syntaxRef.current.scrollLeft = scrollLeft;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = code.substring(0, start) + '    ' + code.substring(end);
      onChange(next);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 4;
      });
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onRun();
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl dark:shadow-2xl transition-colors">
      {/* Editor Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-100/90 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-rose-500/85" />
            <span className="w-3 h-3 rounded-full bg-amber-500/85" />
            <span className="w-3 h-3 rounded-full bg-emerald-500/85" />
          </div>
          <div className="h-4 w-px bg-slate-300 dark:bg-slate-800 mx-1" />
          <GoogleIcon name="code" className="text-[20px] text-indigo-600 dark:text-indigo-400" />
          <span className="text-sm font-semibold tracking-wide text-slate-700 dark:text-slate-200">
            Main.java
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isExecuted && (
            <button
              onClick={onReset}
              title="Reiniciar ejecución"
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <GoogleIcon name="restart_alt" className="text-[18px]" />
              Reiniciar
            </button>
          )}
          <button
            onClick={onRun}
            className="flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-lg shadow-lg shadow-indigo-500/25 transition-all cursor-pointer active:scale-95"
          >
            <GoogleIcon name="play_arrow" filled className="text-[18px]" />
            Ejecutar Paso a Paso
          </button>
        </div>
      </div>

      {/* Editor Body */}
      <div className="relative flex flex-1 overflow-hidden bg-slate-50/70 dark:bg-slate-950/75">
        {/* Line Numbers Gutter */}
        <div
          ref={gutterRef}
          className="w-14 py-4 bg-slate-100/80 dark:bg-slate-900/50 border-r border-slate-200 dark:border-slate-800/80 text-right select-none overflow-hidden shrink-0"
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const isActive = activeLine === lineNum;
            const isError = errorLine === lineNum;
            return (
              <div
                key={lineNum}
                className={`px-2.5 h-8 leading-8 text-sm font-mono flex items-center justify-end gap-1 transition-colors ${isError
                    ? 'text-rose-600 dark:text-rose-400 font-bold bg-rose-500/15'
                    : isActive
                      ? 'text-amber-600 dark:text-amber-300 font-bold bg-indigo-500/15 dark:bg-indigo-500/20'
                      : 'text-slate-400 dark:text-slate-600'
                  }`}
              >
                {isActive && <span className="text-[11px] text-amber-500 dark:text-amber-400">▶</span>}
                <span>{lineNum}</span>
              </div>
            );
          })}
        </div>

        {/* Code Area + Active Line Overlay + Syntax Highlighting */}
        <div className="relative flex-1 overflow-hidden">
          {/* Line Highlight Backdrop */}
          <div
            ref={highlightRef}
            aria-hidden="true"
            className="absolute inset-0 py-4 pointer-events-none overflow-hidden"
          >
            {lines.map((_, idx) => {
              const lineNum = idx + 1;
              const isActive = activeLine === lineNum;
              const isError = errorLine === lineNum;
              return (
                <div
                  key={lineNum}
                  className={`h-8 w-full transition-colors duration-150 ${isError
                      ? 'bg-rose-500/15 border-l-3 border-rose-500'
                      : isActive
                        ? 'bg-indigo-500/12 dark:bg-indigo-500/20 border-l-3 border-amber-500 dark:border-amber-400'
                        : ''
                    }`}
                />
              );
            })}
          </div>

          {/* Syntax Highlighted Layer */}
          <pre
            ref={syntaxRef}
            aria-hidden="true"
            className="absolute inset-0 z-[5] py-4 px-4 m-0 font-mono font-normal tracking-normal text-[17px] leading-8 pointer-events-none overflow-hidden whitespace-pre [font-variant-ligatures:none] [tab-size:4]"
          >
            {lines.map((line, idx) => (
              <div key={idx} className="h-8 leading-8">
                {highlightJavaLine(line)}
              </div>
            ))}
          </pre>

          {/* Editable Transparent Textarea */}
          <textarea
            ref={textareaRef}
            value={code}
            onChange={(e) => onChange(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap="off"
            placeholder="Escribe tu código Java aquí..."
            className="relative z-10 w-full h-full py-4 px-4 bg-transparent text-transparent font-mono font-normal tracking-normal text-[17px] leading-8 resize-none focus:outline-none whitespace-pre overflow-auto caret-indigo-600 dark:caret-indigo-400 selection:bg-indigo-500/25 [font-variant-ligatures:none] [tab-size:4]"
          />
        </div>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div className="flex items-start gap-2.5 px-4 py-3 bg-rose-50 dark:bg-rose-950/70 border-t border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 text-sm">
          <GoogleIcon name="error" className="text-[18px] text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-rose-800 dark:text-rose-300">
              {errorLine ? `Error en la línea ${errorLine}: ` : 'Error: '}
            </span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {/* Footer Hint */}
      <div className="px-4 py-2.5 bg-slate-100/80 dark:bg-slate-900/70 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Soporta: public class, main, int[], int[][], for, for-each, while, if/else, System.out.println</span>
        <span className="hidden sm:inline font-medium">Ctrl/Cmd + Enter</span>
      </div>
    </div>
  );
};
