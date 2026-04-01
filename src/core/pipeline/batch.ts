import { db, type ImageRecord } from '../../db/schema';
import { classifyImage } from '../classifier/inference';
import { createInitialRecord, generateContentHash } from '../../utils/file';
import { purgeEngine } from './purger';

export type ProgressCallback = (processed: number, total: number, currentFile?: string) => void;

/**
 * Orchestrator for processing batches of images.
 * Designed to be memory-efficient and maintain UI responsiveness.
 */
export class BatchProcessor {
  private isRunning = false;
  private stopRequested = false;

  /**
   * Main entry point to ingest and process a list of files.
   *
   * @param files - Array of File objects (limit 50 recommended)
   * @param onProgress - Callback for UI updates
   */
  async process(files: File[], onProgress: ProgressCallback) {
    if (this.isRunning) return;
    this.isRunning = true;
    this.stopRequested = false;

    const total = files.length;
    let processedCount = 0;

    // 1. Initial Ingestion (Fast: generate thumbnails and save to Dexie)
    const initialIds: number[] = [];
    for (const file of files) {
      if (this.stopRequested) break;

      // Content-based deduplication with filename fallback for records
      // that were added before the contentHash index (schema v5).
      const contentHash = await generateContentHash(file);
      const existingRecord =
        await db.images.where('contentHash').equals(contentHash).first() ??
        await db.images.where('fileName').equals(file.name).first();

      if (existingRecord) {
        console.warn(`[BatchProcessor] Duplicado omitido (hash): ${file.name}`);
        processedCount++;
        onProgress(processedCount, total * 2, `Omitiendo duplicado ${file.name}...`);
        await this.yieldToMain();
        continue;
      }

      // Pass pre-computed hash to avoid recomputing inside createInitialRecord
      const record = await createInitialRecord(file, contentHash);
      const id = await db.images.add(record as ImageRecord);
      initialIds.push(id as number);

      processedCount++;
      onProgress(processedCount, total * 2, `Ingestando ${file.name}...`);
      await this.yieldToMain();
    }

    // 2. Heavy Analysis (Slower: Laplacian + AI)
    let analyzedCount = 0;
    for (const id of initialIds) {
      if (this.stopRequested) break;

      const record = await db.images.get(id);
      if (!record) continue;

      try {
        const canvas = await this.blobToCanvas(record.thumbnail);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context failed');

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

        // Pass filename + MIME type to improve metadata-based classification
        const result = await classifyImage(imageData, canvas, record.fileName, record.fileType);

        await db.images.update(id, {
          classification: result,
          processed: true,
        });
      } catch (error) {
        console.error(`[BatchProcessor] Error procesando imagen ${id}:`, error);
      }

      analyzedCount++;
      onProgress(total + analyzedCount, total * 2, `Analizando ${record.fileName}...`);
      await this.yieldToMain();
    }

    // 3. Post-analysis: Smart Purge evaluation
    await purgeEngine.evaluateRules();

    this.isRunning = false;
  }

  stop() {
    this.stopRequested = true;
  }

  get running() {
    return this.isRunning;
  }

  private async yieldToMain() {
    return new Promise(resolve => requestAnimationFrame(resolve));
  }

  private async blobToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          resolve(canvas);
        } else {
          reject('Canvas context failed');
        }
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => {
        URL.revokeObjectURL(img.src);
        reject('Image load failed');
      };
      img.src = URL.createObjectURL(blob);
    });
  }
}

export const batchProcessor = new BatchProcessor();
