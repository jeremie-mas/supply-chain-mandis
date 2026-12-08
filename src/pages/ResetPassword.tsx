import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { backend } from '@/lib/backend';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PublicShell } from '@/components/PublicShell';
import { Eye, EyeOff, Loader2, CheckCircle, ArrowLeft, ArrowRight, KeyRound, Lock, Link as LinkIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const ResetPassword = () => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    // Listen for PASSWORD_RECOVERY event
    const { data: { subscription } } = backend.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecovery(true);
      }
    });

    // Check URL hash for recovery token
    const hash = window.location.hash;
    if (hash.includes('type=recovery')) {
      setIsRecovery(true);
    }

    return () => subscription.unsubscribe();
  }, []);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      toast({ title: 'Erreur', description: 'Les mots de passe ne correspondent pas', variant: 'destructive' });
      return;
    }
    if (password.length < 6) {
      toast({ title: 'Erreur', description: 'Le mot de passe doit contenir au moins 6 caractères', variant: 'destructive' });
      return;
    }
    setIsLoading(true);
    try {
      const { error } = await backend.auth.updateUser({ password });
      if (error) {
        toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
      } else {
        setSuccess(true);
        toast({ title: 'Succès', description: 'Votre mot de passe a été mis à jour' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <PublicShell>
      {success ? (
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <CheckCircle className="h-7 w-7" />
          </span>
          <h1 className="mt-6 text-2xl font-bold tracking-tight">Mot de passe mis à jour</h1>
          <p className="mt-2 text-sm text-muted-foreground">Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.</p>
          <Button className="mt-8 h-12 w-full rounded-xl text-base font-semibold" onClick={() => navigate('/login')}>
            Se connecter <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      ) : !isRecovery ? (
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
            <LinkIcon className="h-7 w-7" />
          </span>
          <h1 className="mt-6 text-2xl font-bold tracking-tight">Lien invalide ou expiré</h1>
          <p className="mt-2 text-sm text-muted-foreground">Demandez un nouveau lien de réinitialisation depuis la page de connexion.</p>
          <Button variant="outline" className="mt-8 h-11 w-full rounded-xl bg-card" onClick={() => navigate('/login')}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Retour à la connexion
          </Button>
        </div>
      ) : (
        <>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card">
            <KeyRound className="h-5 w-5 text-primary" />
          </span>
          <h1 className="mt-6 text-3xl font-bold tracking-tight">Nouveau mot de passe</h1>
          <p className="mt-2 text-sm text-muted-foreground">Choisissez un nouveau mot de passe pour votre compte (6 caractères minimum).</p>
          <form onSubmit={handleReset} className="mt-8 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="new-password">Nouveau mot de passe</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="h-12 rounded-xl bg-card pl-10 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirmer le mot de passe</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  className="h-12 rounded-xl bg-card pl-10"
                />
              </div>
            </div>
            <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold shadow-lg shadow-primary/25" disabled={isLoading}>
              {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Mise à jour...</> : 'Mettre à jour le mot de passe'}
            </Button>
          </form>
        </>
      )}
    </PublicShell>
  );
};

export default ResetPassword;
