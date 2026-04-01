import { expect, afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import * as matchers from '@testing-library/jest-dom/matchers';

// Extiende los matchers de Vitest con jest-dom
// expect.extend(matchers); // Descomentar cuando instalemos jest-dom

afterEach(() => {
  cleanup();
});
