import React, { useEffect, useState } from 'react';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import { Trash2, CheckCircle, Info, Maximize2, Star } from 'lucide-react';
import type { ImageRecord } from '../../db/schema';

interface SwipeCardProps {
  record: ImageRecord;
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
  onSwipeUp: () => void;
  onTap: () => void;
  isTopCard: boolean;
}

export const SwipeCard: React.FC<SwipeCardProps> = ({
  record,
  onSwipeLeft,
  onSwipeRight,
  onSwipeUp,
  onTap,
  isTopCard,
}) => {
  // Create URL from thumbnail blob and clean up on unmount or thumbnail change.
  // This replaces using record.objectUrl which becomes stale after page reload.
  const [imgUrl, setImgUrl] = useState<string | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(record.thumbnail);
    setImgUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [record.thumbnail]);

  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const rotate = useTransform(x, [-200, 0, 200], [-25, 0, 25]);
  const opacityLeft = useTransform(x, [-150, -50], [1, 0]);
  const opacityRight = useTransform(x, [50, 150], [0, 1]);
  const opacityUp = useTransform(y, [-150, -50], [1, 0]);
  const scale = useTransform(x, [-150, 0, 150], [1.1, 1, 1.1]);

  const handleDragEnd = (_: unknown, info: { offset: { x: number; y: number } }) => {
    const { x: ox, y: oy } = info.offset;
    // Swipe up: clear vertical intent and small horizontal drift
    if (oy < -100 && Math.abs(ox) < 80) {
      onSwipeUp();
    } else if (ox < -100) {
      onSwipeLeft();
    } else if (ox > 100) {
      onSwipeRight();
    }
  };

  const getLabelColor = (category: string) => {
    switch (category) {
      case 'screenshot': return 'bg-blue-500';
      case 'blurry':     return 'bg-orange-500';
      case 'meme':       return 'bg-purple-500';
      case 'document':   return 'bg-green-600';
      default:           return 'bg-muted-foreground';
    }
  };

  return (
    <motion.div
      style={{ x, y, rotate, scale, zIndex: isTopCard ? 10 : 0 }}
      drag={isTopCard ? true : false}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      onDragEnd={handleDragEnd}
      whileTap={{ scale: 0.98 }}
      className={`absolute inset-0 w-full h-[65vh] rounded-3xl overflow-hidden shadow-2xl cursor-grab active:cursor-grabbing border border-white/10 ${isTopCard ? '' : 'scale-95 translate-y-4 opacity-40'}`}
    >
      {imgUrl && (
        <img
          src={imgUrl}
          alt={record.fileName}
          className="w-full h-full object-cover pointer-events-none"
        />
      )}

      {/* IA Badge */}
      <div className="absolute top-4 left-4 flex flex-col gap-1 pointer-events-none">
        <div className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1 text-white shadow-lg ${getLabelColor(record.classification.category)}`}>
          <Info size={12} />
          {record.classification.category} {(record.classification.confidence * 100).toFixed(0)}%
        </div>
        {record.classification.category === 'blurry' && (
          <div className="bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-md text-[8px] text-white/80 font-mono">
            Var: {record.classification.laplacianVariance.toFixed(1)}
          </div>
        )}
      </div>

      {/* Swipe-up hint (favorite) */}
      <div className="absolute top-4 right-4 pointer-events-none">
        <div className="bg-black/40 backdrop-blur-md p-2 rounded-xl border border-white/10">
          <Star size={14} className="text-yellow-400" />
        </div>
      </div>

      {/* Fullscreen Button */}
      <button
        onClick={(e) => { e.stopPropagation(); onTap(); }}
        className="absolute bottom-4 right-4 p-3 rounded-full bg-black/40 backdrop-blur-md text-white border border-white/20 hover:bg-black/60 transition-colors"
      >
        <Maximize2 size={20} />
      </button>

      {/* Swipe overlays */}
      <motion.div
        style={{ opacity: opacityLeft }}
        className="absolute inset-0 bg-destructive/60 flex items-center justify-center pointer-events-none"
      >
        <div className="p-6 rounded-full bg-white/20 backdrop-blur-xl border-4 border-white animate-pulse">
          <Trash2 size={80} className="text-white" />
        </div>
      </motion.div>

      <motion.div
        style={{ opacity: opacityRight }}
        className="absolute inset-0 bg-green-500/60 flex items-center justify-center pointer-events-none"
      >
        <div className="p-6 rounded-full bg-white/20 backdrop-blur-xl border-4 border-white animate-pulse">
          <CheckCircle size={80} className="text-white" />
        </div>
      </motion.div>

      <motion.div
        style={{ opacity: opacityUp }}
        className="absolute inset-0 bg-yellow-500/60 flex items-center justify-center pointer-events-none"
      >
        <div className="p-6 rounded-full bg-white/20 backdrop-blur-xl border-4 border-white animate-pulse">
          <Star size={80} className="text-white" />
        </div>
      </motion.div>

      {/* Bottom Gradient + Metadata */}
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/80 to-transparent pointer-events-none" />
      <div className="absolute bottom-6 left-6 pointer-events-none overflow-hidden pr-16">
        <p className="text-xs text-white/60 font-mono uppercase tracking-widest truncate">{record.fileName}</p>
        <p className="text-sm font-bold text-white truncate">
          {(record.fileSize / 1024 / 1024).toFixed(2)} MB · {new Date(record.capturedAt).toLocaleDateString()}
        </p>
      </div>
    </motion.div>
  );
};
