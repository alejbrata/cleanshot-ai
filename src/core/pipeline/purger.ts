import { db, type ImageRecord, type UserSettings } from '../../db/schema';

/**
 * Smart Purge Engine: Evaluates image records against user-defined expiration rules.
 */
export class PurgeEngine {
  /**
   * Scans 'pending' images and moves them to 'auto-trash' if they exceed the 
   * expiration threshold defined in settings.
   */
  async evaluateRules() {
    const settings = await db.settings.get(1);
    if (!settings) return;

    const now = new Date();
    const pendingImages = await db.images.where('status').equals('pending').toArray();

    for (const record of pendingImages) {
      const rule = settings.rules.find(r => r.category === record.classification.category);
      
      if (rule && rule.autoTrashAfterDays >= 0) {
        const diffDays = Math.floor((now.getTime() - record.capturedAt.getTime()) / (1000 * 60 * 60 * 24));
        
        if (diffDays >= rule.autoTrashAfterDays) {
          await db.images.update(record.id!, { status: 'auto-trash' });
          console.log(`Auto-purged ${record.fileName} (${record.classification.category}) - Age: ${diffDays} days`);
        }
      }
    }
  }

  /**
   * Permanently deletes (or marks as deleted) all records in 'auto-trash' status.
   * Returns stats about the operation.
   */
  async fulminate() {
    const toPurge = await db.images.where('status').equals('auto-trash').toArray();
    const count = toPurge.length;
    const mbSaved = toPurge.reduce((sum, img) => sum + img.fileSize, 0) / (1024 * 1024);

    // En esta versión los marcamos como 'deleted' para que el usuario pueda verlos en la papelera final,
    // o los borramos de Dexie directamente. El usuario pidió "Fulminar". 
    // Los borramos de Dexie para limpiar espacio de Thumbnails.
    const ids = toPurge.map(img => img.id!);
    await db.images.bulkDelete(ids);

    return { count, mbSaved };
  }
}

export const purgeEngine = new PurgeEngine();
