import { useState, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { backend } from '@/lib/backend';
import { ROLES_CONFIG, type UserRole } from '@/types/auth';
import { hasNewWorldBranding } from '@/lib/roles';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { User, Mail, Lock, Save, Loader2, CheckCircle, Camera, MapPin, Tv } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const NW_ROLE_LABELS: Record<string, string> = {
  point_de_vente: 'Point de Vente',
  commercial_terrain: 'Commercial Terrain',
  boutique: 'Boutique',
  client_grossiste: 'Grossiste',
  responsable_regional: 'Responsable Régional',
};

const NewWorldLogo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 220 88" className={className} aria-label="New World TV">
    <text x="4" y="66" fontFamily="Arial Black, Impact, sans-serif" fontSize="72" fontWeight="900" fill="white" letterSpacing="-2">nw</text>
    <text x="148" y="30" fontFamily="Arial, sans-serif" fontSize="22" fontWeight="700" fill="white">tv</text>
    <text x="4" y="84" fontFamily="Arial, sans-serif" fontSize="14" fontWeight="700" fill="white" letterSpacing="4">NEW WORLD</text>
  </svg>
);

const NewWorldPartnerCard = ({ role, paysId }: { role: UserRole; paysId?: string }) => (
  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-[hsl(262_70%_55%)] shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
    <div className="px-6 py-5 flex items-center justify-between">
      <NewWorldLogo className="h-14 w-auto" />
      <div className="text-right">
        <p className="text-white/70 text-xs font-medium uppercase tracking-widest">Partenaire</p>
        <p className="text-white font-bold text-lg">{NW_ROLE_LABELS[role]}</p>
      </div>
    </div>
    <div className="bg-black/15 px-6 py-3 flex items-center gap-4">
      <Tv className="h-4 w-4 text-white/60 shrink-0" />
      <p className="text-white/80 text-sm">Distribution officielle New World TV — Afrique de l'Ouest</p>
      {paysId && (
        <span className="ml-auto flex items-center gap-1 text-white/60 text-xs font-mono uppercase">
          <MapPin className="h-3 w-3" />{paysId}
        </span>
      )}
    </div>
  </div>
);

const Profile = () => {
  const { user, refreshProfile } = useAuth();
  const { toast } = useToast();
  const roleConfig = user ? ROLES_CONFIG[user.role] : null;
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

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    if (!file.type.startsWith('image/')) {
      toast({ title: 'Erreur', description: 'Veuillez sélectionner une image.', variant: 'destructive' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast({ title: 'Erreur', description: 'L\'image ne doit pas dépasser 2 Mo.', variant: 'destructive' });
      return;
    }

    setUploadingAvatar(true);
    try {
      const ext = file.name.split('.').pop();
      const filePath = `${user.id}/avatar.${ext}`;

      const { error: uploadError } = await backend.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true });
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = backend.storage.from('avatars').getPublicUrl(filePath);
      const avatarUrl = `${publicUrl}?t=${Date.now()}`;

      const { error: updateError } = await backend
        .from('profiles')
        .update({ avatar_url: avatarUrl })
        .eq('user_id', user.id);
      if (updateError) throw updateError;

      await refreshProfile();
      toast({ title: 'Photo mise à jour', description: 'Votre photo de profil a été enregistrée.' });
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.message, variant: 'destructive' });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setSavingProfile(true);
    try {
      const { error } = await backend
        .from('profiles')
        .update({
          first_name: firstName,
          last_name: lastName,
          phone: phone || null,
          localite: localite || null,
        })
        .eq('user_id', user.id);
      if (error) throw error;
      await refreshProfile();
      toast({ title: 'Profil mis à jour', description: 'Vos informations ont été enregistrées.' });
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.message, variant: 'destructive' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword.length < 6) {
      toast({ title: 'Erreur', description: 'Le mot de passe doit contenir au moins 6 caractères.', variant: 'destructive' });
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
      toast({ title: 'Mot de passe modifié', description: 'Votre mot de passe a été mis à jour avec succès.' });
      setNewPassword('');
      setConfirmPassword('');
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.message, variant: 'destructive' });
    } finally {
      setSavingPassword(false);
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Mon profil</h1>
        <p className="text-muted-foreground">Gérez vos informations personnelles et votre mot de passe</p>
      </div>

      {/* New World TV partner card */}
      {hasNewWorldBranding(user.role) && (
        <NewWorldPartnerCard role={user.role} paysId={user.paysId} />
      )}

      {/* Profile overview with avatar */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="relative group">
              <Avatar className="h-20 w-20">
                <AvatarImage src={user.avatarUrl} alt={`${user.firstName} ${user.lastName}`} />
                <AvatarFallback className="bg-primary text-primary-foreground text-2xl">
                  {user.firstName?.[0]}{user.lastName?.[0]}
                </AvatarFallback>
              </Avatar>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                {uploadingAvatar ? (
                  <Loader2 className="h-5 w-5 text-white animate-spin" />
                ) : (
                  <Camera className="h-5 w-5 text-white" />
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarUpload}
              />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">{user.firstName} {user.lastName}</h2>
              <p className="text-sm text-muted-foreground">{user.email}</p>
              <Badge variant="secondary" className="mt-1">{roleConfig?.label}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Edit name */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <User className="h-5 w-5" />
              Informations personnelles
            </CardTitle>
            <CardDescription>Modifiez votre nom et prénom</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="firstName">Prénom</Label>
              <Input id="firstName" value={firstName} onChange={e => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lastName">Nom</Label>
              <Input id="lastName" value={lastName} onChange={e => setLastName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Téléphone</Label>
              <Input id="phone" type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Ex : +225 07 00 00 00 00" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="localite">Localité</Label>
              <Input id="localite" value={localite} onChange={e => setLocalite(e.target.value)} placeholder="Ville / quartier" />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
                <Mail className="h-4 w-4" />
                {user.email}
              </div>
            </div>
            <Button onClick={handleSaveProfile} disabled={savingProfile} className="w-full">
              {savingProfile ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
              Enregistrer
            </Button>
          </CardContent>
        </Card>

        {/* Change password */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Lock className="h-5 w-5" />
              Changer le mot de passe
            </CardTitle>
            <CardDescription>Définissez un nouveau mot de passe</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="newPassword">Nouveau mot de passe</Label>
              <Input id="newPassword" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Min. 6 caractères" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
              <Input id="confirmPassword" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
            </div>
            <Button onClick={handleChangePassword} disabled={savingPassword || !newPassword} className="w-full">
              {savingPassword ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle className="h-4 w-4 mr-2" />}
              Modifier le mot de passe
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Profile;
