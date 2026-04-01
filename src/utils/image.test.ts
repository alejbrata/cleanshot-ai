import { describe, it, expect } from 'vitest';
import { calculateLaplacianVariance } from './image';

describe('calculateLaplacianVariance', () => {
  it('should calculate variance for a sharp edge in a larger image', () => {
    // 10x10 Mock ImageData
    const width = 10;
    const height = 10;
    const data = new Uint8ClampedArray(width * height * 4).fill(0);
    
    // Draw a 2x2 white square in the middle to create edges
    for (let y = 4; y < 6; y++) {
      for (let x = 4; x < 6; x++) {
        const idx = (y * width + x) * 4;
        data[idx] = 255;   // R
        data[idx + 1] = 255; // G
        data[idx + 2] = 255; // B
        data[idx + 3] = 255; // A
      }
    }
    
    const imageData = {
      data,
      width,
      height,
      colorSpace: 'srgb' as PredefinedColorSpace
    } as ImageData;

    const variance = calculateLaplacianVariance(imageData);
    // Since we have sharp edges, variance should be > 0
    expect(variance).toBeGreaterThan(0);
  });

  it('should return 0 for a flat image', () => {
    const data = new Uint8ClampedArray(9 * 4).fill(128);
    const imageData = {
      data,
      width: 3,
      height: 3,
      colorSpace: 'srgb' as PredefinedColorSpace
    } as ImageData;

    const variance = calculateLaplacianVariance(imageData);
    expect(variance).toBe(0);
  });
});
