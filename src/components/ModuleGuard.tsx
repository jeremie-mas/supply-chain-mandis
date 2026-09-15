import { ReactNode } from 'react';
import { useModuleAccess } from '@/hooks/useModuleAccess';
import { ShieldAlert, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ModuleGuardProps {
  moduleKey?: string;
  moduleName?: string;
  children: ReactNode;
}

export default function ModuleGuard({ moduleKey, moduleName, children }: ModuleGuardProps) {
  const { hasModuleAccess, loading, refetch } = useModuleAccess();

  if (!moduleKey) return <>{children}</>;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const allowed = hasModuleAccess(moduleKey);

  if (!allowed) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[450px] p-6 text-center">
        <div className="p-4 rounded-full bg-destructive/10 text-destructive mb-4">
          <ShieldAlert className="h-12 w-12" />
        </div>
        <h2 className="text-xl font-bold text-foreground">
          Module « {moduleName || moduleKey} » non accessible
        </h2>
        <p className="text-muted-foreground text-sm max-w-md mt-2 mb-6">
          Votre profil ne dispose pas actuellement des autorisations pour ce module, ou l'accès a été restreint dans les paramètres par un administrateur.
        </p>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Vérifier les accès
          </Button>
          <Button variant="secondary" size="sm" onClick={() => window.history.back()}>
            Retour
          </Button>
        </div>
        <p className="text-xs text-muted-foreground/70 mt-6 italic">
          ⚡ Synchronisation en direct : dès qu'un administrateur active ce module dans les Paramètres, cette page se déverrouille automatiquement.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
