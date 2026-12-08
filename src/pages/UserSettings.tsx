import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { backend } from '@/lib/backend';
import { ROLES_CONFIG, type UserRole } from '@/types/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  User, Mail, Lock, Save, Loader2, CheckCircle, Camera,
  Package, CreditCard, Truck, ArrowRight, MapPin, Tv,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type FieldRole = 'client_grossiste' | 'boutique' | 'commercial_terrain' | 'point_de_vente';

interface QuickLink {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

interface RoleWorkflow {
  steps: string[];
  payFirst: boolean;
  badge: string;
  badgeClass: string;
  description: string;
  links: QuickLink[];
}

const WORKFLOW: Record<FieldRole, RoleWorkflow> = {
  client_grossiste: {
    steps: ['Catalogue', 'Commande', 'Paiement', 'Livraison'],
    payFirst: true,
    badge: 'Paiement avant livraison',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    description: 'Vous passez vos commandes et effectuez le paiement avant de recevoir votre livraison.',
    links: [
      { label: 'Commandes', href: '/dashboard/orders', icon: Package, description: 'Mes commandes en cours' },
      { label: 'Paiements', href: '/dashboard/payments', icon: CreditCard, description: 'Gérer mes paiements' },
      { label: 'Livraisons', href: '/dashboard/deliveries', icon: Truck, description: 'Suivi des livraisons' },
    ],
  },
  boutique: {
    steps: ['Commande', 'Livraison', 'Confirmation', 'Paiement'],
    payFirst: false,
    badge: 'Livraison avant paiement',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    description: 'Vous recevez et confirmez votre livraison avant d\'effectuer le paiement.',
    links: [
      { label: 'Commandes', href: '/dashboard/orders', icon: Package, description: 'Mes commandes' },
      { label: 'Livraisons', href: '/dashboard/deliveries', icon: Truck, description: 'Confirmer mes livraisons' },
      { label: 'Paiements', href: '/dashboard/payments', icon: CreditCard, description: 'Régler après livraison' },
    ],
  },
  commercial_terrain: {
    steps: ['Prospection', 'Commande', 'Livraison', 'Paiement'],
    payFirst: false,
    badge: 'Livraison avant paiement',
    badgeClass: 'border-orange-200 bg-orange-50 text-orange-700',
    description: 'Vous créez des commandes pour vos clients, confirmez les livraisons et collectez les paiements.',
    links: [
      { label: 'Commandes', href: '/dashboard/orders', icon: Package, description: 'Gérer les commandes' },
      { label: 'Livraisons', href: '/dashboard/deliveries', icon: Truck, description: 'Confirmer les livraisons' },
      { label: 'Paiements', href: '/dashboard/payments', icon: CreditCard, description: 'Collecter les paiements' },
    ],
  },
  point_de_vente: {
    steps: ['Commande', 'Paiement', 'Livraison', 'Confirmation'],
    payFirst: true,
    badge: 'Paiement avant livraison',
    badgeClass: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700',
    description: 'Vous créez les commandes et effectuez le paiement avant validation de la livraison.',
    links: [
      { label: 'Commandes', href: '/dashboard/orders', icon: Package, description: 'Créer et suivre les commandes' },
      { label: 'Paiements', href: '/dashboard/payments', icon: CreditCard, description: 'Effectuer les paiements' },
      { label: 'Livraisons', href: '/dashboard/deliveries', icon: Truck, description: 'Suivi et confirmation' },
    ],
  },
};

const NW_ROLE_LABELS: Partial<Record<UserRole, string>> = {
  point_de_vente: 'Point de Vente',
  commercial_terrain: 'Commercial Terrain',
  boutique: 'Boutique',
  client_grossiste: 'Grossiste',
};

const NewWorldLogo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 220 88" className={className} aria-label="New World TV">
    <text x="4" y="66" fontFamily="Arial Black, Impact, sans-serif" fontSize="72" fontWeight="900" fill="white" letterSpacing="-2">nw</text>
    <text x="148" y="30" fontFamily="Arial, sans-serif" fontSize="22" fontWeight="700" fill="white">tv</text>
    <text x="4" y="84" fontFamily="Arial, sans-serif" fontSize="14" fontWeight="700" fill="white" letterSpacing="4">NEW WORLD</text>
  </svg>
);

