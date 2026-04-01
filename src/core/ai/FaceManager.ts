import { db, type PersonRecord } from '../../db/schema';
import * as faceapi from '@vladmandic/face-api';

const DISTANCE_THRESHOLD = 0.55; 

export class FaceManager {

  /**
   * Calcula la distancia Euclidiana entre dos vectores de 128d.
   * Menos de 0.55 indica que es la misma persona.
   */
  public static euclideanDistance(arr1: number[], arr2: number[]): number {
    if (arr1.length !== arr2.length) return Infinity;
    return Math.sqrt(arr1.reduce((sum, val, i) => sum + Math.pow(val - arr2[i], 2), 0));
  }

  /**
   * Dada una cara recién detectada, intenta emparejarla con alguien en la base de datos
   * o crear un nuevo Perfil de Persona ("Persona Desconocida").
   * @returns El ID de la Persona en la tabla 'people'.
   */
  public static async clusterFace(descriptor: Float32Array, faceCrop: Blob): Promise<number> {
    const newDescriptor = Array.from(descriptor);
    
    // Obtener todas las personas
    const people = await db.people.toArray();
    let bestMatchId: number | null = null;
    let minDistance = Infinity;

    // Buscar "vecino más cercano"
    for (const person of people) {
      const distance = this.euclideanDistance(newDescriptor, person.faceDescriptor);
      if (distance < minDistance) {
        minDistance = distance;
        bestMatchId = person.id!;
      }
    }

    // El sistema de Face-API sugiere < 0.6 para coincidencia, usamos 0.55 para mayor precisión
    if (minDistance <= DISTANCE_THRESHOLD && bestMatchId !== null) {
      // Registrar "avistamiento" y actualizar conteo (Opcional: promediar el descriptor para mejorar precisión en el tiempo)
      const person = people.find(p => p.id === bestMatchId)!;
      await db.people.update(bestMatchId, {
        photoCount: person.photoCount + 1,
        lastSeenDate: new Date()
      });
      return bestMatchId;
    }

    // Si la distancia es alta o no hay nadie, crear nuevo "Clúster"
    const newPersonId = await db.people.add({
      name: `Person #${people.length + 1}`,
      group: 'No Asignado',
      faceDescriptor: newDescriptor,
      faceCrop: faceCrop,
      photoCount: 1,
      lastSeenDate: new Date()
    } as PersonRecord);

    return newPersonId as number;
  }

  /**
   * Recorta la cara detectada en un Canvas oculto y la convierte en un Blob (Thumbnail v4).
   * Genera un recorte redondo ligeramente expandido (+20%) para incluir pelo/cuello.
   */
  public static async createFaceCrop(
    sourceCanvas: HTMLCanvasElement, 
    detection: faceapi.FaceDetection
  ): Promise<Blob> {
    const padding = 0.2; // 20% más grande que la 'caja' estricta para que se vea natural
    const box = detection.box;
    
    const cropWidth = box.width * (1 + padding * 2);
    const cropHeight = box.height * (1 + padding * 2);
    const cropX = box.x - box.width * padding;
    const cropY = box.y - box.height * padding;

    const size = Math.max(cropWidth, cropHeight); // Hacerlo cuadrado

    const canvas = document.createElement('canvas');
    canvas.width = 150; // Resolución fija de alta calidad para la UI (avatares)
    canvas.height = 150;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error("No ctx");

    // 1. Dibujar imagen escalada al cuadrado virtual
    ctx.drawImage(
      sourceCanvas,
      cropX, cropY, size, size, // Coordenadas fuente (pueden salirse del source, drawImage recorta)
      0, 0, 150, 150            // Coordenadas destino
    );

    // 2. Hacer el recorte en "Círculo" para el avatar
    ctx.globalCompositeOperation = 'destination-in';
    ctx.beginPath();
    ctx.arc(75, 75, 75, 0, Math.PI * 2); 
    ctx.closePath();
    ctx.fill();

    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("Face crop failed"));
      }, 'image/webp', 0.8);
    });
  }
}
