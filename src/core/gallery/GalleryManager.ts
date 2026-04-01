import { Capacitor } from '@capacitor/core';
import { db } from '../../db/schema';

/**
 * GalleryManager — abstraction layer for real native file operations.
 *
 * On web (testing): operations are simulated and logged clearly.
 * On native (iOS/Android): calls the actual platform APIs.
 *
 * ─── Pending native integrations ──────────────────────────────────────────────
 * To enable real write operations, add ONE of these plugins:
 *   npm install @capacitor-community/media
 *   npx cap sync
 *
 * Then replace the stubs below with real calls:
 *   import { Media } from '@capacitor-community/media';
 *   await Media.savePhoto({ path: filePath, album: albumName });
 *   await Media.createAlbum({ name: albumName });
 * ──────────────────────────────────────────────────────────────────────────────
 */
export class GalleryManager {
  private static isNative = Capacitor.getPlatform() !== 'web';

  /**
   * Permanently deletes a photo from the device gallery.
   * Requires the assetId stored when the photo was first ingested.
   *
   * On native: needs @capacitor-community/media or a custom plugin.
   * On web: removes the record from local index (no real file is deleted).
   */
  static async deletePhoto(imageId: number): Promise<void> {
    const record = await db.images.get(imageId);
    if (!record) return;

    if (this.isNative && record.assetId) {
      // TODO: When @capacitor-community/media is installed:
      // import { Media } from '@capacitor-community/media';
      // await Media.deleteMedia({ id: record.assetId });
      console.warn(`[GalleryManager] deletePhoto stub — assetId: ${record.assetId}`);
      console.warn('[GalleryManager] Install @capacitor-community/media to enable real deletion.');
    } else if (!this.isNative) {
      console.info(`[GalleryManager] Web mode: would delete ${record.fileName} from device gallery.`);
    }

    // Always remove from local index
    await db.images.delete(imageId);
  }

  /**
   * Permanently deletes multiple photos from the device gallery.
   */
  static async deletePhotos(imageIds: number[]): Promise<{ count: number; mbSaved: number }> {
    const records = await db.images.bulkGet(imageIds);
    const valid = records.filter(Boolean) as Awaited<ReturnType<typeof db.images.get>>[];

    const mbSaved = valid.reduce((s, r) => s + (r?.fileSize ?? 0), 0) / (1024 * 1024);

    if (this.isNative) {
      // TODO: batch delete via native plugin
      console.warn('[GalleryManager] deletePhotos stub — install @capacitor-community/media for real deletion.');
    }

    await db.images.bulkDelete(imageIds);
    return { count: imageIds.length, mbSaved };
  }

  /**
   * Saves/copies a photo to a named album on the device.
   * Creates the album if it does not exist.
   *
   * On native: uses the album creation + save APIs.
   * On web: updates the userTags field in Dexie only.
   */
  static async saveToAlbum(imageId: number, albumName: string): Promise<void> {
    const record = await db.images.get(imageId);
    if (!record) return;

    // Always update the local tag index
    const existing = new Set(record.userTags ?? []);
    existing.add(albumName);
    await db.images.update(imageId, { userTags: Array.from(existing), status: 'kept' });

    // Update tag counter in tags table
    const tag = await db.tags.where('name').equals(albumName).first();
    if (tag?.id) {
      await db.tags.update(tag.id, { photoCount: tag.photoCount + 1 });
    }

    if (this.isNative && record.assetId) {
      // TODO: When @capacitor-community/media is installed:
      // import { Media } from '@capacitor-community/media';
      // try {
      //   await Media.createAlbum({ name: albumName });
      // } catch {} // Album may already exist
      // const photoFile = await PhotoLibrary.getPhotoUrl({ id: record.assetId });
      // await Media.savePhoto({ path: photoFile.path, album: albumName });
      console.info(`[GalleryManager] Native saveToAlbum stub — "${albumName}" for assetId ${record.assetId}`);
    } else {
      console.info(`[GalleryManager] Web mode: tagged "${record.fileName}" → "${albumName}" in local index.`);
    }
  }

  /**
   * Removes a tag from a photo (both locally and from device album if possible).
   */
  static async removeTag(imageId: number, albumName: string): Promise<void> {
    const record = await db.images.get(imageId);
    if (!record) return;

    const updated = (record.userTags ?? []).filter(t => t !== albumName);
    await db.images.update(imageId, { userTags: updated });

    const tag = await db.tags.where('name').equals(albumName).first();
    if (tag?.id && tag.photoCount > 0) {
      await db.tags.update(tag.id, { photoCount: tag.photoCount - 1 });
    }
  }

  /**
   * Creates a new user-defined tag/album.
   * Returns the new tag's id.
   */
  static async createTag(name: string, emoji: string = '📁', color: string = 'bg-primary'): Promise<number> {
    const existing = await db.tags.where('name').equals(name).first();
    if (existing?.id) return existing.id;

    return await db.tags.add({
      name,
      emoji,
      color,
      photoCount: 0,
      createdAt: new Date(),
    }) as number;
  }
}
