import { useState, useCallback } from 'react';
import { batchProcessor } from '../core/pipeline/batch';
import { backgroundProcessor } from '../core/pipeline/background';

export interface BatchState {
  isProcessing: boolean;
  progress: number;
  total: number;
  currentTask: string;
}

/**
 * Custom hook to control and provide UI status for the Batch Processing Pipeline.
 */
export const useBatchProcessor = () => {
  const [state, setState] = useState<BatchState>({
    isProcessing: false,
    progress: 0,
    total: 0,
    currentTask: ''
  });

  const startProcessing = useCallback(async (files: File[]) => {
    // Límite estricto de 50 archivos
    const safeFiles = files.slice(0, 50);
    const hasMore = files.length > 50;

    setState({
      isProcessing: true,
      progress: 0,
      total: safeFiles.length * 2,
      currentTask: hasMore 
        ? 'Aviso: Limitando a las primeras 50 fotos...' 
        : 'Iniciando procesamiento...'
    });

    try {
      await batchProcessor.process(safeFiles, (processed, total, currentTask) => {
        setState(prev => ({
          ...prev,
          progress: processed,
          total,
          currentTask: currentTask || prev.currentTask
        }));
      });
    } catch (error) {
      console.error('Batch processing failed:', error);
      setState(prev => ({
        ...prev,
        currentTask: 'Error en el procesamiento'
      }));
    } finally {
      setState(prev => ({
        ...prev,
        isProcessing: false,
        currentTask: 'Completado'
      }));

      // Iniciar indexación en segundo plano de inmediato para experiencia casi instantánea en pruebas web
      setTimeout(() => {
        backgroundProcessor.startMonitoring();
      }, 500);

    }
  }, []);

  const stopProcessing = useCallback(() => {
    batchProcessor.stop();
  }, []);

  return {
    ...state,
    startProcessing,
    stopProcessing
  };
};
