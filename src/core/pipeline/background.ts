import { Device } from '@capacitor/device';
import { Network } from '@capacitor/network';
import { Capacitor } from '@capacitor/core';
import * as faceapi from '@vladmandic/face-api';
import { db } from '../../db/schema';
import { modelManager } from '../ai/ModelManager';
import { FaceManager } from '../ai/FaceManager';

/**
 * Background Processor: Orchestrates heavy AI tasks (embeddings, clustering)
 * only when conditions are optimal (On-Charging & Wi-Fi).
 */
export class BackgroundProcessor {
  private isRunning = false;
  private checkInterval: NodeJS.Timeout | null = null;

  /**
   * Starts monitoring power and network to decide when to process.
   */
  startMonitoring() {
    this.evaluateConditions(); // Force immediate check whenever requested
    if (this.checkInterval) return;
    
    // Check every 30 seconds
    this.checkInterval = setInterval(() => this.evaluateConditions(), 30000);
    
    // Listen for network changes
    Network.addListener('networkStatusChange', () => this.evaluateConditions());
  }

  stopMonitoring() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  private async evaluateConditions() {
    try {
      const battery = await Device.getBatteryInfo();
      const network = await Network.getStatus();
      const isWeb = Capacitor.getPlatform() === 'web';

      // Bypass constraints for local browser testing
      const isCharging = isWeb || battery.isCharging || battery.batteryLevel === 1.0;
      const isWifi = isWeb || network.connectionType === 'wifi';

      console.log(`[BackgroundProcessor] Status: Charging=${isCharging}, Wi-Fi=${isWifi}`);

      if (isCharging && isWifi && modelManager.status === 'ready') {
        this.runIndexPipeline();
      } else {
        this.pausePipeline();
      }
    } catch (err) {
      console.error('Failed to evaluate background conditions:', err);
    }
  }

  private async runIndexPipeline() {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('🚀 [BackgroundProcessor] Starting heavy indexing...');

    try {
      const clipPipeline = modelManager.getClipPipeline();
      if (!clipPipeline) {
        console.warn('⚠️ [BackgroundProcessor] Models not loaded yet');
        this.isRunning = false;
        return;
      }

      // 1. Encontrar elementos no indexados de forma correcta (filtrando booleanos o undefined)
      const pending = await db.images
        .filter(img => img.isIndexed === false || img.isIndexed === undefined)
        .limit(10)
        .toArray();

      for (const record of pending) {
        const isWeb = Capacitor.getPlatform() === 'web';
        const battery = await Device.getBatteryInfo();
        if (!isWeb && !battery.isCharging) break;

        console.log(`[BackgroundProcessor] Generating Embedding for: ${record.fileName}`);
        
        // 2. Ejecutar inferencia CLIP Semántica
        const imgUrl = URL.createObjectURL(record.thumbnail);
        try {
          const output = await clipPipeline(imgUrl, { pooling: 'mean', normalize: true });
          const embedding = Array.from(output.data) as number[];

          // 3. Ejecutar Face-API (Reconocimiento Facial)
          let personIds: number[] = [];
          let faceDescriptors: number[][] = [];
          
          if (modelManager.isFaceApiReady()) {
            const imgEl = document.createElement('img');
            imgEl.src = imgUrl; // Aprovechamos la URL ya cargada
            await new Promise(r => { imgEl.onload = r; });
            
            const detections = await faceapi.detectAllFaces(imgEl, new faceapi.SsdMobilenetv1Options())
              .withFaceLandmarks()
              .withFaceDescriptors();

            if (detections.length > 0) {
              const sourceCanvas = faceapi.createCanvasFromMedia(imgEl);
              
              for (const det of detections) {
                const cropBlob = await FaceManager.createFaceCrop(sourceCanvas, det.detection);
                const pId = await FaceManager.clusterFace(det.descriptor, cropBlob);
                personIds.push(pId);
                faceDescriptors.push(Array.from(det.descriptor));
              }
            }
          }

          // 4. Actualizar base de datos Dexie
          await db.images.update(record.id!, {
            isIndexed: true,
            autoTags: ['Auto-Indexado'], 
            imageEmbedding: embedding,
            personIds: personIds,
            faceDescriptors: faceDescriptors
          });
        } catch (inferenceErr) {
          console.error(`[BackgroundProcessor] Inferencia fallida para ${record.fileName}:`, inferenceErr);
        } finally {
          URL.revokeObjectURL(imgUrl);
        }
      }
    } catch (err) {
      console.error('Background pipeline error:', err);
    } finally {
      this.isRunning = false;
    }
  }

  private pausePipeline() {
    if (this.isRunning) {
      console.log('⏸️ [BackgroundProcessor] Battery disconnected or off Wi-Fi. Pausing...');
      // En una implementación real, dispararíamos un flag de cancelación
    }
  }
}

export const backgroundProcessor = new BackgroundProcessor();
