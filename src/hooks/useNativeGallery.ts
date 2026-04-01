import { useState, useCallback } from 'react';
import { PhotoLibrary } from '@capgo/capacitor-photo-library';
import { Capacitor } from '@capacitor/core';

export const useNativeGallery = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkAndRequestPermissions = async () => {
    if (Capacitor.getPlatform() === 'web') return true;
    
    try {
      const { state } = await PhotoLibrary.requestAuthorization();
      return state === 'authorized' || state === 'limited';
    } catch (err) {
      console.error('Permission error:', err);
      setError('Error al solicitar permisos de galería');
      return false;
    }
  };

  const getLatestPhotos = useCallback(async (limit: number = 20): Promise<File[]> => {
    setLoading(true);
    setError(null);

    const hasPermission = await checkAndRequestPermissions();
    if (!hasPermission) {
      setLoading(false);
      throw new Error('Permisos de galería denegados');
    }

    if (Capacitor.getPlatform() === 'web') {
      setLoading(false);
      return [];
    }

    try {
      // 1. Obtener los metadatos de la librería con acceso al archivo de resolución completa
      const { assets } = await PhotoLibrary.getLibrary({
        limit: limit,
        includeFullResolutionData: true, // Requerido para obtener el webPath del archivo original
      });

      const files: File[] = [];
      
      for (const asset of assets) {
        try {
          // El webPath es una URL interna (capacitor:// o file://) que fetch() puede resolver en el WebView
          const webPath = asset.file?.webPath;
          if (!webPath) continue;

          const response = await fetch(webPath);
          const blob = await response.blob();
          
          const file = new File([blob], asset.fileName || `photo_${asset.id}.jpg`, {
            type: asset.mimeType || 'image/jpeg',
            lastModified: asset.creationDate ? new Date(asset.creationDate).getTime() : Date.now(),
          });
          
          files.push(file);
        } catch (fileErr) {
          console.error(`Error procesando asset ${asset.id}:`, fileErr);
        }
      }

      setLoading(false);
      return files;
    } catch (err) {
      console.error('Error fetching photos:', err);
      setError('No se pudieron obtener las fotos de la galería');
      setLoading(false);
      return [];
    }
  }, []);

  return { getLatestPhotos, loading, error };
};
