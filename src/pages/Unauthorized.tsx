import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ShieldX } from 'lucide-react';

const Unauthorized = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center space-y-6">
        <div className="inline-flex p-4 rounded-full bg-destructive/10">
          <ShieldX className="h-16 w-16 text-destructive" />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Accès non autorisé</h1>
          <p className="text-muted-foreground max-w-md">
            Vous n'avez pas les permissions nécessaires pour accéder à cette page.
            Contactez votre administrateur si vous pensez qu'il s'agit d'une erreur.
          </p>
        </div>
        <div className="flex gap-4 justify-center">
          <Button asChild variant="outline">
            <Link to="/dashboard">Retour au tableau de bord</Link>
          </Button>
          <Button asChild>
            <Link to="/login">Se reconnecter</Link>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Unauthorized;
