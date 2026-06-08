import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Package, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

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
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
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

  return (
    <div className="min-h-screen flex">
      {/* Left side - Branding */}
      <div className="hidden lg:flex lg:w-1/2 gradient-primary relative overflow-hidden animate-fade-in">
        <div className="absolute inset-0 bg-black/20" />
        
        <div className="relative z-10 flex flex-col justify-center px-12 text-white">
        {!collapsed && (
          <div className="relative flex items-center justify-center mb-8" style={{ width: '220px', height: '100px' }}>
            
            {/* Logo New World — haut gauche */}
            <div className="absolute top-0 left-0">
              <img
                src="/nw-logo.png"
                alt="New World TV"
                className="h-16 w-auto max-w-[130px] object-contain"
                style={{ filter: 'brightness(0) invert(1)' }}
              />
            </div>

            {/* "by" — centre */}
            <span
              className="absolute text-white/60 italic font-light"
              style={{ fontSize: '13px', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}
            >
              by
            </span>

            {/* Logo Mandi's — bas droite */}
            <div className="absolute bottom-0 right-0 bg-white border-b-2 border-[#F07800] px-2 py-1">
              <img
                src="/ma-logo.png"
                alt="Mandi's @frica Network"
                className="h-14 w-auto max-w-[120px] object-contain"
              />
            </div>

          </div>
        )}
          <h1 className="text-4xl font-bold mb-4 leading-tight">
            Gérez votre chaîne d'approvisionnement avec efficacité
          </h1>
          <p className="text-lg text-white/80 mb-8">
            Solution complète pour la gestion des stocks, commandes, livraisons et suivi financier.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-white/10 backdrop-blur-sm">
              <div className="text-2xl font-bold">6</div>
              <div className="text-sm text-white/70">Pays couverts</div>
            </div>
            <div className="p-4 rounded-lg bg-white/10 backdrop-blur-sm">
              <div className="text-2xl font-bold">100%</div>
              <div className="text-sm text-white/70">Sécurisé</div>
            </div>
          </div>
        </div>
        <div className="absolute -bottom-20 -right-20 w-80 h-80 rounded-full bg-white/5" />
        <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-white/5" />
      </div>

      {/* Right side - Login Form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2 mb-8 justify-center">
            <div className="p-2 rounded-lg gradient-primary">
              <Package className="h-6 w-6 text-white" />
            </div>
            <span className="text-2xl font-bold text-foreground">SCM Pro</span>
          </div>

          <Card className="border-0 shadow-xl animate-scale-in">
            <CardHeader className="space-y-1">
              <CardTitle className="text-xl font-bold">
                {forgotMode ? 'Mot de passe oublié' : 'Connexion'}
              </CardTitle>
              <CardDescription>
                {forgotMode
                  ? 'Entrez votre email pour recevoir un lien de réinitialisation'
                  : 'Entrez vos identifiants pour accéder à votre espace'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {forgotMode ? (
                resetSent ? (
                  <div className="text-center space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Un email de réinitialisation a été envoyé à <strong>{email}</strong>.
                      Vérifiez votre boîte de réception.
                    </p>
                    <Button variant="outline" className="w-full" onClick={() => { setForgotMode(false); setResetSent(false); }}>
                      Retour à la connexion
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="reset-email">Email</Label>
                      <Input id="reset-email" type="email" placeholder="votre@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-11" />
                    </div>
                    <Button type="submit" className="w-full h-11 gradient-primary" disabled={isLoading}>
                      {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Envoi...</> : 'Envoyer le lien'}
                    </Button>
                    <Button type="button" variant="ghost" className="w-full" onClick={() => setForgotMode(false)}>
                      Retour à la connexion
                    </Button>
                  </form>
                )
              ) : (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" type="email" placeholder="votre@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-11" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">Mot de passe</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={6}
                        className="h-11 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button type="button" onClick={() => setForgotMode(true)} className="text-sm text-primary hover:underline">
                      Mot de passe oublié ?
                    </button>
                  </div>
                  <Button type="submit" className="w-full h-11 gradient-primary" disabled={isLoading}>
                    {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Connexion...</> : 'Se connecter'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Login;
