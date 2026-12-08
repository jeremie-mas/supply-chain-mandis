import { Link, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PublicShell } from '@/components/PublicShell';

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error('404 Error: User attempted to access non-existent route:', location.pathname);
  }, [location.pathname]);

  return (
    <PublicShell>
      <div className="text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-card">
          <Compass className="h-7 w-7 text-primary" />
        </span>
        <p className="mt-6 bg-gradient-to-r from-primary to-[hsl(262_80%_60%)] bg-clip-text text-7xl font-extrabold tracking-tight text-transparent">404</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">Page introuvable</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          L'adresse <span className="font-mono text-foreground">{location.pathname}</span> ne correspond à aucune page.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button asChild variant="outline" className="h-11 rounded-xl bg-card">
            <Link to="/"><ArrowLeft className="mr-2 h-4 w-4" /> Accueil</Link>
          </Button>
          <Button asChild className="h-11 rounded-xl">
            <Link to="/dashboard">Tableau de bord</Link>
          </Button>
        </div>
      </div>
    </PublicShell>
  );
};

export default NotFound;
