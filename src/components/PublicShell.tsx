import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/useTheme';

/**
 * Cadre des pages hors application (réinitialisation, 404, accès refusé) :
 * même identité que l'accueil et la connexion (logo, halo, grille, thème).
 */
export function PublicShell({ children }: { children: ReactNode }) {
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (!document.documentElement.getAttribute('data-brand')) {
      document.documentElement.setAttribute('data-brand', 'nw');
      return () => document.documentElement.removeAttribute('data-brand');
    }
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background text-foreground">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-16rem] h-[32rem] w-[52rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
        <div
          className="absolute inset-0 opacity-50 dark:opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(hsl(var(--border)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse 60% 50% at 50% 0%, black 30%, transparent 75%)',
            WebkitMaskImage: 'radial-gradient(ellipse 60% 50% at 50% 0%, black 30%, transparent 75%)',
          }}
        />
      </div>

      <header className="relative flex items-center justify-between px-6 py-5 sm:px-10">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary">
            <img src="/nw-logo.png" alt="" className="h-6 w-6 object-contain" style={{ filter: 'brightness(0) invert(1)' }} />
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-bold">New World TV</span>
            <span className="block text-[10px] italic tracking-wider text-muted-foreground">by MANDI'S AFRICA</span>
          </span>
        </Link>
        <Button variant="outline" size="icon" onClick={toggleTheme} className="h-10 w-10 rounded-full bg-card" title="Thème clair / sombre">
          {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </Button>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-6 pb-16">
        <div className="w-full max-w-md animate-fade-in-up">{children}</div>
      </main>
    </div>
  );
}
