import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Package, ArrowRight, Shield, BarChart3, Truck, Users } from 'lucide-react';
import { ROLES_CONFIG } from '@/types/auth';

const Index = () => {
  const features = [
    {
      icon: Shield,
      title: 'Sécurité renforcée',
      description: 'Gestion des rôles et permissions pour chaque utilisateur'
    },
    {
      icon: BarChart3,
      title: 'Tableaux de bord',
      description: 'Visualisation en temps réel de vos indicateurs clés'
    },
    {
      icon: Truck,
      title: 'Suivi des livraisons',
      description: 'Traçabilité complète de vos expéditions'
    },
    {
      icon: Users,
      title: 'Multi-utilisateurs',
      description: '8 rôles différents pour une gestion optimale'
    }
  ];

  const roles = Object.entries(ROLES_CONFIG).slice(0, 6);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg gradient-primary">
              <Package className="h-6 w-6 text-white" />
            </div>
            <span className="text-xl font-bold text-foreground">MANDIS_SCM</span>
          </div>
          <Button asChild className="gradient-primary">
            <Link to="/login">Se connecter</Link>
          </Button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="py-20 px-4">
        <div className="container mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
            <Package className="h-4 w-4" />
            Solution de gestion supply chain
          </div>
          <h1 className="text-4xl md:text-6xl font-bold text-foreground mb-6 leading-tight">
            Gérez votre chaîne<br />
            d'approvisionnement<br />
            <span className="text-primary">avec simplicité</span>
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto mb-8">
            Une plateforme complète pour gérer vos stocks, commandes, livraisons et équipes 
            avec des rôles personnalisés pour chaque membre.
          </p>
          <Button size="lg" asChild className="gradient-primary h-12 px-8">
            <Link to="/login">
              Accéder à la plateforme
              <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 px-4 bg-muted/30">
        <div className="container mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-foreground mb-4">Fonctionnalités clés</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Tout ce dont vous avez besoin pour gérer efficacement votre supply chain
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature) => (
              <Card key={feature.title} className="border-border/50 hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="p-3 rounded-xl bg-primary/10 w-fit mb-4">
                    <feature.icon className="h-6 w-6 text-primary" />
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>{feature.description}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Roles Section */}
      <section className="py-20 px-4">
        <div className="container mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-foreground mb-4">8 rôles utilisateurs</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Chaque membre de votre équipe accède uniquement aux fonctionnalités dont il a besoin
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 max-w-4xl mx-auto">
            {roles.map(([key, config]) => (
              <div 
                key={key} 
                className="flex items-center gap-3 p-4 rounded-xl border border-border/50 bg-card hover:bg-muted/30 transition-colors"
              >
                <div className={`w-3 h-3 rounded-full ${config.color}`} />
                <div>
                  <p className="font-medium text-foreground">{config.label}</p>
                  <p className="text-sm text-muted-foreground">{config.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-4">
        <div className="container mx-auto">
          <div className="gradient-primary rounded-2xl p-12 text-center text-white">
            <h2 className="text-3xl font-bold mb-4">Prêt à optimiser votre supply chain ?</h2>
            <p className="text-white/80 max-w-xl mx-auto mb-8">
              Rejoignez des centaines d'entreprises qui font confiance à MANDIS_SCM pour gérer leurs opérations.
            </p>
            <Button size="lg" variant="secondary" asChild className="h-12 px-8">
              <Link to="/login">
                Se connecter
                <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8 px-4">
        <div className="container mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded gradient-primary">
              <Package className="h-4 w-4 text-white" />
            </div>
            <span className="font-semibold text-foreground">MANDIS_SCM</span>
          </div>
          <p className="text-sm text-muted-foreground">
            © 2026 MANDIS_SCM. Tous droits réservés.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
