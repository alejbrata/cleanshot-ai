import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, ShieldAlert, Sparkles, X, Flame } from 'lucide-react';
import { db } from '../../db/schema';
import { purgeEngine } from '../../core/pipeline/purger';

export const PurgeBanner: React.FC = () => {
  const [showConfirm, setShowConfirm] = useState(false);
  
  // Consulta reactiva de elementos en auto-trash
  const trashItems = useLiveQuery(
    () => db.images.where('status').equals('auto-trash').toArray(),
    []
  );

  if (!trashItems || trashItems.length === 0) return null;

  const totalMB = trashItems.reduce((acc, img) => acc + img.fileSize, 0) / (1024 * 1024);

  const handleFulminate = async () => {
    const { count, mbSaved } = await purgeEngine.fulminate();
    console.log(`Fulminados ${count} elementos. Liberados ${mbSaved.toFixed(2)} MB.`);
    setShowConfirm(false);
  };

  return (
    <>
      {/* Banner del Dashboard */}
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-destructive/10 border-2 border-destructive/20 rounded-3xl p-5 flex items-center justify-between gap-4 group hover:bg-destructive/20 transition-all cursor-pointer"
        onClick={() => setShowConfirm(true)}
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-destructive/20 flex items-center justify-center text-destructive animate-pulse">
            <Trash2 size={24} />
          </div>
          <div className="flex flex-col">
            <h4 className="font-black italic text-sm text-destructive underline uppercase tracking-tighter">Limpieza Inteligente</h4>
            <p className="text-xs text-muted-foreground">
              <span className="font-bold text-foreground">{trashItems.length}</span> elementos caducados listos.
            </p>
          </div>
        </div>
        <button className="p-2 rounded-full bg-destructive text-destructive-foreground shadow-lg shadow-destructive/20 group-hover:scale-110 transition-transform">
          <Trash2 size={18} />
        </button>
      </motion.div>

      {/* Bottom Sheet de Confirmación */}
      <AnimatePresence>
        {showConfirm && (
          <div className="fixed inset-0 z-[300] flex items-end justify-center sm:items-center p-0 sm:p-4">
            {/* Overlay */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowConfirm(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            
            {/* Sheet */}
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="relative w-full max-w-md bg-card border-t border-white/10 rounded-t-[2.5rem] sm:rounded-3xl p-8 pt-6 shadow-2xl z-10"
            >
              {/* Handle en móvil */}
              <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mb-8 sm:hidden" />

              <div className="flex flex-col items-center text-center gap-6">
                <div className="w-20 h-20 rounded-full bg-destructive/10 flex items-center justify-center text-destructive">
                  <Flame size={48} className="animate-bounce" />
                </div>
                
                <div className="flex flex-col gap-2">
                  <h3 className="text-2xl font-black italic uppercase tracking-tight">¿Fulminar Basura?</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed px-4">
                    Se eliminarán permanentemente <span className="text-foreground font-bold">{trashItems.length} fotos</span> que han caducado según tus reglas. Ahorrarás <span className="text-green-400 font-bold">{totalMB.toFixed(1)} MB</span> de espacio.
                  </p>
                </div>

                <div className="flex flex-col w-full gap-3">
                  <button 
                    onClick={handleFulminate}
                    className="w-full py-5 rounded-2xl bg-destructive text-destructive-foreground font-black text-lg shadow-xl shadow-destructive/20 active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <Flame size={20} />
                    FULMINAR AHORA
                  </button>
                  <button 
                    onClick={() => setShowConfirm(false)}
                    className="w-full py-4 rounded-2xl bg-muted text-muted-foreground font-bold active:scale-95 transition-all"
                  >
                    CANCELAR
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