const UserSettings = () => {
  const { user, refreshProfile } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [localite, setLocalite] = useState(user?.localite || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  if (!user) return null;

  const workflow = WORKFLOW[user.role as FieldRole];
  const roleConfig = ROLES_CONFIG[user.role];

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Erreur', description: 'Veuillez sélectionner une image.', variant: 'destructive' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast({ title: 'Erreur', description: "L'image ne doit pas dépasser 2 Mo.", variant: 'destructive' });
      return;
    }
    setUploadingAvatar(true);
    try {
      const ext = file.name.split('.').pop();
      const filePath = `${user.id}/avatar.${ext}`;
      const { error: uploadError } = await backend.storage.from('avatars').upload(filePath, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = backend.storage.from('avatars').getPublicUrl(filePath);
      const { error: updateError } = await backend.from('profiles').update({ avatar_url: `${publicUrl}?t=${Date.now()}` }).eq('user_id', user.id);
      if (updateError) throw updateError;
      await refreshProfile();
      toast({ title: 'Photo mise à jour' });
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.message, variant: 'destructive' });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const { error } = await backend.from('profiles').update({ first_name: firstName, last_name: lastName, phone: phone || null, localite: localite || null }).eq('user_id', user.id);
      if (error) throw error;
      await refreshProfile();
      toast({ title: 'Profil mis à jour' });
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.message, variant: 'destructive' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword.length < 6) {
      toast({ title: 'Erreur', description: 'Minimum 6 caractères.', variant: 'destructive' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({ title: 'Erreur', description: 'Les mots de passe ne correspondent pas.', variant: 'destructive' });
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await backend.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast({ title: 'Mot de passe modifié' });
      setNewPassword('');
      setConfirmPassword('');
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.message, variant: 'destructive' });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Mon espace</h1>
        <p className="text-muted-foreground text-sm">Votre profil et accès rapide à vos modules</p>
      </div>

      {/* NW Partner card */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-[hsl(262_70%_55%)] shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="px-5 py-4 flex items-center justify-between">
          <NewWorldLogo className="h-12 w-auto" />
          <div className="text-right">
            <p className="text-white/60 text-xs font-medium uppercase tracking-widest">Partenaire</p>
            <p className="text-white font-bold text-base">{NW_ROLE_LABELS[user.role] ?? roleConfig.label}</p>
          </div>
        </div>
        <div className="bg-black/15 px-5 py-2.5 flex items-center gap-3">
          <Tv className="h-4 w-4 text-white/50 shrink-0" />
          <p className="text-white/70 text-sm flex-1">Distribution officielle New World TV — Afrique de l'Ouest</p>
          {user.paysId && (
            <span className="flex items-center gap-1 text-white/50 text-xs font-mono uppercase">
              <MapPin className="h-3 w-3" />{user.paysId}
            </span>
          )}
        </div>
      </div>

      

      {/* Account settings */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <User className="h-4 w-4" />
            Informations personnelles
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="firstName">Prénom</Label>
              <Input id="firstName" value={firstName} onChange={e => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lastName">Nom</Label>
              <Input id="lastName" value={lastName} onChange={e => setLastName(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="phone">Téléphone</Label>
              <Input id="phone" type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+225 07 00 00 00 00" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="localite">Localité</Label>
              <Input id="localite" value={localite} onChange={e => setLocalite(e.target.value)} placeholder="Ville / quartier" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
              <Mail className="h-4 w-4 shrink-0" />
              <span className="truncate">{user.email}</span>
            </div>
          </div>
          <Button onClick={handleSaveProfile} disabled={savingProfile} size="sm">
            {savingProfile ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
            Enregistrer
          </Button>
        </CardContent>
      </Card>

      {/* Security */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="h-4 w-4" />
            Sécurité
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="newPassword">Nouveau mot de passe</Label>
              <Input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Min. 6 caractères"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirmer</Label>
              <Input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>
          <Button
            onClick={handleChangePassword}
            disabled={savingPassword || !newPassword}
            size="sm"
            variant="outline"
          >
            {savingPassword ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle className="h-4 w-4 mr-2" />}
            Modifier le mot de passe
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default UserSettings;
