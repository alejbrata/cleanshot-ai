import React, { useRef, useState, useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { MainShell } from './components/layout/MainShell';
import { useBatchProcessor } from './hooks/useBatchProcessor';
import { SwipeGallery } from './components/features/SwipeGallery';
import { Dashboard } from './components/features/Dashboard';
import { TrashView } from './components/features/TrashView';
import { SettingsModal } from './components/features/SettingsModal';
import { DebugSandbox } from './components/features/DebugSandbox';
import { backgroundProcessor } from './core/pipeline/background';

type View = 'dashboard' | 'swipe' | 'trash' | 'debug';

function App() {
  const [view, setView] = useState<View>('dashboard');
  const [showSettings, setShowSettings] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { isProcessing, progress, total, startProcessing, stopProcessing } = useBatchProcessor();

  // Register the native batch hook used by Dashboard's native gallery path
  useEffect(() => {
    (window as any).__START_BATCH__ = (files: File[]) => startProcessing(files);
    return () => { delete (window as any).__START_BATCH__; };
  }, [startProcessing]);

  useEffect(() => {
    backgroundProcessor.startMonitoring();
    return () => backgroundProcessor.stopMonitoring();
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      await startProcessing(files);
    }
    // Reset input so the same files can be re-selected
    e.target.value = '';
  };

  const handleStartAnalysis = () => fileInputRef.current?.click();

  // Double-tap on dashboard header area to open debug sandbox
  const handleDebugTrigger = () => setView('debug');

  return (
    <>
      <MainShell
        currentView={view}
        onViewChange={setView}
        onOpenSettings={() => setShowSettings(true)}
      >
        {/* Hidden file input for web fallback */}
        <input
          type="file"
          ref={fileInputRef}
          multiple
          accept="image/*,application/pdf"
          className="hidden"
          onChange={handleFileChange}
        />

        {view === 'dashboard' && (
          <div onDoubleClick={handleDebugTrigger}>
            <Dashboard
              onStartAnalysis={handleStartAnalysis}
              onViewSwipe={() => setView('swipe')}
              onStopProcessing={stopProcessing}
              isProcessing={isProcessing}
              progress={progress}
              total={total}
            />
          </div>
        )}

        {view === 'swipe' && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-500">
            <SwipeGallery />
          </div>
        )}

        {view === 'trash' && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-500">
            <TrashView />
          </div>
        )}

        {view === 'debug' && (
          <div className="animate-in fade-in slide-in-from-top-4 duration-500">
            <DebugSandbox />
          </div>
        )}
      </MainShell>

      {/* Settings modal (outside MainShell to cover full screen) */}
      <AnimatePresence>
        {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      </AnimatePresence>
    </>
  );
}

export default App;
