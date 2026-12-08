import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { backend } from '@/lib/backend';
import { useTheme } from '@/hooks/useTheme';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, MailCheck, Moon, Sun,
  Radio, Globe2, ShieldCheck, Smartphone,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

// iPhone ou iPad (les iPad récents se présentent comme un Mac tactile)
const isIOS = typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1));

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { theme, toggleTheme } = useTheme();

  // Identité New World (accent bleu), comme la page d'accueil
  useEffect(() => {
    document.documentElement.setAttribute('data-brand', 'nw');
    return () => document.documentElement.removeAttribute('data-brand');
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const result = await login(email, password);
      if (result.success) {
        toast({ title: 'Connexion réussie', description: 'Bienvenue sur votre tableau de bord' });
        navigate('/dashboard');
      } else {
        toast({ title: 'Erreur de connexion', description: result.error || 'Email ou mot de passe incorrect', variant: 'destructive' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const { error } = await backend.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
      } else {
        setResetSent(true);
        toast({ title: 'Email envoyé', description: 'Consultez votre boîte mail pour réinitialiser votre mot de passe' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const backToLogin = () => { setForgotMode(false); setResetSent(false); };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Colonne formulaire */}
      <div className="flex w-full flex-col px-6 py-6 sm:px-10 lg:w-[46%] xl:w-[42%]">
        <div className="flex items-center justify-between">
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
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm animate-fade-in-up">
            {forgotMode && resetSent ? (
              <div className="text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                  <MailCheck className="h-7 w-7" />
                </span>
                <h1 className="mt-6 text-2xl font-bold tracking-tight">Vérifiez votre boîte mail</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Un lien de réinitialisation a été envoyé à <strong className="text-foreground">{email}</strong>.
                </p>
                <Button variant="outline" className="mt-8 h-11 w-full rounded-xl bg-card" onClick={backToLogin}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> Retour à la connexion
                </Button>
              </div>
            ) : (
              <>
                <h1 className="text-3xl font-bold tracking-tight">
                  {forgotMode ? 'Mot de passe oublié' : 'Bon retour 👋'}
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  {forgotMode
                    ? 'Entrez votre email pour recevoir un lien de réinitialisation.'
                    : 'Connectez-vous pour accéder à votre espace.'}
                </p>

                <form onSubmit={forgotMode ? handleForgotPassword : handleLogin} className="mt-8 space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        placeholder="votre@email.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className="h-12 rounded-xl bg-card pl-10"
                      />
                    </div>
                  </div>

                  {!forgotMode && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="password">Mot de passe</Label>
                        <button type="button" onClick={() => setForgotMode(true)} className="text-xs font-medium text-primary hover:underline">
                          Mot de passe oublié ?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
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
                  )}

                  <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold shadow-lg shadow-primary/25" disabled={isLoading}>
                    {isLoading ? (
                      <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{forgotMode ? 'Envoi...' : 'Connexion...'}</>
                    ) : (
                      <>{forgotMode ? 'Envoyer le lien' : 'Se connecter'}<ArrowRight className="ml-2 h-4 w-4" /></>
                    )}
                  </Button>

                  {forgotMode && (
                    <Button type="button" variant="ghost" className="h-11 w-full rounded-xl" onClick={backToLogin}>
                      <ArrowLeft className="mr-2 h-4 w-4" /> Retour à la connexion
                    </Button>
                  )}
                </form>

                {!forgotMode && (
                  <p className="mt-8 text-center text-xs text-muted-foreground">
                    Pas encore de compte ? Votre accès est créé par votre administrateur.
                  </p>
                )}

                {!forgotMode && isIOS && (
                  <a
                    href="/m/"
                    className="mt-6 flex items-center gap-3 rounded-2xl border bg-card p-4 text-left transition-colors hover:bg-accent"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Smartphone className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">Application iPhone</span>
                      <span className="block text-xs text-muted-foreground">
                        Ouvrez la version mobile, puis Partager → « Sur l'écran d'accueil ».
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  </a>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <Link to="/" className="inline-flex items-center gap-1 hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> Accueil
          </Link>
          <span>© {new Date().getFullYear()} New World TV</span>
        </div>
      </div>

      {/* Panneau visuel */}
      <div className="hidden flex-1 p-3 lg:block">
        <div className="relative flex h-full flex-col overflow-hidden rounded-[2rem] bg-primary px-12 pt-14 text-primary-foreground xl:px-16">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,.3) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.3) 1px, transparent 1px)',
              backgroundSize: '48px 48px',
              maskImage: 'radial-gradient(ellipse 80% 60% at 30% 10%, black 20%, transparent 70%)',
              WebkitMaskImage: 'radial-gradient(ellipse 80% 60% at 30% 10%, black 20%, transparent 70%)',
            }}
          />
          <div aria-hidden className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-white/15 blur-3xl" />
          <div aria-hidden className="absolute -bottom-40 left-10 h-96 w-96 rounded-full bg-[hsl(262_80%_60%)]/40 blur-3xl" />

          <div className="relative max-w-lg animate-fade-in-up">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-emerald-300" /> Plateforme supply chain
            </span>
            <h2 className="mt-5 text-4xl font-bold leading-tight tracking-tight xl:text-[2.75rem]">
              Toute votre chaîne d'approvisionnement, en un coup d'œil.
            </h2>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-primary-foreground/85">
              <li className="flex items-center gap-1.5"><Radio className="h-4 w-4" /> Temps réel</li>
              <li className="flex items-center gap-1.5"><Globe2 className="h-4 w-4" /> Multi-pays</li>
              <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" /> Accès par rôle</li>
            </ul>
          </div>

          {/* Aperçu du tableau de bord qui déborde en bas à droite */}
          <div className="relative mt-12 flex-1">
            <div className="absolute left-0 top-0 w-[135%] rounded-tl-2xl border border-white/20 bg-white/10 p-2 shadow-2xl backdrop-blur animate-fade-in-up stagger-3">
              <img
                src="/landing/dashboard-light.webp"
                alt="Aperçu du tableau de bord"
                className="block w-full rounded-tl-xl dark:hidden"
                width={2880}
                height={1800}
              />
              <img
                src="/landing/dashboard-dark.webp"
                alt=""
                aria-hidden
                className="hidden w-full rounded-tl-xl dark:block"
                width={2880}
                height={1800}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
