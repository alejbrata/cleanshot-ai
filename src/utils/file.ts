import { generateThumbnail } from './image';
import type { ImageRecord } from '../db/schema';

/**
 * Generates a short content hash (SHA-256 of first 64KB) for content-based deduplication.
 * Using only the first 64KB keeps it fast even on large files while still being
 * highly collision-resistant for photo deduplication purposes.
 */
export const generateContentHash = async (file: File): Promise<string> => {
  const slice = file.slice(0, 65536);
  const buffer = await slice.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 16);
};

/**
 * Creates an initial ImageRecord from a File object.
 * Does not perform classification — just metadata extraction and thumbnail generation.
 * objectUrl is intentionally NOT stored here: it becomes a dead URL after page refresh.
 * SwipeCard and other consumers must create URLs from record.thumbnail on demand.
 *
 * @param file - The raw file from an input[type="file"] or native gallery
 * @param precomputedHash - Optional pre-computed hash to avoid double computation
 */
export const createInitialRecord = async (
  file: File,
  precomputedHash?: string
): Promise<Omit<ImageRecord, 'id'>> => {
  const [thumbnail, contentHash] = await Promise.all([
    generateThumbnail(file, 224, 0.8),
    precomputedHash ? Promise.resolve(precomputedHash) : generateContentHash(file),
  ]);

  return {
    thumbnail,
    fileName: file.name,
    fileType: file.type,
    fileSize: file.size,
    capturedAt: new Date(file.lastModified),
    contentHash,
    classification: {
      category: 'unknown',
      confidence: 0,
      laplacianVariance: 0,
    },
    status: 'pending',
    processed: false,
    version: 1,
    isIndexed: false,
    personIds: [],
  };
};

