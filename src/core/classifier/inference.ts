import { loadClassifierModel } from './model';
import { calculateLaplacianVariance, BLUR_THRESHOLD } from '../../utils/image';
import type { ClassificationCategory } from '../../db/schema';

export interface ClassificationResult {
  category: ClassificationCategory;
  confidence: number;
  laplacianVariance: number;
}

// --- Metadata-based fast classification (no inference needed) ---

/**
 * Detects obvious categories from filename and MIME type patterns alone.
 * Returns null if no confident match — inference will then run.
 */
const classifyByMetadata = (fileName: string, fileType: string): ClassificationCategory | null => {
  const name = fileName.toLowerCase();

  // Screenshots: sistema operativo, herramientas de captura
  if (
    name.startsWith('screenshot') ||
    name.startsWith('captura') ||
    name.startsWith('screen_') ||
    name.startsWith('screen-') ||
    name.includes('_screenshot') ||
    name.includes('-screenshot')
  ) {
    return 'screenshot';
  }

  // WhatsApp media (IMG-YYYYMMDD-WA####) — normalmente forwards y memes
  if (/img-\d{8}-wa\d+/i.test(name)) {
    return 'meme';
  }

  // Documents
  if (
    fileType === 'application/pdf' ||
    name.endsWith('.pdf') ||
    name.endsWith('.doc') ||
    name.endsWith('.docx')
  ) {
    return 'document';
  }

  return null;
};

// --- MobileNet ImageNet label pools ---

const SCREENSHOT_LABELS = [
  'screen', 'menu', 'website', 'display', 'monitor', 'television',
  'remote control', 'computer keyboard', 'computer mouse', 'mouse',
  'laptop', 'notebook', 'desktop computer', 'space bar',
];

const MEME_LABELS = [
  'comic book', 'cartoon', 'speech bubble', 'speech balloon', 'bubble',
  'poster', 'signboard', 'billboard', 'advertisement', 'banner',
  'label', 'tag', 'name tag', 'book jacket', 'comic',
];

const DOCUMENT_LABELS = [
  'envelope', 'paper', 'book', 'binder', 'form',
  'letter opener', 'newspaper', 'magazine', 'invoice', 'receipt',
  'notebook', 'spiral', 'index card', 'menu',
];

const matchesPool = (labels: string[], pool: string[]): boolean =>
  pool.some(keyword => labels.some(l => l.includes(keyword)));

// ---

/**
 * Combined classification: metadata hints → blur detection → MobileNet inference.
 *
 * @param imageData - 224×224 ImageData (for Laplacian)
 * @param canvasElement - HTMLCanvasElement (for TensorFlow.js)
 * @param fileName - Original filename (improves metadata-based detection)
 * @param fileType - MIME type (improves metadata-based detection)
 */
export const classifyImage = async (
  imageData: ImageData,
  canvasElement: HTMLCanvasElement,
  fileName: string = '',
  fileType: string = '',
): Promise<ClassificationResult> => {
  // 1. Math-based blur detection (Laplacian Variance) — always runs first
  const laplacianVariance = calculateLaplacianVariance(imageData);

  if (laplacianVariance < BLUR_THRESHOLD) {
    return { category: 'blurry', confidence: 1.0, laplacianVariance };
  }

  // 2. Fast metadata classification — no model needed
  const metaCategory = classifyByMetadata(fileName, fileType);
  if (metaCategory) {
    return { category: metaCategory, confidence: 0.85, laplacianVariance };
  }

  // 3. MobileNet inference
  const model = await loadClassifierModel();
  const predictions = await model.classify(canvasElement);

  if (predictions.length === 0) {
    return { category: 'unknown', confidence: 0, laplacianVariance };
  }

  const top = predictions[0];
  // Use top-3 labels combined for higher recall
  const allLabels = predictions.slice(0, 3).map(p => p.className.toLowerCase());

  let category: ClassificationCategory = 'normal';

  if (matchesPool(allLabels, SCREENSHOT_LABELS)) {
    category = 'screenshot';
  } else if (matchesPool(allLabels, MEME_LABELS)) {
    category = 'meme';
  } else if (matchesPool(allLabels, DOCUMENT_LABELS)) {
    category = 'document';
  }

  return { category, confidence: top.probability, laplacianVariance };
};
