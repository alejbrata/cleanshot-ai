import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Sparkles,
  LayoutGrid,
  HardDrive,
  Zap,
  Loader2,
  Plus,
  ChevronRight,
  TrendingDown,
  ShieldAlert,
  Search,
  Image as ImageIcon,
  Users,
  Smile,
  Copy,
  UserCheck,
  Trash2,
  X,
  CheckSquare,
  Square,
  Star,
} from 'lucide-react';
import { db, type ImageRecord, type PersonRecord } from '../../db/schema';
import { searchSemantic } from '../../core/ai/VectorSearch';
import { PurgeBanner } from './PurgeBanner';
import { useNativeGallery } from '../../hooks/useNativeGallery';
import { useAIModels } from '../../hooks/useAIModels';
import { ThumbnailImage } from '../ui/ThumbnailImage';
import { motion, AnimatePresence } from 'framer-motion';
import { Capacitor } from '@capacitor/core';

interface DashboardProps {
  onStartAnalysis: () => void;
  onViewSwipe: () => void;
  onStopProcessing: () => void;
  isProcessing: boolean;
  progress: number;
  total: number;
}

type AlbumKey = 'duplicates' | 'memes' | 'screenshots' | 'familia' | 'amigos' | 'selfies';

export const Dashboard: React.FC<DashboardProps> = ({
  onStartAnalysis,
  onViewSwipe,
  onStopProcessing,
  isProcessing,
  progress,
  total,
}) => {
  const { getLatestPhotos, loading: nativeLoading, error: nativeError } = useNativeGallery();
  const { status: aiStatus, progress: aiProgress, isClipLoading, isClipReady, retry: aiRetry } = useAIModels();
  const isWeb = Capacitor.getPlatform() === 'web';

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ image: ImageRecord; score: number }[]>([]);
  const [searchResultUrls, setSearchResultUrls] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showPersonManager, setShowPersonManager] = useState(false);
  const [activeAlbum, setActiveAlbum] = useState<AlbumKey | null>(null);

  const people = useLiveQuery(() => db.people.toArray());

  // Derive objectURLs for search results — revoke on change
  useEffect(() => {
    const urls = searchResults.map(r => URL.createObjectURL(r.image.thumbnail));
    setSearchResultUrls(urls);
    return () => { urls.forEach(u => URL.revokeObjectURL(u)); };
  }, [searchResults]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || !isClipReady) return;
    setIsSearching(true);
    try {
      const results = await searchSemantic(searchQuery, 10);
      setSearchResults(results);
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setIsSearching(false);
    }
  };

  // Reactive stats + smart album counts
  const stats = useLiveQuery(async () => {
    const pending = await db.images.where('status').equals('pending').count();
    const autoTrash = await db.images.where('status').equals('auto-trash').toArray();
    const deleted = await db.images.where('status').equals('deleted').toArray();
    const purgableMB = [...autoTrash, ...deleted].reduce((acc, img) => acc + img.fileSize, 0) / (1024 * 1024);
    const totalProcessed = await db.images.count();

    // Album counts
    const allActive = await db.images
      .filter(img => img.status !== 'deleted' && img.status !== 'auto-trash')
      .toArray();

    const memeCount = allActive.filter(img => img.classification.category === 'meme').length;
    const screenshotCount = allActive.filter(img => img.classification.category === 'screenshot').length;
    const selfieCount = allActive.filter(img => (img.personIds?.length ?? 0) > 0).length;

    // Duplicates: contentHashes that appear more than once
    const hashMap = new Map<string, number>();
    allActive.forEach(img => {
      if (img.contentHash) hashMap.set(img.contentHash, (hashMap.get(img.contentHash) ?? 0) + 1);
    });
    const duplicateCount = Array.from(hashMap.values())
      .filter(c => c > 1)
      .reduce((sum, c) => sum + c, 0);

    return { pending, autoTrashCount: autoTrash.length, purgableMB, totalProcessed, memeCount, screenshotCount, selfieCount, duplicateCount };
  }, []);

  const greeting = useMemo(() => {
    if (stats?.pending === 0) return '✨ ¡Galería impecable!';
    const hour = new Date().getHours();
    if (hour < 12) return '🌅 Mañana de limpieza';
    if (hour < 18) return '☀️ Tarde de orden';
    return '🌙 Noche de purga';
  }, [stats?.pending]);

  if (!stats) return null;

  const familiaCount = people?.filter(p => p.group === 'Familia').reduce((a, p) => a + p.photoCount, 0) ?? 0;
  const amigosCount = people?.filter(p => p.group === 'Amigos').reduce((a, p) => a + p.photoCount, 0) ?? 0;

  return (
    <div className="flex flex-col gap-8 pb-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header & AI Status */}
      <div className="flex flex-col gap-1 relative">
        <AnimatePresence>
          {aiStatus === 'downloading' && (
            <motion.div
              initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}
              className="absolute -top-6 left-0 right-0 flex justify-center"
            >
              <div className="bg-primary/10 backdrop-blur-md px-3 py-1 rounded-full border border-primary/20 flex items-center gap-2">
                <Loader2 size={10} className="text-primary animate-spin" />
                <span className="text-[9px] font-black uppercase tracking-widest text-primary">
                  Cargando reconocimiento facial...
                </span>
              </div>
            </motion.div>
          )}

          {isClipLoading && (
            <motion.div
              initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}
              className="absolute -top-6 left-0 right-0 flex justify-center"
            >
              <div className="bg-muted/80 backdrop-blur-md px-3 py-1 rounded-full border border-border/40 flex items-center gap-2">
                <Loader2 size={10} className="text-muted-foreground animate-spin" />
                <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
                  {aiProgress < 99
                    ? `Búsqueda IA ${aiProgress}%`
                    : 'Compilando motor de búsqueda...'}
                </span>
              </div>
            </motion.div>
          )}

          {aiStatus === 'error' && (
            <motion.div
              initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
              className="absolute -top-6 left-0 right-0 flex justify-center"
            >
              <div
                onClick={aiRetry}
                className="bg-destructive/10 backdrop-blur-md px-3 py-1 rounded-full border border-destructive/20 flex items-center gap-2 cursor-pointer"
              >
                <ShieldAlert size={10} className="text-destructive" />
                <span className="text-[9px] font-black uppercase tracking-widest text-destructive">
                  Error en Motor IA — Reintentar
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <h2 className="text-3xl font-black tracking-tighter uppercase italic text-primary drop-shadow-sm">
          {greeting}
        </h2>
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground font-medium">Local-first · 100% Privado</p>
          {stats.pending > 0 && (
            <button
              onClick={async () => {
                if (confirm('¿Borrar toda la galería local? (Solo borra datos de la app, no tus fotos reales)')) {
                  await db.images.clear();
                  await db.people.clear();
                }
              }}
              className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground hover:text-destructive flex items-center gap-1 transition-colors"
            >
              <Trash2 size={10} /> Reset
            </button>
          )}
        </div>
      </div>

      {/* Stats Quick View */}
      <div className="grid grid-cols-2 gap-4">
        <StatCard
          icon={<Zap className="text-yellow-400" size={18} />}
          label="Pendientes"
          value={stats.pending.toString()}
          sub="Listas para swipe"
        />
        <StatCard
          icon={<HardDrive className="text-emerald-400" size={18} />}
          label="Por Liberar"
          value={stats.purgableMB.toFixed(1)}
          sub="MB acumulados"
          isHighlight
        />
      </div>

      {/* Semantic Search */}
      <form onSubmit={handleSearch} className="relative group">
        <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
          <Search size={18} className="text-muted-foreground group-focus-within:text-primary transition-colors" />
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder={isClipReady ? "Busca 'perro', 'atardecer'..." : isClipLoading ? 'Búsqueda cargando en segundo plano...' : 'Búsqueda semántica no disponible'}
          disabled={!isClipReady || isSearching}
          className="w-full bg-card border-border/40 hover:border-primary/30 focus:border-primary/50 border-2 rounded-2xl py-4 pl-12 pr-10 text-sm font-medium outline-none transition-all disabled:opacity-50"
        />
        {isSearching && (
          <div className="absolute inset-y-0 right-4 flex items-center pointer-events-none">
            <Loader2 size={16} className="animate-spin text-primary" />
          </div>
        )}
      </form>

      {/* Search Results */}
      <AnimatePresence>
        {searchResultUrls.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex flex-col gap-3 p-4 bg-muted/20 border border-primary/20 rounded-[2rem] overflow-hidden"
          >
            <div className="flex justify-between items-center px-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-primary">
                Resultados ({searchResultUrls.length})
              </span>
              <button
                type="button"
                onClick={() => { setSearchResults([]); setSearchResultUrls([]); }}
                className="text-[10px] uppercase font-bold text-muted-foreground hover:text-foreground"
              >
                Ocultar
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2 snap-x">
              {searchResultUrls.map((url, i) => (
                <div
                  key={i}
                  className="min-w-[100px] h-[100px] rounded-xl overflow-hidden relative snap-center shrink-0 border border-border/40 bg-card"
                >
                  <img src={url} className="w-full h-full object-cover" alt="" />
                  <div className="absolute bottom-1 right-1 bg-black/70 backdrop-blur-md px-1.5 py-0.5 rounded text-[8px] font-mono text-green-400 border border-green-500/30">
                    {(searchResults[i].score * 100).toFixed(0)}%
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Smart Albums */}
      <div className="flex flex-col gap-2">
        <div className="flex justify-between items-center ml-2 mr-4">
          <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Álbumes Inteligentes
          </span>
          {people && people.length > 0 && (
            <button
              onClick={() => setShowPersonManager(true)}
              className="text-[10px] font-bold text-primary flex gap-1 items-center hover:scale-105 active:scale-95 transition-all bg-primary/10 px-2 py-1 rounded-full"
            >
              <UserCheck size={12} /> Etiquetar Personas
            </button>
          )}
        </div>
        <div className="flex gap-3 overflow-x-auto pb-4 no-scrollbar px-1">
          <SmartAlbum icon={<Copy size={20} />}      label="Repetidos"   count={stats.duplicateCount}   onClick={() => setActiveAlbum('duplicates')} />
          <SmartAlbum icon={<Smile size={20} />}     label="Memes"       count={stats.memeCount}        onClick={() => setActiveAlbum('memes')} />
          <SmartAlbum icon={<ImageIcon size={20} />} label="Capturas"    count={stats.screenshotCount}  onClick={() => setActiveAlbum('screenshots')} />
          <SmartAlbum icon={<Users size={20} />}     label="Familia"     count={familiaCount}           onClick={() => setActiveAlbum('familia')} />
          <SmartAlbum icon={<Users size={20} />}     label="Amigos"      count={amigosCount}            onClick={() => setActiveAlbum('amigos')} />
          <SmartAlbum icon={<Star size={20} />}      label="Selfies"     count={stats.selfieCount}      onClick={() => setActiveAlbum('selfies')} />
        </div>
      </div>

      {/* Smart Purge Alert */}
      <PurgeBanner />

      {/* Main Actions */}
      <div className="flex flex-col gap-4">
        {nativeError && (
          <div className="bg-destructive/10 p-3 rounded-xl flex items-center gap-2 text-destructive text-[10px] font-bold uppercase tracking-widest">
            <ShieldAlert size={14} />
            {nativeError}
          </div>
        )}

        {/* Analyze Button */}
        <button
          onClick={async () => {
            if (isProcessing) {
              onStopProcessing();
              return;
            }
            if (isWeb) {
              onStartAnalysis();
            } else {
              try {
                const photos = await getLatestPhotos(20);
                if (photos.length > 0) {
                  (window as any).__START_BATCH__(photos);
                }
              } catch (e) {
                console.error(e);
              }
            }
          }}
          disabled={nativeLoading}
          className={`relative overflow-hidden group p-1.5 rounded-[2.5rem] transition-all duration-500 shadow-2xl ${
            isProcessing
              ? 'bg-destructive/90 hover:scale-[1.02] active:scale-95 shadow-destructive/20'
              : nativeLoading
              ? 'bg-muted ring-2 ring-primary/20'
              : 'bg-primary hover:scale-[1.02] active:scale-95 shadow-primary/30'
          }`}
        >
          <div className="relative z-10 flex items-center justify-between px-8 py-5">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                isProcessing ? 'bg-white/20 text-white' : nativeLoading ? 'bg-primary/20 text-primary' : 'bg-white/20 text-white'
              }`}>
                {nativeLoading ? (
                  <Loader2 size={24} className="animate-spin" />
                ) : isProcessing ? (
                  <X size={24} />
                ) : (
                  <Plus size={28} />
                )}
              </div>
              <div className="flex flex-col items-start text-left">
                <span className={`text-xl font-black italic uppercase tracking-tight ${
                  isProcessing || nativeLoading ? 'text-foreground' : 'text-primary-foreground'
                }`}>
                  {isProcessing ? 'Cancelar' : nativeLoading ? 'Sincronizando...' : 'Analizar Recientes'}
                </span>
                <span className={`text-[10px] font-bold uppercase tracking-widest ${
                  isProcessing || nativeLoading ? 'text-muted-foreground' : 'text-primary-foreground/60'
                }`}>
                  {isProcessing
                    ? `${progress} / ${total} fotos procesadas`
                    : isWeb
                    ? 'Selección manual'
                    : 'Últimas 20 fotos'}
                </span>
              </div>
            </div>
            {!isProcessing && !nativeLoading && <ChevronRight className="text-primary-foreground/40" />}
          </div>

          {/* Progress bar */}
          {isProcessing && total > 0 && (
            <motion.div
              className="absolute inset-0 bg-white/10 origin-left"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: progress / total }}
              transition={{ duration: 0.3 }}
            />
          )}
        </button>

        {/* Swipe Mode */}
        <button
          onClick={onViewSwipe}
          disabled={stats.pending === 0}
          className={`flex items-center justify-between p-8 rounded-[2rem] border-2 transition-all group ${
            stats.pending > 0
              ? 'bg-card border-border/40 hover:border-primary/40 active:scale-95'
              : 'bg-muted/30 border-transparent opacity-50 grayscale cursor-not-allowed'
          }`}
        >
          <div className="flex items-center gap-5">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center relative shadow-inner">
              <LayoutGrid className="text-primary w-7 h-7" />
              {stats.pending > 0 && (
                <div className="absolute -top-2 -right-2 min-w-[24px] h-6 px-1.5 rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center border-2 border-background">
                  {stats.pending}
                </div>
              )}
            </div>
            <div className="flex flex-col items-start text-left">
              <h4 className="text-lg font-black italic uppercase tracking-tight">Modo Swipe</h4>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">Tinder de fotos</p>
            </div>
          </div>
          <Sparkles className={`w-6 h-6 transition-all ${stats.pending > 0 ? 'text-muted-foreground group-hover:text-primary group-hover:rotate-12' : 'text-muted-foreground/20'}`} />
        </button>
      </div>

      {/* Storage Ring */}
      <div className="mt-4 p-8 rounded-[2.5rem] bg-gradient-to-br from-card to-muted/20 border border-border/40 relative overflow-hidden group">
        <div className="flex items-center justify-between relative z-10">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Potencial de ahorro</span>
            <div className="flex items-baseline gap-1">
              <span className="text-5xl font-black italic bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 to-green-600">
                {stats.purgableMB.toFixed(0)}
              </span>
              <span className="text-xl font-bold text-muted-foreground">MB</span>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <TrendingDown size={14} className="text-green-500" />
              <span className="text-[10px] font-bold text-green-500 uppercase tracking-widest">Optimización sugerida</span>
            </div>
          </div>
          <div className="relative w-24 h-24">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="40" className="stroke-muted fill-none" strokeWidth="10" />
              <motion.circle
                cx="50" cy="50" r="40"
                className="stroke-emerald-500 fill-none"
                strokeWidth="10"
                strokeDasharray="251.2"
                initial={{ strokeDashoffset: 251.2 }}
                animate={{ strokeDashoffset: 251.2 - (251.2 * Math.min(stats.purgableMB / 500, 1)) }}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <HardDrive size={24} className="text-emerald-500 opacity-20" />
            </div>
          </div>
        </div>
        <div className="absolute -bottom-4 -right-4 w-32 h-32 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-colors" />
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showPersonManager && (
          <PersonManagerModal onClose={() => setShowPersonManager(false)} people={people ?? []} />
        )}
        {activeAlbum && (
          <CategoryAlbumSheet
            albumKey={activeAlbum}
            people={people ?? []}
            onClose={() => setActiveAlbum(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const StatCard = ({
  icon, label, value, sub, isHighlight = false,
}: {
  icon: React.ReactNode; label: string; value: string; sub: string; isHighlight?: boolean;
}) => (
  <div className={`p-6 rounded-[2rem] flex flex-col gap-2 transition-all hover:bg-muted/40 ${isHighlight ? 'bg-primary/5 border border-primary/20' : 'bg-card border border-border/40'}`}>
    <div className="flex items-center gap-2">
      <div className={`p-1.5 rounded-lg ${isHighlight ? 'bg-primary/10' : 'bg-muted'}`}>{icon}</div>
      <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</span>
    </div>
    <div className="flex items-baseline gap-1 mt-1">
      <span className="text-3xl font-black italic tracking-tighter">{value}</span>
      {isHighlight && <span className="text-xs font-bold text-muted-foreground uppercase">MB</span>}
    </div>
    <span className="text-[9px] font-bold text-muted-foreground uppercase opacity-60">{sub}</span>
  </div>
);

const SmartAlbum = ({
  icon, label, count, onClick,
}: {
  icon: React.ReactNode; label: string; count: number; onClick?: () => void;
}) => (
  <button
    onClick={onClick}
    className="flex flex-col items-center justify-center gap-2 p-4 bg-card border border-border/40 rounded-[1.5rem] min-w-[90px] hover:border-primary/40 active:scale-95 transition-all shrink-0"
  >
    <div className="text-primary">{icon}</div>
    <span className="text-[10px] font-bold text-foreground uppercase tracking-widest">{label}</span>
    <span className="text-[9px] font-black text-muted-foreground mt-[-4px]">
      {count > 0 ? `${count} fotos` : '—'}
    </span>
  </button>
);

// ─── Category Album Sheet ─────────────────────────────────────────────────────

const ALBUM_LABELS: Record<AlbumKey, string> = {
  duplicates:  'Repetidos',
  memes:       'Memes',
  screenshots: 'Capturas',
  familia:     'Familia',
  amigos:      'Amigos',
  selfies:     'Selfies',
};

const CategoryAlbumSheet: React.FC<{
  albumKey: AlbumKey;
  people: PersonRecord[];
  onClose: () => void;
}> = ({ albumKey, people, onClose }) => {
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showConfirm, setShowConfirm] = useState(false);

  const images = useLiveQuery(async () => {
    const all = await db.images
      .filter(img => img.status !== 'deleted' && img.status !== 'auto-trash')
      .toArray();

    switch (albumKey) {
      case 'memes':       return all.filter(img => img.classification.category === 'meme');
      case 'screenshots': return all.filter(img => img.classification.category === 'screenshot');
      case 'selfies':     return all.filter(img => (img.personIds?.length ?? 0) > 0);
      case 'familia': {
        const familyPeopleIds = people.filter(p => p.group === 'Familia').map(p => p.id!);
        return all.filter(img => img.personIds?.some(pid => familyPeopleIds.includes(pid)));
      }
      case 'amigos': {
        const friendPeopleIds = people.filter(p => p.group === 'Amigos').map(p => p.id!);
        return all.filter(img => img.personIds?.some(pid => friendPeopleIds.includes(pid)));
      }
      case 'duplicates': {
        const hashMap = new Map<string, number[]>();
        all.forEach(img => {
          if (img.contentHash) {
            const list = hashMap.get(img.contentHash) ?? [];
            list.push(img.id!);
            hashMap.set(img.contentHash, list);
          }
        });
        const dupIds = new Set<number>();
        hashMap.forEach(ids => { if (ids.length > 1) ids.forEach(id => dupIds.add(id)); });
        return all.filter(img => dupIds.has(img.id!));
      }
      default: return [];
    }
  }, [albumKey, people]);

  const toggle = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (!images) return;
    setSelectedIds(
      selectedIds.size === images.length ? new Set() : new Set(images.map(img => img.id!))
    );
  };

  const handleDelete = async () => {
    if (!images) return;
    const ids = selectedIds.size > 0 ? Array.from(selectedIds) : images.map(img => img.id!);
    await Promise.all(ids.map(id => db.images.update(id, { status: 'deleted' })));
    setSelectedIds(new Set());
    setShowConfirm(false);
    onClose();
  };

  const actionCount = selectedIds.size > 0 ? selectedIds.size : (images?.length ?? 0);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] bg-background/80 backdrop-blur-sm flex items-end justify-center"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="w-full max-w-md bg-card rounded-t-[2.5rem] border-t border-border/40 shadow-2xl flex flex-col max-h-[85vh]"
      >
        {/* Sheet header */}
        <div className="px-6 pt-4 pb-3 flex items-center justify-between shrink-0">
          <div className="w-12 h-1.5 bg-muted rounded-full absolute left-1/2 -translate-x-1/2 top-3" />
          <div className="mt-3">
            <h3 className="text-xl font-black italic uppercase">{ALBUM_LABELS[albumKey]}</h3>
            <p className="text-xs text-muted-foreground">{images?.length ?? 0} fotos</p>
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button
              onClick={toggleAll}
              className="text-xs font-bold text-muted-foreground hover:text-foreground flex items-center gap-1 px-2 py-1.5 rounded-lg bg-muted/50"
            >
              {selectedIds.size === (images?.length ?? 0) && (images?.length ?? 0) > 0
                ? <><CheckSquare size={12} /> Todo</>
                : <><Square size={12} /> Selec.</>}
            </button>
            <button onClick={onClose} className="p-2 rounded-full bg-muted/50 hover:bg-muted transition-colors">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {!images || images.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
              <p className="text-muted-foreground text-sm">No hay fotos en este álbum.</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {images.map(img => (
                <motion.div
                  key={img.id}
                  layout
                  onClick={() => toggle(img.id!)}
                  className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer transition-all active:scale-95 ${
                    selectedIds.has(img.id!) ? 'border-primary scale-[0.96]' : 'border-transparent'
                  }`}
                >
                  <ThumbnailImage thumbnail={img.thumbnail} alt={img.fileName} className="w-full h-full object-cover" />
                  {selectedIds.has(img.id!) && (
                    <div className="absolute inset-0 bg-primary/25 flex items-center justify-center">
                      <CheckSquare size={24} className="text-primary drop-shadow-lg" />
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Delete action */}
        {(images?.length ?? 0) > 0 && (
          <div className="px-4 pb-6 pt-2 border-t border-border/20 shrink-0">
            <button
              onClick={() => setShowConfirm(true)}
              className="w-full py-4 rounded-2xl bg-destructive text-destructive-foreground font-black text-sm uppercase tracking-wide active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <Trash2 size={16} />
              Mover a papelera ({actionCount})
            </button>
          </div>
        )}
      </motion.div>

      {/* Confirm sheet */}
      <AnimatePresence>
        {showConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[300] flex items-end justify-center"
          >
            <div className="absolute inset-0 bg-black/60" onClick={() => setShowConfirm(false)} />
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-full max-w-md bg-card rounded-t-[2.5rem] p-6 z-10"
            >
              <p className="text-center font-bold text-lg mb-4">
                ¿Mover {actionCount} fotos a la papelera?
              </p>
              <div className="flex gap-3">
                <button onClick={() => setShowConfirm(false)} className="flex-1 py-3 rounded-2xl bg-muted font-bold active:scale-95 transition-all">
                  Cancelar
                </button>
                <button onClick={handleDelete} className="flex-1 py-3 rounded-2xl bg-destructive text-destructive-foreground font-black active:scale-95 transition-all">
                  Confirmar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

// ─── Person Manager Modal ─────────────────────────────────────────────────────

const PersonManagerModal = ({ onClose, people }: { onClose: () => void; people: PersonRecord[] }) => (
  <motion.div
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex p-4 pb-12 items-end justify-center"
  >
    <motion.div
      initial={{ y: 200 }} animate={{ y: 0 }} exit={{ y: 200 }}
      className="bg-card w-full max-w-md max-h-[80vh] overflow-y-auto rounded-[2rem] border border-border/40 shadow-2xl p-6 flex flex-col gap-6 relative"
    >
      <div className="flex justify-between items-center sticky top-0 bg-card py-2 z-10">
        <div className="flex flex-col">
          <h3 className="text-xl font-black italic uppercase">Gestor de Personas</h3>
          <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">La IA agrupa, tú decides</span>
        </div>
        <button onClick={onClose} className="p-2 bg-muted/50 hover:bg-muted rounded-full transition-colors">
          <X size={20} />
        </button>
      </div>

      {people.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8 font-medium">
          Aún no se han detectado rostros recurrentes.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {[...people].sort((a, b) => b.photoCount - a.photoCount).map(p => (
            <PersonCard key={p.id} person={p} />
          ))}
        </div>
      )}
    </motion.div>
  </motion.div>
);

const PersonCard = ({ person }: { person: PersonRecord }) => {
  const [name, setName] = useState(person.name);
  const [group, setGroup] = useState<PersonRecord['group']>(person.group);
  const [isSaved, setIsSaved] = useState(true);

  // Create face crop URL with proper lifecycle management
  const [faceUrl, setFaceUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!person.faceCrop) return;
    const url = URL.createObjectURL(person.faceCrop);
    setFaceUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [person.faceCrop]);

  const handleSave = async () => {
    await db.people.update(person.id!, { name, group });
    setIsSaved(true);
  };

  return (
    <div className="flex gap-4 items-center bg-muted/20 hover:bg-muted/40 transition-colors p-3 rounded-[1.5rem] border border-border/40">
      <div className="w-16 h-16 rounded-full overflow-hidden shrink-0 border-2 border-primary/20 bg-background flex items-center justify-center">
        {faceUrl ? (
          <img src={faceUrl} className="w-full h-full object-cover" alt={person.name} />
        ) : (
          <Users size={24} className="text-muted-foreground/30" />
        )}
      </div>
      <div className="flex flex-col gap-2 flex-1">
        <input
          value={name}
          onChange={e => { setName(e.target.value); setIsSaved(false); }}
          placeholder="Ej: Mamá, Juan..."
          className="bg-transparent border-b border-border/40 focus:border-primary px-1 py-1 rounded-none text-sm font-bold outline-none transition-colors"
        />
        <div className="flex gap-2 justify-between items-center">
          <select
            value={group}
            onChange={e => { setGroup(e.target.value as PersonRecord['group']); setIsSaved(false); }}
            className="bg-background border border-border/40 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest text-muted-foreground outline-none"
          >
            <option value="No Asignado">No Asignado</option>
            <option value="Familia">Familia</option>
            <option value="Amigos">Amigos</option>
            <option value="Compañeros">Compañeros</option>
          </select>
          {!isSaved && (
            <button
              onClick={handleSave}
              className="bg-primary text-primary-foreground text-[10px] uppercase px-3 py-1.5 rounded-full font-black animate-in zoom-in-50"
            >
              Guardar
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-col items-center justify-center bg-background border border-border/40 w-12 h-12 rounded-[1rem] shrink-0">
        <span className="text-sm font-black text-primary">{person.photoCount}</span>
        <span className="text-[8px] uppercase font-bold text-muted-foreground">Fotos</span>
      </div>
    </div>
  );
};
