import React from 'react';
import { LayoutGrid, Sparkles, Settings, Trash2 } from 'lucide-react';

type View = 'dashboard' | 'swipe' | 'trash' | 'debug';

interface MainShellProps {
  children: React.ReactNode;
  currentView?: View;
  onViewChange?: (view: View) => void;
  onOpenSettings?: () => void;
}

export const MainShell: React.FC<MainShellProps> = ({
  children,
  currentView = 'dashboard',
  onViewChange,
  onOpenSettings,
}) => {
  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4 flex items-center justify-between border-b border-border/40 sticky top-0 bg-background/80 backdrop-blur-md z-50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-primary-foreground" />
          </div>
          <h1 className="font-bold text-xl tracking-tight">
            CleanShot <span className="text-muted-foreground">AI</span>
          </h1>
        </div>
        <button
          onClick={onOpenSettings}
          className="p-2 rounded-full hover:bg-muted transition-colors"
          aria-label="Ajustes"
        >
          <Settings className="w-5 h-5" />
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto w-full max-w-md mx-auto relative px-4 py-6">
        {children}
      </main>

      {/* Bottom Navigation */}
      <nav className="border-t border-border/40 bg-background/80 backdrop-blur-md px-8 py-3 flex items-center justify-between sticky bottom-0 z-50">
        <NavButton
          icon={<LayoutGrid />}
          label="Galería"
          active={currentView === 'dashboard'}
          onClick={() => onViewChange?.('dashboard')}
        />
        <NavButton
          icon={<Sparkles />}
          label="Limpieza"
          active={currentView === 'swipe'}
          onClick={() => onViewChange?.('swipe')}
        />
        <NavButton
          icon={<Trash2 />}
          label="Papelera"
          active={currentView === 'trash'}
          onClick={() => onViewChange?.('trash')}
        />
      </nav>
    </div>
  );
};

const NavButton = ({
  icon,
  label,
  active = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick?: () => void;
}) => (
  <button
    onClick={onClick}
    className={`flex flex-col items-center gap-1 transition-all ${active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}
  >
    <div className={`p-1 rounded-md transition-colors ${active ? 'bg-primary/10' : ''}`}>
      {React.cloneElement(icon as React.ReactElement, { size: 24 })}
    </div>
    <span className="text-[10px] uppercase font-bold tracking-widest">{label}</span>
  </button>
);
