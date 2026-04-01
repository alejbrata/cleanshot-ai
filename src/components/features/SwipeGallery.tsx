import React, { useEffect, useState, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw, CheckCircle2, Trash2, Heart, Star } from 'lucide-react';
import { db } from '../../db/schema';
import { SwipeCard } from '../ui/SwipeCard';

type SwipeAction = 'kept' | 'deleted' | 'archived';

interface SessionStats {
  kept: number;
  deleted: number;
  archived: number;
}

export const SwipeGallery: React.FC = () => {
  const [lastAction, setLastAction] = useState<{ id: number; status: SwipeAction } | null>(null);
  const [session, setSession] = useState<SessionStats>({ kept: 0, deleted: 0, archived: 0 });

  // Fullscreen lightbox: store blob, derive URL in effect
  const [fullscreenBlob, setFullscreenBlob] = useState<Blob | null>(null);
  const [fullscreenUrl, setFullscreenUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!fullscreenBlob) { setFullscreenUrl(null); return; }
    const url = URL.createObjectURL(fullscreenBlob);
    setFullscreenUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [fullscreenBlob]);

  const pendingImages = useLiveQuery(
    () => db.images.where('status').equals('pending').toArray(),
    []
  );

  const handleAction = useCallback(async (id: number, status: SwipeAction) => {
    await db.images.update(id, { status });
    setLastAction({ id, status });
    setSession(prev => ({ ...prev, [status]: prev[status] + 1 }));

    setTimeout(() => {
      setLastAction(prev => (prev?.id === id ? null : prev));
    }, 5000);
  }, []);

  const handleUndo = useCallback(async () => {
    if (!lastAction) return;
    await db.images.update(lastAction.id, { status: 'pending' });
    setSession(prev => ({ ...prev, [lastAction.status]: Math.max(0, prev[lastAction.status] - 1) }));
    setLastAction(null);
  }, [lastAction]);

  if (!pendingImages) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh]">
        <RotateCcw className="w-8 h-8 text-primary animate-spin mb-4" />
        <p className="text-muted-foreground animate-pulse">Cargando galería...</p>
      </div>
    );
  }

  const totalSwiped = session.kept + session.deleted + session.archived;

  if (pendingImages.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col items-center justify-center h-[60vh] text-center gap-6"
      >
        <div className="w-24 h-24 rounded-full bg-green-500/10 flex items-center justify-center text-green-500">
          <CheckCircle2 size={64} />
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-2xl font-black italic uppercase">¡Todo Limpio!</h3>
          <p className="text-muted-foreground max-w-xs mx-auto text-sm">
            No quedan fotos pendientes. ¡Buen trabajo!
          </p>
        </div>

        {/* Session stats */}
        {totalSwiped > 0 && (
          <div className="flex gap-4 mt-2">
            <div className="flex flex-col items-center gap-1 bg-green-500/10 px-4 py-3 rounded-2xl border border-green-500/20">
              <Heart size={18} className="text-green-500" />
              <span className="text-xl font-black text-green-500">{session.kept}</span>
              <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Guardadas</span>
            </div>
            <div className="flex flex-col items-center gap-1 bg-destructive/10 px-4 py-3 rounded-2xl border border-destructive/20">
              <Trash2 size={18} className="text-destructive" />
              <span className="text-xl font-black text-destructive">{session.deleted}</span>
              <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Borradas</span>
            </div>
            {session.archived > 0 && (
              <div className="flex flex-col items-center gap-1 bg-yellow-500/10 px-4 py-3 rounded-2xl border border-yellow-500/20">
                <Star size={18} className="text-yellow-500" />
                <span className="text-xl font-black text-yellow-500">{session.archived}</span>
                <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Favoritas</span>
              </div>
            )}
          </div>
        )}

        <button
          onClick={() => window.location.reload()}
          className="px-6 py-3 rounded-2xl bg-primary text-primary-foreground font-bold active:scale-95 transition-all shadow-lg"
        >
          ANALIZAR MÁS
        </button>
      </motion.div>
    );
  }

  const displayStack = pendingImages.slice(0, 3);

  const actionLabel = (status: SwipeAction) => {
    if (status === 'kept') return 'Guardado';
    if (status === 'deleted') return 'Borrado';
    return 'Favorito';
  };

  return (
    <div className="relative w-full h-[70vh] flex flex-col items-center">
      {/* Progress */}
      <div className="absolute -top-12 left-0 right-0 flex justify-between items-center px-4">
        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">
          Restantes: <span className="text-primary font-mono">{pendingImages.length}</span>
        </span>
        {totalSwiped > 0 && (
          <span className="text-[10px] font-bold text-muted-foreground">
            ✓{session.kept} 🗑{session.deleted}{session.archived > 0 ? ` ★${session.archived}` : ''}
          </span>
        )}
      </div>

      {/* Swipe hint bar */}
      <div className="absolute -top-6 left-0 right-0 flex justify-center gap-8 text-[8px] font-bold uppercase tracking-widest text-muted-foreground/40 pointer-events-none">
        <span>← borrar</span>
        <span>↑ favorito</span>
        <span>guardar →</span>
      </div>

      {/* Card Stack */}
      <div className="relative w-full h-full max-w-sm">
        <AnimatePresence>
          {displayStack.slice().reverse().map((record, index) => (
            <SwipeCard
              key={record.id}
              record={record}
              isTopCard={index === displayStack.length - 1}
              onSwipeLeft={() => handleAction(record.id!, 'deleted')}
              onSwipeRight={() => handleAction(record.id!, 'kept')}
              onSwipeUp={() => handleAction(record.id!, 'archived')}
              onTap={() => setFullscreenBlob(record.thumbnail)}
            />
          ))}
        </AnimatePresence>
      </div>

      {/* Undo button */}
      <AnimatePresence>
        {lastAction && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.8 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[100]"
          >
            <button
              onClick={handleUndo}
              className="flex items-center gap-2 px-6 py-3 rounded-full bg-white text-black shadow-2xl shadow-white/20 font-bold active:scale-95 transition-all hover:pr-8 group"
            >
              <RotateCcw className="w-4 h-4 group-hover:rotate-180 transition-transform duration-500" />
              <span>Deshacer {actionLabel(lastAction.status)}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fullscreen Lightbox */}
      <AnimatePresence>
        {fullscreenUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setFullscreenBlob(null)}
            className="fixed inset-0 z-[200] bg-black/95 flex items-center justify-center p-4 backdrop-blur-xl"
          >
            <motion.img
              src={fullscreenUrl}
              className="max-w-full max-h-full rounded-2xl shadow-2xl"
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
            />
            <div className="absolute top-8 right-8 text-white/60 font-mono text-[10px] tracking-widest uppercase">
              Toca para cerrar
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
