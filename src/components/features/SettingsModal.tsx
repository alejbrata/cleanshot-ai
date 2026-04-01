import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Settings, Info } from 'lucide-react';
import { db, type PurgeRule, type ClassificationCategory } from '../../db/schema';
import { useLiveQuery } from 'dexie-react-hooks';

interface SettingsModalProps {
  onClose: () => void;
}

const CATEGORY_LABELS: Partial<Record<ClassificationCategory, string>> = {
  meme:       'Memes',
  screenshot: 'Capturas de pantalla',
  blurry:     'Fotos borrosas',
  document:   'Documentos',
};

const ACTIVE_CATEGORIES: ClassificationCategory[] = ['meme', 'screenshot', 'blurry', 'document'];

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const settings = useLiveQuery(() => db.settings.get(1));
  const [rules, setRules] = useState<PurgeRule[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (settings?.rules) {
      setRules(settings.rules.map(r => ({ ...r })));
    }
  }, [settings]);

  const getDays = (category: ClassificationCategory): number => {
    return rules.find(r => r.category === category)?.autoTrashAfterDays ?? -1;
  };

  const updateRule = (category: ClassificationCategory, days: number) => {
    setSaved(false);
    setRules(prev => {
      const has = prev.some(r => r.category === category);
      if (has) {
        return prev.map(r => r.category === category ? { ...r, autoTrashAfterDays: days } : r);
      }
      return [...prev, { category, autoTrashAfterDays: days }];
    });
  };

  const handleSave = async () => {
    const validRules = rules.filter(r => r.autoTrashAfterDays > 0);
    if (!settings) {
      await db.settings.add({ id: 1, rules: validRules });
    } else {
      await db.settings.update(1, { rules: validRules });
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[400] bg-background/80 backdrop-blur-sm flex items-end justify-center"
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="w-full max-w-md bg-card rounded-t-[2.5rem] p-6 pt-4 shadow-2xl border-t border-border/40"
        >
          <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mb-4" />

          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <Settings size={20} className="text-primary" />
              <h3 className="text-xl font-black italic uppercase">Ajustes</h3>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-full bg-muted/50 hover:bg-muted transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex flex-col gap-5">
            {/* Purge rules section */}
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">
                Auto-limpieza inteligente
              </p>
              <div className="flex items-center gap-1.5 mb-3">
                <Info size={11} className="text-muted-foreground/60 shrink-0" />
                <p className="text-[9px] text-muted-foreground/60 font-medium leading-tight">
                  Las fotos de cada categoría se mueven a la papelera automáticamente tras los días indicados.
                  Deja vacío para desactivar esa categoría.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {ACTIVE_CATEGORIES.map(category => {
                  const days = getDays(category);
                  return (
                    <div
                      key={category}
                      className="flex items-center justify-between bg-muted/20 p-3 rounded-2xl border border-border/40"
                    >
                      <span className="text-sm font-bold">{CATEGORY_LABELS[category]}</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={days > 0 ? days : ''}
                          min={1}
                          max={365}
                          placeholder="—"
                          onChange={e => {
                            const v = parseInt(e.target.value);
                            updateRule(category, isNaN(v) ? -1 : v);
                          }}
                          className="w-14 bg-background border border-border/40 rounded-lg px-2 py-1 text-sm font-mono text-center outline-none focus:border-primary/50 transition-colors"
                        />
                        <span className="text-[10px] text-muted-foreground w-8">días</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              onClick={handleSave}
              className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-wide active:scale-95 transition-all duration-200 ${
                saved
                  ? 'bg-green-500 text-white'
                  : 'bg-primary text-primary-foreground'
              }`}
            >
              {saved ? '✓ GUARDADO' : 'GUARDAR CAMBIOS'}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
