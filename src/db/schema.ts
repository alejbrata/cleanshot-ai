import Dexie, { type Table } from 'dexie';

export type ClassificationCategory = 
  | 'screenshot' 
  | 'meme' 
  | 'document' 
  | 'blurry' 
  | 'normal' 
  | 'unknown';

export interface PersonRecord {
  id?: number;
  name: string; // Etiqueta del usuario ("Papá", "Ana") o "Persona #"
  group: 'Familia' | 'Amigos' | 'Compañeros' | 'No Asignado';
  faceDescriptor: number[]; // Vector 128d representativo (promedio del cluster)
  faceCrop: Blob; // Miniatura de la cara para la UI (recorte circular)
  photoCount: number;
  lastSeenDate: Date;
}

export interface ImageRecord {
  id?: number;
  thumbnail: Blob;
  fileName: string;
  fileType: string;
  fileSize: number;
  capturedAt: Date;
  fileHandle?: FileSystemFileHandle;
  contentHash?: string;   // SHA-256 partial hash (first 64KB) for content-based deduplication
  assetId?: string;       // Native gallery asset ID — needed for real delete/album ops on device
  classification: {
    category: ClassificationCategory;
    confidence: number;
    laplacianVariance: number;
  };
  // Inteligencia Visual (v3.v4)
  faceDescriptors?: number[][];
  personIds?: number[];
  imageEmbedding?: number[];
  autoTags?: string[];
  isIndexed: boolean;

  // User classification (v6)
  userTags?: string[];    // User-applied album tags: ["Vacaciones 2024", "Familia", ...]

  status: 'pending' | 'kept' | 'deleted' | 'archived' | 'auto-trash';
  processed: boolean;
  version: number;
}

export interface TagRecord {
  id?: number;
  name: string;
  emoji: string;
  color: string;      // Tailwind bg class
  photoCount: number;
  createdAt: Date;
}

export interface PurgeRule {
  category: ClassificationCategory;
  autoTrashAfterDays: number; 
}

export interface UserSettings {
  id: number;
  rules: PurgeRule[];
  lastPurgeDate?: Date;
}

export class CleanShotDB extends Dexie {
  images!: Table<ImageRecord>;
  settings!: Table<UserSettings>;
  people!: Table<PersonRecord>;
  tags!: Table<TagRecord>;

  constructor() {
    super('CleanShotDB');
    
    this.version(1).stores({
      images: '++id, fileName, status, [classification.category+status], capturedAt'
    });

    this.version(2).stores({
      images: '++id, fileName, status, [classification.category+status], capturedAt',
      settings: 'id' 
    }).upgrade(async (tx) => {
      await tx.table('settings').add({
        id: 1,
        rules: [
          { category: 'meme', autoTrashAfterDays: 15 },
          { category: 'screenshot', autoTrashAfterDays: 30 },
          { category: 'blurry', autoTrashAfterDays: 7 }
        ]
      });
    });

    // Versión 3: Expansión para Inteligencia Visual y Búsqueda Semántica
    this.version(3).stores({
      images: '++id, fileName, status, [classification.category+status], capturedAt, isIndexed',
      settings: 'id'
    }).upgrade(async (tx) => {
      await tx.table('images').toCollection().modify({ isIndexed: false });
    });

    // Versión 4: Personas y Face Clustering Zero-Shot
    this.version(4).stores({
      images: '++id, fileName, status, [classification.category+status], capturedAt, isIndexed, *personIds',
      settings: 'id',
      people: '++id, name, group, photoCount'
    }).upgrade(async (tx) => {
      await tx.table('images').toCollection().modify({ personIds: [] });
    });

    // Versión 5: Content hash para deduplicación por contenido (en lugar de solo nombre)
    this.version(5).stores({
      images: '++id, fileName, contentHash, status, [classification.category+status], capturedAt, isIndexed, *personIds',
      settings: 'id',
      people: '++id, name, group, photoCount'
    });

    // Versión 6: Clasificación manual por usuario — tags/álbumes + assetId para operaciones nativas
    this.version(6).stores({
      images: '++id, fileName, contentHash, assetId, status, [classification.category+status], capturedAt, isIndexed, *personIds, *userTags',
      settings: 'id',
      people: '++id, name, group, photoCount',
      tags: '++id, name'
    }).upgrade(async (tx) => {
      // Seed default tags
      await tx.table('tags').bulkAdd([
        { name: 'Familia',      emoji: '👨‍👩‍👧', color: 'bg-blue-500',   photoCount: 0, createdAt: new Date() },
        { name: 'Amigos',       emoji: '👫',     color: 'bg-purple-500', photoCount: 0, createdAt: new Date() },
        { name: 'Vacaciones',   emoji: '🏖️',    color: 'bg-yellow-500', photoCount: 0, createdAt: new Date() },
        { name: 'Eventos',      emoji: '🎉',     color: 'bg-pink-500',   photoCount: 0, createdAt: new Date() },
        { name: 'Mascotas',     emoji: '🐾',     color: 'bg-orange-500', photoCount: 0, createdAt: new Date() },
        { name: 'Comida',       emoji: '🍕',     color: 'bg-red-500',    photoCount: 0, createdAt: new Date() },
        { name: 'Naturaleza',   emoji: '🌿',     color: 'bg-green-500',  photoCount: 0, createdAt: new Date() },
        { name: 'Trabajo',      emoji: '💼',     color: 'bg-slate-500',  photoCount: 0, createdAt: new Date() },
        { name: 'Favoritos',    emoji: '❤️',     color: 'bg-rose-500',   photoCount: 0, createdAt: new Date() },
      ] as TagRecord[]);
    });
  }
}

export const db = new CleanShotDB();
