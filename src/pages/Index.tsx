import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/useTheme';
import {
  ArrowRight, BarChart3, Truck, ShieldCheck, Boxes, Wallet, Sparkles, Radio, Globe2,
  ShoppingCart, CheckCircle2, TrendingUp, Moon, Sun, ClipboardCheck, PackageCheck, BellRing,
} from 'lucide-react';

/** Capture du tableau de bord, en version claire ou sombre selon le thème. */
const DashboardShot = ({ className = '', position = 'top left' }: { className?: string; position?: string }) => (
  <>
    <img
      src="/landing/dashboard-light.webp"
      alt="Tableau de bord de la plateforme : indicateurs, flux des ventes et alertes de stock"
      className={`dark:hidden ${className}`}
      style={{ objectPosition: position }}
      width={2880}
      height={1800}
    />
    <img
      src="/landing/dashboard-dark.webp"
      alt=""
      aria-hidden
      className={`hidden dark:block ${className}`}
      style={{ objectPosition: position }}
      width={2880}
      height={1800}
    />
  </>
);

const features = [
  {
    icon: Boxes,
    title: 'Stocks multi-entrepôts',
    description: 'Quantités par pays et par entrepôt, seuils personnalisés et alertes avant la rupture.',
  },
  {
    icon: ClipboardCheck,
    title: 'Circuit de validation',
    description: 'Chaque commande suit son parcours : validation opérations, ventes, préparation, expédition.',
  },
  {
    icon: Truck,
    title: 'Livraisons tracées',
    description: 'Transporteurs, bons de livraison et confirmation de réception conforme ou non.',
  },
  {
    icon: Wallet,
    title: 'Paiements et bordereaux',
    description: 'Encaissements validés par la comptabilité, bordereaux et relances en un coup d’œil.',
  },
  {
    icon: Sparkles,
    title: 'Assistant IA',
    description: 'Posez vos questions sur l’activité et recevez anomalies et recommandations.',
  },
  {
    icon: ShieldCheck,
    title: 'Rôles et permissions',
    description: 'Chaque profil voit ses modules : direction, logistique, ventes, comptabilité, partenaires.',
  },
];

const steps = [
  { icon: ShoppingCart, title: 'Commandez', text: 'Partenaires et équipes saisissent leurs commandes en quelques clics.' },
  { icon: CheckCircle2, title: 'Validez', text: 'Les responsables valident, préparent et expédient, avec notifications à chaque étape.' },
  { icon: PackageCheck, title: 'Livrez et suivez', text: 'Réception confirmée, stock mis à jour, paiement rapproché automatiquement.' },
];

