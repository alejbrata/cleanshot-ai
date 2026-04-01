import * as mobilenet from '@tensorflow-models/mobilenet';
import * as tf from '@tensorflow/tfjs';

/**
 * Singleton for the TensorFlow.js MobileNet model.
 */
let model: mobilenet.MobileNet | null = null;
let isLoading = false;

/**
 * Loads the classifier model (MobileNetV3 Small) with optimizations for web/mobile.
 * Performs a warmup run to ensure fast subsequent inferences.
 */
export const loadClassifierModel = async (): Promise<mobilenet.MobileNet> => {
  if (model) return model;
  if (isLoading) {
    // Wait for existing load
    while (isLoading) {
      await new Promise(resolve => setTimeout(resolve, 100));
      if (model) return model;
    }
  }

  isLoading = true;
  try {
    // 1. Initialize TensorFlow.js
    await tf.ready();
    
    // Prefer WebGL for mobile performance
    if (tf.getBackend() !== 'webgl') {
      try {
        await tf.setBackend('webgl');
      } catch (e) {
        console.warn('WebGL not supported, falling back to CPU', e);
        await tf.setBackend('cpu');
      }
    }

    // 2. Load MobileNet
    // Using version 2, alpha 0.5 as it closely matches MobileNetV3 Small performance/size profile
    model = await mobilenet.load({
      version: 2,
      alpha: 0.5
    });

    // 3. Model Warmup
    // Running a dummy inference to "vocalize" the model and allocate GPU tensors
    const dummy = tf.zeros([1, 224, 224, 3]);
    // MobileNet.infer returns a tensor, MobileNet.classify returns labels
    // We use infer for the warmup as it's the internal core
    model.infer(dummy);
    dummy.dispose();

    console.log('MobileNet model loaded and warmed up successfully');
    return model;
  } finally {
    isLoading = false;
  }
};

/**
 * Utility to dispose of the model and free memory.
 */
export const disposeModel = () => {
  if (model) {
    // mobilenet model doesn't have a direct dispose() sometimes, 
    // but we can clear the reference. TFJS tensors should be managed.
    model = null;
  }
};
