import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, CheckSquare, Square, Flame, PackageOpen } from 'lucide-react';
import { db } from '../../db/schema';
import { ThumbnailImage } from '../ui/ThumbnailImage';

export const TrashView: React.FC = () => {
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showConfirm, setShowConfirm] = useState(false);

  const trashedImages = useLiveQuery(
    () => db.images.where('status').anyOf(['deleted', 'auto-trash']).toArray(),
    []
  );

  if (!trashedImages) return null;

  const totalMB = (trashedImages.reduce((s, img) => s + img.fileSize, 0) / (1024 * 1024)).toFixed(1);
  const actionCount = selectedIds.size > 0 ? selectedIds.size : trashedImages.length;

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds(
      selectedIds.size === trashedImages.length
        ? new Set()
        : new Set(trashedImages.map(img => img.id!))
    );
  };

  const handleRestore = async () => {
    const ids = selectedIds.size > 0
      ? Array.from(selectedIds)
      : trashedImages.map(img => img.id!);
    await Promise.all(ids.map(id => db.images.update(id, { status: 'pending' })));
    setSelectedIds(new Set());
  };

  const handleDeletePermanently = async () => {
    const ids = selectedIds.size > 0
      ? Array.from(selectedIds)
      : trashedImages.map(img => img.id!);
    await db.images.bulkDelete(ids);
    setSelectedIds(new Set());
    setShowConfirm(false);
  };

  if (trashedImages.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col items-center justify-center h-[60vh] text-center gap-6"
      >
        <div className="w-24 h-24 rounded-full bg-muted flex items-center justify-center">
          <PackageOpen size={48} className="text-muted-foreground" />
        </div>
        <div>
          <h3 className="text-2xl font-black italic uppercase">Papelera Vacía</h3>
          <p className="text-muted-foreground text-sm mt-1">Nada pendiente de eliminar.</p>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-32 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black italic uppercase tracking-tight">Papelera</h2>
          <p className="text-xs text-muted-foreground font-medium mt-0.5">
            {trashedImages.length} elementos · {totalMB} MB
          </p>
        </div>
        <button
          onClick={toggleAll}
          className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors px-3 py-2 rounded-xl bg-muted/50"
        >
          {selectedIds.size === trashedImages.length
            ? <><CheckSquare size={14} /> Todo</>
            : <><Square size={14} /> Seleccionar</>}
        </button>
      </div>

      {/* Image grid */}
      <div className="grid grid-cols-3 gap-2">
        {trashedImages.map(img => (
          <motion.div
            key={img.id}
            layout
            className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer active:scale-95 ${
              selectedIds.has(img.id!) ? 'border-primary scale-[0.96]' : 'border-transparent'
            }`}
            onClick={() => toggleSelect(img.id!)}
          >
            <ThumbnailImage
              thumbnail={img.thumbnail}
              alt={img.fileName}
              className="w-full h-full object-cover"
            />

            {/* Status badge */}
            <div className="absolute top-1 left-1">
              <span className={`text-[7px] font-black uppercase px-1.5 py-0.5 rounded-md text-white ${
                img.status === 'auto-trash' ? 'bg-orange-500' : 'bg-destructive'
              }`}>
                {img.status === 'auto-trash' ? 'Auto' : 'Borrada'}
              </span>
            </div>

            {/* Selection overlay */}
            {selectedIds.has(img.id!) && (
              <div className="absolute inset-0 bg-primary/25 flex items-center justify-center">
                <CheckSquare size={28} className="text-primary drop-shadow-lg" />
              </div>
            )}
          </motion.div>
        ))}
      </div>

      {/* Floating action bar */}
      <div className="fixed bottom-20 left-0 right-0 flex justify-center gap-3 px-4 z-50">
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={handleRestore}
          className="flex items-center gap-2 px-5 py-3 rounded-full bg-card border border-border/60 shadow-xl font-bold text-sm active:scale-95 transition-all"
        >
          <RotateCcw size={16} />
          Restaurar ({actionCount})
        </motion.button>
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => setShowConfirm(true)}
          className="flex items-center gap-2 px-5 py-3 rounded-full bg-destructive text-destructive-foreground shadow-xl shadow-destructive/20 font-bold text-sm active:scale-95 transition-all"
        >
          <Flame size={16} />
          Eliminar ({actionCount})
        </motion.button>
      </div>

      {/* Confirm permanent delete sheet */}
      <AnimatePresence>
        {showConfirm && (
          <div className="fixed inset-0 z-[300] flex items-end justify-center">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowConfirm(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-full max-w-md bg-card rounded-t-[2.5rem] p-8 pt-4 shadow-2xl z-10"
            >
              <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mb-6" />
              <div className="flex flex-col items-center text-center gap-4">
                <Flame size={48} className="text-destructive animate-bounce" />
                <h3 className="text-xl font-black italic uppercase">Eliminar permanentemente</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Se borrarán <span className="text-foreground font-bold">{actionCount} fotos</span> del
                  índice de forma permanente. Esta acción no se puede deshacer.
                </p>
                <div className="flex flex-col w-full gap-2 mt-2">
                  <button
                    onClick={handleDeletePermanently}
                    className="w-full py-4 rounded-2xl bg-destructive text-destructive-foreground font-black text-base active:scale-95 transition-all"
                  >
                    ELIMINAR PARA SIEMPRE
                  </button>
                  <button
                    onClick={() => setShowConfirm(false)}
                    className="w-full py-3 rounded-2xl bg-muted text-muted-foreground font-bold active:scale-95 transition-all"
                  >
                    CANCELAR
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
