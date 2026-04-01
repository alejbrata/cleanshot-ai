import { useState, useEffect, useCallback } from 'react';
import { modelManager, type AIModelStatus } from '../core/ai/ModelManager';

export type { AIModelStatus };

/**
 * Hook to consume AI models' initialization state and progress.
 * 
 * FIXED (Audit v2):
 * - Uses subscribe/unsubscribe pattern instead of one-shot callback
 * - Properly cleans up listener on unmount
 * - retry() actually works now (ModelManager.retry resets to idle)
 */
export const useAIModels = () => {
  const [status, setStatus] = useState<AIModelStatus>(modelManager.status);
  const [progress, setProgress] = useState<number>(modelManager.progress);

  useEffect(() => {
    // Subscribe to all future status changes
    const unsubscribe = modelManager.subscribe((newStatus, newProgress) => {
      setStatus(newStatus);
      setProgress(newProgress);
    });

    // Kick off initialization if not already started
    if (modelManager.status === 'idle') {
      modelManager.initialize();
    }

    return unsubscribe;
  }, []);

  const retry = useCallback(() => {
    modelManager.retry();
  }, []);

  return {
    status,
    progress,
    isReady: status === 'ready',
    isDownloading: status === 'downloading',
    isClipLoading: status === 'clip-loading',
    isClipReady: modelManager.isClipReady(),
    isError: status === 'error',
    retry,
  };
};
