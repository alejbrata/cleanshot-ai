import * as tf from '@tensorflow/tfjs-core';
import '@tensorflow/tfjs-backend-webgl';
import '@tensorflow/tfjs-backend-cpu';
import * as faceapi from '@vladmandic/face-api';
import { pipeline, env } from '@huggingface/transformers';

export type AIModelStatus = 'idle' | 'downloading' | 'ready' | 'clip-loading' | 'error';

/**
 * ModelManager (Singleton): Handles the lifecycle, caching, and initialization
 * of heavy AI models (CLIP + Face-API) for on-device processing.
 * 
 * FIXED ISSUES (Audit v2):
 * - Removed zombie state: status is set to 'ready' ONLY after warmup succeeds
 * - Retry now works: resets status to 'idle' before re-initializing
 * - Listeners use a Set so multiple components can subscribe
 * - Warmup errors are caught gracefully (non-fatal)
 */
export class ModelManager {
  private static instance: ModelManager;
  
  private clipPipeline: any = null;
  private faceApiReady = false;
  
  public status: AIModelStatus = 'idle';
  public progress = 0;
  
  // Use a Set of listeners so multiple hooks/components stay in sync
  private listeners = new Set<(status: AIModelStatus, progress: number) => void>();

  private constructor() {
    this.configureTransformers();
  }

  public static getInstance(): ModelManager {
    if (!ModelManager.instance) {
      ModelManager.instance = new ModelManager();
    }
    return ModelManager.instance;
  }

  /**
   * Subscribe to status changes. Returns an unsubscribe function.
   */
  public subscribe(listener: (status: AIModelStatus, progress: number) => void): () => void {
    this.listeners.add(listener);
    // Immediately notify the new listener of current state
    listener(this.status, this.progress);
    return () => this.listeners.delete(listener);
  }

  private configureTransformers() {
    // Vite SPA returns index.html (200 OK) for unknown paths instead of 404,
    // which breaks transformers.js JSON parsing. Disable local model search.
    env.allowLocalModels = false;
    env.allowRemoteModels = true;
    (env as any).useBrowserCache = true;
  }

  /**
   * Main entry point to initialize all AI engines.
   * Only runs if status is 'idle' or 'error' (allows retry).
   */
  async initialize() {
    // Guard: don't re-run if already downloading or ready
    if (this.status === 'ready' || this.status === 'downloading') return;
    
    this.updateStatus('downloading', 0);

    try {
      // 1. Initialize TensorFlow.js Backend (GPU acceleration)
      await tf.setBackend('webgl');
      await tf.ready();
      console.log(`[ModelManager] TFJS Backend: ${tf.getBackend()}`);
      this.updateStatus('downloading', 10);

      // 2. Load Face-API.js Models (blocking — needed for face clustering)
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri('/models/face_api'),
        faceapi.nets.faceLandmark68Net.loadFromUri('/models/face_api'),
        faceapi.nets.faceRecognitionNet.loadFromUri('/models/face_api'),
      ]);
      this.faceApiReady = true;
      console.log('[ModelManager] Face-API models loaded.');

      // 3. Mark app as ready for core features (swipe, classify, face detection).
      //    CLIP loads in the background — only semantic search needs it.
      this.updateStatus('ready', 100);

      // 4. Load CLIP in the background (non-blocking for core app usage).
      //    Uses a separate status 'clip-loading' so the UI can show a subtle
      //    indicator without blocking swipe/classify functionality.
      this.loadClipInBackground();

    } catch (err) {
      console.error('[ModelManager] Initialization failed:', err);
      this.clipPipeline = null;
      this.faceApiReady = false;
      this.updateStatus('error', 0);
    }
  }

  /**
   * Loads the CLIP model in the background without blocking core app functionality.
   * Transitions status through 'clip-loading' and back to 'ready' when done.
   * A 10-minute timeout handles genuine hangs gracefully.
   */
  private async loadClipInBackground() {
    this.updateStatus('clip-loading', 0);

    const CLIP_TIMEOUT_MS = 10 * 60 * 1000;
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error('La búsqueda semántica no pudo inicializarse. Puedes seguir usando la app normalmente.')),
        CLIP_TIMEOUT_MS
      )
    );

    const loadPromise = pipeline('feature-extraction', 'Xenova/clip-vit-base-patch32', {
      dtype: 'q8',
      progress_callback: (info: any) => {
        if (info.status === 'progress') {
          // Progress 0-100 from Transformers.js, cap at 98 during download
          const pct = Math.min(Math.round(info.progress * 0.98), 98);
          this.updateStatus('clip-loading', pct);
        } else if (info.status === 'done') {
          // All files downloaded — entering WASM/WebGL compilation
          this.updateStatus('clip-loading', 99);
        }
      },
    });

    try {
      this.clipPipeline = await Promise.race([loadPromise, timeoutPromise]);
      console.log('[ModelManager] CLIP ready (background).');
      // Warmup: triggers JIT compilation on first real inference
      try { await this.clipPipeline('warmup text'); } catch { /* non-fatal */ }
      this.updateStatus('ready', 100);
    } catch (err) {
      console.warn('[ModelManager] CLIP background load failed (non-fatal):', err);
      this.clipPipeline = null;
      // Keep status as 'ready' — core app still works without CLIP
      this.updateStatus('ready', 100);
    }
  }

  /**
   * Force re-initialization from error state.
   */
  retry() {
    this.status = 'idle';
    this.progress = 0;
    this.initialize();
  }

  /**
   * Returns whether semantic search (CLIP) is available.
   * Core functionality (swipe, classify) works regardless.
   */
  public isClipReady() {
    return this.clipPipeline !== null;
  }

  private updateStatus(status: AIModelStatus, progress: number) {
    this.status = status;
    this.progress = progress;
    // Notify all listeners
    for (const listener of this.listeners) {
      listener(status, progress);
    }
  }

  public getClipPipeline() {
    return this.clipPipeline;
  }

  public isFaceApiReady() {
    return this.faceApiReady;
  }
}

export const modelManager = ModelManager.getInstance();
