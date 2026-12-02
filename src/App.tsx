import { useEffect, useState, useCallback } from 'react';
import { GoogleIcon } from './components/GoogleIcon';
import { CODE_PRESETS, CodePreset } from './data/presets';
import { executeJavaCode } from './engine/interpreter';
import { ExecutionStep } from './engine/types';
import { CodeEditor } from './components/CodeEditor';
import { VisualizerPanel } from './components/VisualizerPanel';

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('javaviz-theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [selectedPresetId, setSelectedPresetId] = useState<string>(CODE_PRESETS[0].id);
  const [code, setCode] = useState<string>(CODE_PRESETS[0].code);
  const [steps, setSteps] = useState<ExecutionStep[]>([]);
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(800);
  const [error, setError] = useState<{ message: string; line?: number } | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('javaviz-theme', theme);
  }, [theme]);

  const runCode = useCallback((sourceCode: string, autoPlay = false) => {
    const result = executeJavaCode(sourceCode);
    if (result.success) {
      setSteps(result.steps);
      setCurrentStepIdx(0);
      setError(null);
      setIsPlaying(autoPlay);
    } else {
      setSteps([]);
      setCurrentStepIdx(0);
      setIsPlaying(false);
      setError(result.error ?? { message: 'Error desconocido' });
    }
  }, []);

  // Run initial preset on mount
  useEffect(() => {
    runCode(CODE_PRESETS[0].code, false);
  }, [runCode]);

  // Auto-play timer
  useEffect(() => {
    if (!isPlaying || steps.length === 0) return;

    if (currentStepIdx >= steps.length - 1) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setCurrentStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
    }, speed);

    return () => window.clearTimeout(timer);
  }, [isPlaying, currentStepIdx, steps.length, speed]);

  const handleSelectPreset = (preset: CodePreset) => {
    setSelectedPresetId(preset.id);
    setCode(preset.code);
    runCode(preset.code, false);
  };

  const handleCodeChange = (newCode: string) => {
    setCode(newCode);
    if (error) setError(null);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentStepIdx(0);
  };

  const handleSelectStep = (idx: number) => {
    setIsPlaying(false);
    setCurrentStepIdx(idx);
  };

  const handleTogglePlay = () => {
    if (currentStepIdx >= steps.length - 1) {
      setCurrentStepIdx(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((p) => !p);
    }
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const activeLine = steps.length > 0 ? steps[currentStepIdx]?.line ?? null : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200">
      {/* Subtle Ambient Background (Dark Mode) */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden hidden dark:block">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-violet-600/10 rounded-full blur-3xl" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-950/80 backdrop-blur-md transition-colors">
        <div className="max-w-[1800px] mx-auto px-4 sm:px-6 py-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/25 shrink-0">
                <GoogleIcon name="data_object" className="text-[24px] text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    JavaViz
                  </h1>
                  <span className="px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider bg-indigo-100 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-500/30 rounded-full">
                    Arreglos & Matrices
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Escribe código Java y observa paso a paso cómo se transforma la memoria
                </p>
              </div>
            </div>

            {/* Theme Toggle (Visible on mobile right) */}
            <button
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="xl:hidden flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <GoogleIcon name="light_mode" className="text-[18px] text-amber-400" />
              ) : (
                <GoogleIcon name="dark_mode" className="text-[18px] text-indigo-600" />
              )}
              <span>{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>
            </button>
          </div>

          {/* Preset Selector + Theme Toggle */}
          <div className="flex items-center gap-3 overflow-x-auto pb-1 xl:pb-0">
            <div className="flex items-center gap-2">
              {CODE_PRESETS.map((preset) => {
                const isSelected = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => handleSelectPreset(preset)}
                    title={preset.description}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-all cursor-pointer border ${isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-500/50 shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                  >
                    <GoogleIcon name="layers" className="text-[16px] opacity-80" />
                    {preset.title}
                  </button>
                );
              })}
            </div>

            {/* Theme Toggle (Desktop) */}
            <button
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="hidden xl:flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer shrink-0 ml-1"
            >
              {theme === 'dark' ? (
                <>
                  <GoogleIcon name="light_mode" className="text-[18px] text-amber-400" />
                  <span>Claro</span>
                </>
              ) : (
                <>
                  <GoogleIcon name="dark_mode" className="text-[18px] text-indigo-600" />
                  <span>Oscuro</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="relative z-10 flex-1 max-w-[1800px] w-full mx-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-5 min-h-[720px] lg:h-[calc(100vh-84px)]">
        {/* Left: Java Code Editor */}
        <div className="h-[500px] lg:h-full min-h-0">
          <CodeEditor
            code={code}
            onChange={handleCodeChange}
            activeLine={activeLine}
            errorLine={error?.line ?? null}
            errorMessage={error?.message ?? null}
            onRun={() => runCode(code, true)}
            onReset={handleReset}
            isExecuted={steps.length > 0}
          />
        </div>

        {/* Right: Graphical Step-by-Step Visualizer */}
        <div className="h-[600px] lg:h-full min-h-0">
          <VisualizerPanel
            steps={steps}
            currentStepIdx={currentStepIdx}
            onSelectStep={handleSelectStep}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            speed={speed}
            onChangeSpeed={setSpeed}
            hasError={Boolean(error)}
          />
        </div>
      </main>
    </div>
  );
}

export default App;
