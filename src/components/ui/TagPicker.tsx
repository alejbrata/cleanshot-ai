import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Plus, X } from 'lucide-react';
import { db, type TagRecord } from '../../db/schema';
import { GalleryManager } from '../../core/gallery/GalleryManager';

interface TagPickerProps {
  imageId: number;
  onDone: () => void;
  onCancel: () => void;
}

const TAG_COLORS = [
  'bg-blue-500', 'bg-purple-500', 'bg-yellow-500', 'bg-pink-500',
  'bg-orange-500', 'bg-red-500', 'bg-green-500', 'bg-slate-500', 'bg-rose-500',
];
const TAG_EMOJIS = ['📁', '❤️', '⭐', '🌟', '🎯', '🌈', '🔥', '💎', '🎪'];

export const TagPicker: React.FC<TagPickerProps> = ({ imageId, onDone, onCancel }) => {
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [showNewTag, setShowNewTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagEmoji, setNewTagEmoji] = useState('📁');
  const [newTagColor, setNewTagColor] = useState('bg-blue-500');
  const [saving, setSaving] = useState(false);

  const tags = useLiveQuery(() => db.tags.orderBy('name').toArray(), []);

  // Pre-select tags already applied to this image
  useLiveQuery(async () => {
    const record = await db.images.get(imageId);
    if (record?.userTags?.length) {
      setSelectedTags(new Set(record.userTags));
    }
  }, [imageId]);

  const toggle = (name: string) => {
    setSelectedTags(prev => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
  };

  const handleCreateTag = async () => {
    const name = newTagName.trim();
    if (!name) return;
    await GalleryManager.createTag(name, newTagEmoji, newTagColor);
    setSelectedTags(prev => new Set(prev).add(name));
    setNewTagName('');
    setShowNewTag(false);
  };

  const handleConfirm = async () => {
    if (selectedTags.size === 0) { onDone(); return; }
    setSaving(true);
    try {
      // Apply all selected tags
      for (const tagName of selectedTags) {
        await GalleryManager.saveToAlbum(imageId, tagName);
      }
      onDone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[300] bg-black/60 backdrop-blur-sm flex items-end justify-center"
      onClick={e => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 240 }}
        className="w-full max-w-md bg-card rounded-t-[2.5rem] border-t border-border/40 shadow-2xl flex flex-col max-h-[80vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mt-3 mb-1 shrink-0" />

        {/* Header */}
        <div className="px-6 py-3 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-xl font-black italic uppercase">Clasificar Foto</h3>
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              {selectedTags.size > 0 ? `${selectedTags.size} álbum${selectedTags.size > 1 ? 'es' : ''} seleccionado${selectedTags.size > 1 ? 's' : ''}` : 'Elige uno o más álbumes'}
            </p>
          </div>
          <button onClick={onCancel} className="p-2 rounded-full bg-muted/50 hover:bg-muted transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Tags Grid */}
        <div className="flex-1 overflow-y-auto px-4 pb-2">
          <div className="grid grid-cols-3 gap-2 pb-2">
            {tags?.map(tag => {
              const isSelected = selectedTags.has(tag.name);
              return (
                <TagButton
                  key={tag.id}
                  tag={tag}
                  isSelected={isSelected}
                  onToggle={() => toggle(tag.name)}
                />
              );
            })}

            {/* New Tag button */}
            <button
              onClick={() => setShowNewTag(true)}
              className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl border-2 border-dashed border-border/40 hover:border-primary/40 active:scale-95 transition-all min-h-[72px]"
            >
              <Plus size={18} className="text-muted-foreground" />
              <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Nueva</span>
            </button>
          </div>
        </div>

        {/* New Tag Form */}
        <AnimatePresence>
          {showNewTag && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden shrink-0"
            >
              <div className="px-4 pb-3 flex flex-col gap-3 border-t border-border/20 pt-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Nueva categoría</p>
                <div className="flex gap-2">
                  {/* Emoji picker */}
                  <select
                    value={newTagEmoji}
                    onChange={e => setNewTagEmoji(e.target.value)}
                    className="bg-muted border border-border/40 rounded-xl px-2 py-2 text-lg outline-none w-14 text-center"
                  >
                    {TAG_EMOJIS.map(e => <option key={e} value={e}>{e}</option>)}
                  </select>
                  <input
                    autoFocus
                    value={newTagName}
                    onChange={e => setNewTagName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleCreateTag(); if (e.key === 'Escape') setShowNewTag(false); }}
                    placeholder="Nombre del álbum..."
                    className="flex-1 bg-muted border border-border/40 rounded-xl px-3 py-2 text-sm font-medium outline-none focus:border-primary/50 transition-colors"
                  />
                </div>
                {/* Color picker */}
                <div className="flex gap-2 flex-wrap">
                  {TAG_COLORS.map(color => (
                    <button
                      key={color}
                      onClick={() => setNewTagColor(color)}
                      className={`w-6 h-6 rounded-full ${color} transition-all ${newTagColor === color ? 'ring-2 ring-offset-2 ring-offset-card ring-primary scale-110' : 'opacity-60 hover:opacity-100'}`}
                    />
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowNewTag(false)}
                    className="flex-1 py-2.5 rounded-xl bg-muted font-bold text-sm active:scale-95 transition-all"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleCreateTag}
                    disabled={!newTagName.trim()}
                    className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground font-black text-sm active:scale-95 transition-all disabled:opacity-40"
                  >
                    Crear
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer Actions */}
        <div className="px-4 pb-6 pt-3 border-t border-border/20 flex gap-3 shrink-0">
          <button
            onClick={onCancel}
            className="flex-1 py-4 rounded-2xl bg-muted font-bold active:scale-95 transition-all"
          >
            Omitir
          </button>
          <button
            onClick={handleConfirm}
            disabled={saving}
            className="flex-[2] py-4 rounded-2xl bg-primary text-primary-foreground font-black text-sm uppercase tracking-wide active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {saving ? (
              <span className="animate-pulse">Guardando...</span>
            ) : (
              <>
                <Check size={16} />
                {selectedTags.size > 0 ? `Guardar en ${selectedTags.size} álbum${selectedTags.size > 1 ? 'es' : ''}` : 'Guardar foto'}
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

const TagButton: React.FC<{ tag: TagRecord; isSelected: boolean; onToggle: () => void }> = ({ tag, isSelected }) => {
  // Extract color hue class (e.g. "bg-blue-500" → "blue")
  const colorClass = tag.color || 'bg-primary';

  return (
    <button
      onClick={() => {}}
      className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl border-2 transition-all active:scale-95 min-h-[72px] relative ${
        isSelected
          ? 'border-primary bg-primary/10 scale-[0.97]'
          : 'border-border/40 hover:border-primary/30 bg-card'
      }`}
    >
      <span className="text-2xl leading-none">{tag.emoji}</span>
      <span className="text-[9px] font-bold uppercase tracking-widest text-foreground/80 text-center leading-tight">{tag.name}</span>
      {tag.photoCount > 0 && (
        <span className="text-[8px] text-muted-foreground font-mono">{tag.photoCount}</span>
      )}
      {isSelected && (
        <div className="absolute top-1.5 right-1.5 w-4 h-4 bg-primary rounded-full flex items-center justify-center">
          <Check size={10} className="text-primary-foreground" />
        </div>
      )}
    </button>
  );
};
