import { db, type ImageRecord } from '../../db/schema';
import { modelManager } from './ModelManager';

/**
 * Calcula la similitud coseno entre dos vectores (ej. 512d CLIP embeddings).
 * Como los embeddings generados con `normalize: true` ya tienen longitud 1, 
 * esto matemáticamente se reduce a un simple Producto Punto, lo que es 
 * extremadamente eficiente para cálculos k-NN en memoria (hasta ~10,000 elementos).
 */
export const cosineSimilarity = (a: number[], b: number[]): number => {
  let dotProduct = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
  }
  // Asumiendo vectores normalizados por Transformers.js (magnitud = 1)
  return dotProduct; 
};

/**
 * Busca las imágenes semánticamente más similares a una consulta de texto natural.
 * Genera el embedding de texto en tiempo real y re-evalúa la base de datos Dexie.
 * 
 * @param queryText El texto de búsqueda (ej. "mi gato jugando", "factura de gas")
 * @param limit Límite de resultados a devolver (Top K)
 * @returns Array ordenado de mayor a menor similitud
 */
export const searchSemantic = async (
  queryText: string, 
  limit: number = 20
): Promise<{ image: ImageRecord, score: number }[]> => {
  const clipPipeline = modelManager.getClipPipeline();
  if (!clipPipeline) {
    throw new Error('El motor CLIP no está inicializado o descargado.');
  }

  // 1. Inferencia: Generar el embedding del texto en milisegundos
  const output = await clipPipeline(queryText, { pooling: 'mean', normalize: true });
  const queryEmbedding = Array.from(output.data) as number[];

  // 2. Fetch: Obtener imágenes válidas y procesadas (con memoria visual)
  // Nota: limitamos la búsqueda a elementos "vivos" ('pending' o 'kept')
  const validImages = await db.images
    .filter(img => 
      img.isIndexed === true && 
      (img.status === 'pending' || img.status === 'kept' || img.status === 'archived') &&
      img.imageEmbedding !== undefined &&
      img.imageEmbedding.length === 512
    )
    .toArray();

  if (validImages.length === 0) return [];

  // 3. k-NN Coseno: Mapear similitudes
  const results = validImages.map(img => {
    const score = cosineSimilarity(queryEmbedding, img.imageEmbedding!);
    return { image: img, score };
  });

  // 4. Ordenar: Similitud Descendente (Los más parecidos primero)
  results.sort((a, b) => b.score - a.score);

  return results.slice(0, limit);
};
