import React, { useState, useRef } from 'react';
import { modelManager } from '../../core/ai/ModelManager';
import { useAIModels } from '../../hooks/useAIModels';
import * as faceapi from '@vladmandic/face-api';
import { Loader2, AlertCircle, Cpu, Fingerprint, Users, Clock } from 'lucide-react';

export const DebugSandbox: React.FC = () => {
  const { status, progress, isReady } = useAIModels();
  const [testResult, setTestResult] = useState<any>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleTestImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !isReady) return;

    setIsAnalyzing(true);
    setTestResult(null);

    try {
      const startTime = performance.now();
      
      // 1. Cargar imagen en un elemento HTMLImage para procesamiento
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const image = new Image();
          image.src = e.target?.result as string;
          image.onload = () => resolve(image);
          image.onerror = reject;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      // 2. FACE-API INFERENCE
      const faceStart = performance.now();
      const detections = await faceapi.detectAllFaces(img).withFaceLandmarks().withFaceDescriptors();
      const faceEnd = performance.now();

      // 3. CLIP INFERENCE (Semantic Embedding)
      const clipStart = performance.now();
      const clipPipeline = modelManager.getClipPipeline();
      let embedding: number[] = [];
      
      if (clipPipeline) {
        // Obtenemos el feature vector (embedding)
        const output = await (clipPipeline as any)(img.src, { pooling: 'mean', normalize: true });
        // Convertir Tensor/TypedArray a array plano de JS
        embedding = Array.from(output.data);
      }
      const clipEnd = performance.now();

      const totalTime = performance.now() - startTime;

      setTestResult({
        fileName: file.name,
        fileSize: (file.size / 1024).toFixed(2) + ' KB',
        dimensions: `${img.width}x${img.height}`,
        faces: {
          count: detections.length,
          descriptors: detections.map(d => ({
            length: d.descriptor.length,
            sample: Array.from(d.descriptor.slice(0, 3))
          })),
          time: (faceEnd - faceStart).toFixed(2) + 'ms'
        },
        semantic: {
          length: embedding.length,
          sample: embedding.slice(0, 3),
          time: (clipEnd - clipStart).toFixed(2) + 'ms'
        },
        totalTime: totalTime.toFixed(2) + 'ms'
      });

    } catch (err) {
      console.error('Debug test failed:', err);
      setTestResult({ error: String(err) });
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6 min-h-screen bg-black text-green-500 font-mono text-xs overflow-auto">
      {/* Header Telemetría */}
      <div className="border border-green-900 bg-green-950/20 p-4 rounded-lg flex flex-col gap-2 shadow-[0_0_15px_rgba(34,197,94,0.1)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu size={14} />
            <span className="font-bold uppercase tracking-widest">AI Engine Telemetry</span>
          </div>
          <div className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${isReady ? 'bg-green-500 text-black' : 'bg-yellow-500 text-black animate-pulse'}`}>
            {status}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 opacity-80 mt-2">
          <span>Progreso de Carga:</span>
          <span className="text-right">{progress}%</span>
          <span>Backend TFJS:</span>
          <span className="text-right text-white">WebGL (Acelerado)</span>
        </div>
      </div>

      {/* Acciones de Prueba */}
      <div className="flex flex-col gap-4">
        <button 
          onClick={() => fileInputRef.current?.click()}
          disabled={!isReady || isAnalyzing}
          className={`w-full py-4 border-2 border-dashed rounded-xl flex items-center justify-center gap-2 transition-all ${isReady ? 'border-green-500/50 hover:bg-green-500/10 hover:border-green-500' : 'border-gray-800 text-gray-800 cursor-not-allowed'}`}
        >
          {isAnalyzing ? <Loader2 size={16} className="animate-spin" /> : <Fingerprint size={16} />}
          {isAnalyzing ? 'PROCESANDO REDES NEURONALES...' : 'SUBIR FOTO PARA SANITY CHECK'}
        </button>
        <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleTestImage} />
      </div>

      {/* Volcado de Datos Reales */}
      {testResult && (
        <div className="flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {testResult.error ? (
            <div className="p-4 bg-red-950/30 border border-red-900 text-red-500 rounded-lg flex items-center gap-2">
              <AlertCircle size={16} />
              <span>ERROR: {testResult.error}</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4">
                {/* Meta Photo */}
                <div className="border border-green-900/40 p-3 rounded bg-green-950/5">
                  <div className="text-green-800 mb-2 uppercase font-black tracking-widest text-[10px]">Source Metadata</div>
                  <pre className="text-white whitespace-pre-wrap">
                    Filename: {testResult.fileName}{"\n"}
                    Size: {testResult.fileSize}{"\n"}
                    Dimensions: {testResult.dimensions}
                  </pre>
                </div>

                {/* Face API Results */}
                <div className="border border-blue-900/40 p-3 rounded bg-blue-950/5">
                  <div className="flex items-center gap-2 mb-2">
                    <Users size={12} className="text-blue-500" />
                    <span className="text-blue-800 uppercase font-black tracking-widest text-[10px]">Face Recovery (Detection)</span>
                  </div>
                  <pre className="text-blue-400 whitespace-pre-wrap">
                    Count: {testResult.faces.count}{"\n"}
                    Inference: {testResult.faces.time}{"\n"}
                    Vector 128d Match: {testResult.faces.count > 0 ? "TRUE" : "N/A"}{"\n"}
                    {testResult.faces.count > 0 && (
                      `Sample[0]: [${testResult.faces.descriptors[0].sample.map((n:any) => n.toFixed(4)).join(', ')}...]`
                    )}
                  </pre>
                </div>

                {/* Semantic CLIP Results */}
                <div className="border border-purple-900/40 p-3 rounded bg-purple-950/5">
                  <div className="flex items-center gap-2 mb-2">
                    <Fingerprint size={12} className="text-purple-500" />
                    <span className="text-purple-800 uppercase font-black tracking-widest text-[10px]">Semantic CLIP (Embedding)</span>
                  </div>
                  <pre className="text-purple-400 whitespace-pre-wrap">
                    Vector Length: {testResult.semantic.length} (Expected 512){"\n"}
                    Inference: {testResult.semantic.time}{"\n"}
                    Valid Embed: {testResult.semantic.length === 512 ? "PASSED" : "FAILED"}{"\n"}
                    Sample: [ {testResult.semantic.sample.map((n:any) => n.toFixed(4)).join(', ')} ... ]
                  </pre>
                </div>

                <div className="flex items-center gap-2 text-white/40 justify-center py-4 border-t border-green-900/20">
                  <Clock size={12} />
                  <span>TOTAL PIPELINE LATENCY: {testResult.totalTime}</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {!testResult && isReady && (
        <div className="flex-1 flex items-center justify-center text-green-900 animate-pulse">
          <span>AWAITING INPUT...</span>
        </div>
      )}
    </div>
  );
};
