import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Package, ArrowRight, Shield, BarChart3, Truck, Users } from 'lucide-react';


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

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="bg-white rounded-lg px-3 py-1.5">
            <img src="/nw-logo.png" alt="New World TV" className="h-8 w-auto object-contain" />
          </div>
          <Button asChild className="bg-[#1D44E8] hover:bg-[#0F2899] text-white">
            <Link to="/login">Se connecter</Link>
          </Button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#06101E] min-h-[90vh] flex items-center">
        {/* Image principale plein fond */}
        <div className="absolute inset-0">
          <img
            src="/hero-1.jpg"
            alt=""
            className="w-full h-full object-cover object-center opacity-40"
          />
          {/* Voile uniforme pour lisibilité du texte centré */}
          <div className="absolute inset-0 bg-[#06101E]/70" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06101E] via-transparent to-[#06101E]/60" />
        </div>

        <div className="container mx-auto px-4 relative z-10">
          <div className="max-w-3xl mx-auto flex flex-col items-center text-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 text-white/80 text-xs font-semibold uppercase tracking-widest mb-8 backdrop-blur-sm">
              <Package className="h-3.5 w-3.5" />
              Solution de gestion supply chain
            </div>

            <h1 className="text-4xl md:text-6xl font-black text-white mb-6 leading-tight">
              Gérez votre chaîne<br />
              d'approvisionnement<br />
              <span className="text-[#1D44E8]">avec simplicité</span>
            </h1>

            <p className="text-lg text-white/65 max-w-xl mx-auto mb-10 leading-relaxed">
              Une plateforme complète pour gérer vos stocks, commandes, livraisons et équipes
              avec des rôles personnalisés pour chaque membre.
            </p>

            <Button size="lg" asChild className="bg-[#1D44E8] hover:bg-[#0F2899] text-white h-13 px-8 font-bold rounded-full">
              <Link to="/login">
                Accéder à la plateforme
                <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
          </div>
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
                  <div className="p-3 rounded-xl bg-[#1D44E8]/10 w-fit mb-4">
                    <feature.icon className="h-6 w-6 text-[#1D44E8]" />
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

      {/* CTA */}
      <section className="py-20 px-4">
        <div className="container mx-auto">
          <div className="bg-[#1D44E8] rounded-2xl p-12 text-center text-white">
            <h2 className="text-3xl font-bold mb-4">Prêt à optimiser votre supply chain ?</h2>
            <p className="text-white/80 max-w-xl mx-auto mb-8">
              Rejoignez les partenaires qui font confiance à New World TV pour gérer leurs opérations.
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
          <div className="bg-white rounded-lg px-2.5 py-1.5">
            <img src="/nw-logo.png" alt="New World TV" className="h-6 w-auto object-contain" />
          </div>
          <p className="text-sm text-muted-foreground">
            © 2026 New World TV — by Mandi's Africa. Tous droits réservés.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