const Index = () => {
  const { theme, toggleTheme } = useTheme();

  // Identité New World (accent bleu) sur la page publique
  useEffect(() => {
    document.documentElement.setAttribute('data-brand', 'nw');
    return () => document.documentElement.removeAttribute('data-brand');
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary">
              <img src="/nw-logo.png" alt="" className="h-6 w-6 object-contain" style={{ filter: 'brightness(0) invert(1)' }} />
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-bold">New World TV</span>
              <span className="block text-[10px] italic tracking-wider text-muted-foreground">by MANDI'S AFRICA</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
            <a href="#plateforme" className="transition-colors hover:text-foreground">Plateforme</a>
            <a href="#fonctionnalites" className="transition-colors hover:text-foreground">Fonctionnalités</a>
            <a href="#fonctionnement" className="transition-colors hover:text-foreground">Fonctionnement</a>
          </nav>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={toggleTheme} className="h-10 w-10 rounded-full bg-card" title="Thème clair / sombre">
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </Button>
            <Button asChild className="h-10 rounded-full px-5">
              <Link to="/login">Se connecter</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        {/* Halo + grille discrète */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-[-18rem] h-[38rem] w-[62rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
          <div
            className="absolute inset-0 opacity-[0.5] dark:opacity-[0.25]"
            style={{
              backgroundImage:
                'linear-gradient(hsl(var(--border)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)) 1px, transparent 1px)',
              backgroundSize: '56px 56px',
              maskImage: 'radial-gradient(ellipse 70% 55% at 50% 0%, black 30%, transparent 75%)',
              WebkitMaskImage: 'radial-gradient(ellipse 70% 55% at 50% 0%, black 30%, transparent 75%)',
            }}
          />
        </div>

        <div className="container relative mx-auto px-4 pb-10 pt-16 md:pt-24">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center animate-fade-in-up">
            <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Plateforme supply chain en temps réel
            </span>

            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight md:text-6xl">
              Pilotez toute votre chaîne
              <br className="hidden sm:block" />{' '}
              <span className="bg-gradient-to-r from-primary to-[hsl(262_80%_60%)] bg-clip-text text-transparent">
                d'approvisionnement
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">
              Stocks, commandes, livraisons et paiements réunis dans un seul tableau de bord,
              avec des accès adaptés à chaque rôle et à chaque pays.
            </p>

            <div className="mt-9 flex flex-col items-center gap-3 sm:flex-row">
              <Button size="lg" asChild className="h-12 rounded-full px-7 text-base font-semibold shadow-lg shadow-primary/25">
                <Link to="/login">
                  Accéder à la plateforme
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="h-12 rounded-full bg-card px-7 text-base">
                <a href="#fonctionnalites">Découvrir les fonctionnalités</a>
              </Button>
            </div>

            <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-1.5"><Radio className="h-4 w-4 text-primary" /> Mises à jour en direct</li>
              <li className="flex items-center gap-1.5"><Globe2 className="h-4 w-4 text-primary" /> Multi-pays</li>
              <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-primary" /> Accès par rôle</li>
            </ul>
          </div>
        </div>

        {/* Capture du tableau de bord */}
        <div id="plateforme" className="container relative mx-auto scroll-mt-24 px-4 pb-20">
          <div className="relative mx-auto max-w-6xl animate-fade-in-up stagger-3">
            <div aria-hidden className="absolute -inset-x-10 -bottom-10 top-16 rounded-[3rem] bg-primary/20 blur-3xl" />

            <div className="relative rounded-[1.25rem] border border-border bg-card/70 p-2 shadow-2xl shadow-primary/10 backdrop-blur md:rounded-[1.75rem] md:p-3">
              {/* Barre de fenêtre */}
              <div className="flex items-center gap-1.5 px-2 pb-2 md:pb-3">
                <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                <span className="ml-3 hidden h-6 flex-1 max-w-xs items-center rounded-full bg-muted px-3 text-[11px] text-muted-foreground sm:flex">
                  Tableau de bord · New World TV
                </span>
              </div>
              <div className="overflow-hidden rounded-xl border border-border md:rounded-2xl">
                <DashboardShot className="block h-auto w-full" />
              </div>
            </div>

            {/* Cartes flottantes */}
            <div className="absolute -left-6 top-1/3 hidden w-56 rounded-2xl border border-border bg-card p-4 shadow-xl lg:block animate-fade-in-up stagger-5">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                  <TrendingUp className="h-4 w-4" />
                </span>
                Chiffre d'affaires
              </div>
              <p className="mt-2 text-xl font-bold">+64,9 %</p>
              <p className="text-xs text-muted-foreground">vs période précédente</p>
            </div>
            <div className="absolute -right-6 bottom-16 hidden w-64 rounded-2xl border border-border bg-card p-4 shadow-xl lg:block animate-fade-in-up stagger-6">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <BellRing className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Commande livrée</p>
                  <p className="text-xs text-muted-foreground">CMD-2026-1042 · Boutique Lomé Centre</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Chiffres clés */}
      <section className="border-y border-border bg-card">
        <div className="container mx-auto grid grid-cols-2 gap-6 px-4 py-10 md:grid-cols-4">
          {[
            { value: '3 s', label: 'pour voir chaque changement' },
            { value: '15', label: 'rôles avec leurs propres accès' },
            { value: '100 %', label: 'des étapes tracées' },
            { value: '24/7', label: 'accessible partout' },
          ].map(s => (
            <div key={s.label} className="text-center">
              <p className="text-3xl font-extrabold tracking-tight text-primary">{s.value}</p>
              <p className="mt-1 text-sm text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Fonctionnalités */}
      <section id="fonctionnalites" className="scroll-mt-20 px-4 py-20 md:py-28">
        <div className="container mx-auto">
          <div className="mx-auto mb-14 max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-primary">Fonctionnalités</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight md:text-4xl">Tout votre circuit, de l'entrepôt au client</h2>
            <p className="mt-4 text-muted-foreground">
              Une seule plateforme pour les équipes internes et les partenaires terrain.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {/* Grande carte avec aperçu */}
            <div className="group relative overflow-hidden rounded-3xl border border-border bg-card p-7 lg:col-span-2 lg:row-span-2">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-muted/60">
                <BarChart3 className="h-5 w-5 text-primary" />
              </span>
              <h3 className="mt-5 text-xl font-semibold">Un tableau de bord qui va à l'essentiel</h3>
              <p className="mt-2 max-w-md text-sm text-muted-foreground">
                Indicateurs comparés à la période précédente, flux des ventes encaissées et en attente,
                alertes de stock et inventaire triable : chaque rôle voit ce qui le concerne.
              </p>
              <div className="relative mt-7 h-64 overflow-hidden rounded-2xl border border-border bg-muted/50 md:h-80">
                {/* Gros plan sur le flux des ventes et les alertes de stock */}
                <DashboardShot className="absolute left-6 top-6 w-[180%] max-w-none origin-top-left -translate-x-[18%] -translate-y-[53%] rounded-xl border border-border shadow-xl transition-transform duration-700 group-hover:scale-[1.02]" />
              </div>
            </div>

            {features.slice(0, 2).map(f => (
              <FeatureCard key={f.title} {...f} />
            ))}
          </div>

          <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {features.slice(2).map(f => (
              <FeatureCard key={f.title} {...f} />
            ))}
          </div>
        </div>
      </section>

      {/* Fonctionnement */}
      <section id="fonctionnement" className="scroll-mt-20 border-t border-border bg-card/50 px-4 py-20 md:py-28">
        <div className="container mx-auto">
          <div className="mx-auto mb-14 max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-primary">Fonctionnement</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight md:text-4xl">Trois étapes, zéro ressaisie</h2>
          </div>
          <div className="relative grid gap-6 md:grid-cols-3">
            <div aria-hidden className="absolute left-[16%] right-[16%] top-7 hidden h-px bg-gradient-to-r from-transparent via-border to-transparent md:block" />
            {steps.map((s, i) => (
              <div key={s.title} className="relative flex flex-col items-center text-center">
                <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-card shadow-sm">
                  <s.icon className="h-6 w-6 text-primary" />
                  <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                    {i + 1}
                  </span>
                </span>
                <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 max-w-xs text-sm text-muted-foreground">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Appel à l'action */}
      <section className="px-4 py-20">
        <div className="container mx-auto">
          <div className="relative overflow-hidden rounded-3xl bg-primary px-8 py-14 text-center text-primary-foreground md:px-16 md:py-20">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.35) 1px, transparent 1px)',
                backgroundSize: '44px 44px',
                maskImage: 'radial-gradient(ellipse at center, black 20%, transparent 70%)',
                WebkitMaskImage: 'radial-gradient(ellipse at center, black 20%, transparent 70%)',
              }}
            />
            <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/15 blur-3xl" />
            <h2 className="relative text-3xl font-bold tracking-tight md:text-4xl">Prêt à piloter votre supply chain ?</h2>
            <p className="relative mx-auto mt-4 max-w-xl text-primary-foreground/80">
              Rejoignez les équipes et partenaires qui gèrent leurs opérations avec New World TV.
            </p>
            <Button size="lg" variant="secondary" asChild className="relative mt-8 h-12 rounded-full bg-white px-8 text-base font-semibold text-primary hover:bg-white/90">
              <Link to="/login">
                Se connecter
                <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Pied de page */}
      <footer className="border-t border-border px-4 py-8">
        <div className="container mx-auto flex flex-col items-center justify-between gap-4 md:flex-row">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <img src="/nw-logo.png" alt="" className="h-5 w-5 object-contain" style={{ filter: 'brightness(0) invert(1)' }} />
            </span>
            <span className="text-sm font-semibold">New World TV</span>
          </div>
          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} New World TV — by Mandi's Africa. Tous droits réservés.
          </p>
        </div>
      </footer>
    </div>
  );
};

const FeatureCard = ({ icon: Icon, title, description }: { icon: React.ElementType; title: string; description: string }) => (
  <div className="group rounded-3xl border border-border bg-card p-7 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5">
    <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-muted/60 transition-colors group-hover:border-primary/30 group-hover:bg-primary/10">
      <Icon className="h-5 w-5 text-primary" />
    </span>
    <h3 className="mt-5 text-lg font-semibold">{title}</h3>
    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
  </div>
);

export default Index;
