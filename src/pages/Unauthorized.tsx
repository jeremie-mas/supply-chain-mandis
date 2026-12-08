import { Link } from 'react-router-dom';
import { ShieldX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PublicShell } from '@/components/PublicShell';

const Unauthorized = () => {
  return (
    <PublicShell>
      <div className="text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
          <ShieldX className="h-7 w-7" />
        </span>
        <h1 className="mt-6 text-2xl font-bold tracking-tight">Accès non autorisé</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Vous n'avez pas les permissions nécessaires pour accéder à cette page.
          Contactez votre administrateur si vous pensez qu'il s'agit d'une erreur.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button asChild variant="outline" className="h-11 rounded-xl bg-card">
            <Link to="/dashboard">Retour au tableau de bord</Link>
          </Button>
          <Button asChild className="h-11 rounded-xl">
            <Link to="/login">Se reconnecter</Link>
          </Button>
        </div>
      </div>
    </PublicShell>
  );
};

export default Unauthorized;
