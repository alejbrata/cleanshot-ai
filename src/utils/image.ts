/**
 * CleanShot AI - Image Utilities
 * Focal point for image processing and blur detection.
 */

export const BLUR_THRESHOLD = 100;

/**
 * Calculates the Laplacian Variance of an image to detect blurriness.
 * Mathematical principle: A sharp image has high variance in its second derivative (Laplacian).
 * 
 * @param imageData - The ImageData from a Canvas 2D context.
 * @returns The variance value. Higher = Sharper, Lower = Blurrier.
 */
export const calculateLaplacianVariance = (imageData: ImageData): number => {
  const { data, width, height } = imageData;
  
  // 1. Convert to grayscale (Luminance)
  const grayscale = new Float32Array(width * height);
  for (let i = 0; i < data.length; i += 4) {
    // Standard RGB to Grayscale coefficients
    grayscale[i / 4] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }

  // 2. Convolution with Laplacian kernel (3x3)
  // [ 0,  1,  0 ]
  // [ 1, -4,  1 ]
  // [ 0,  1,  0 ]
  const laplacian = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const val = 
        -4 * grayscale[idx] +
        grayscale[idx - 1] +
        grayscale[idx + 1] +
        grayscale[idx - width] +
        grayscale[idx + width];
      laplacian[idx] = val;
    }
  }

  // 3. Calculate Variance (σ²)
  // Var(X) = E[X²] - (E[X])²
  let sum = 0;
  let sumSq = 0;
  const pixelCount = width * height;

  for (let i = 0; i < pixelCount; i++) {
    sum += laplacian[i];
    sumSq += laplacian[i] * laplacian[i];
  }

  const mean = sum / pixelCount;
  const variance = (sumSq / pixelCount) - (mean * mean);

  return variance;
};

/**
 * Resizes an image for model input (224x224).
 * Returns a Blob of the thumbnail (WebP with JPEG fallback).
 */
export const generateThumbnail = async (
  file: File, 
  size: number = 224, 
  quality: number = 0.8
): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject('No context');
      
      // Draw centered covers
      const scale = Math.max(size / img.width, size / img.height);
      const x = (size / 2) - (img.width / 2) * scale;
      const y = (size / 2) - (img.height / 2) * scale;
      ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
      
      // Attempt WebP
      canvas.toBlob((blob) => {
        if (blob && blob.type === 'image/webp') {
          resolve(blob);
        } else {
          // Fallback to JPEG if WebP is not supported or failed
          canvas.toBlob((fallbackBlob) => {
            if (fallbackBlob) resolve(fallbackBlob);
            else reject('Thumbnail generation failed');
          }, 'image/jpeg', quality);
        }
      }, 'image/webp', quality);

      // Limpiar URL temporal del objeto
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => {
      URL.revokeObjectURL(img.src);
      reject('Image load failed');
    };
    img.src = URL.createObjectURL(file);
  });
};
