import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ROLES_CONFIG, UserRole, PAYS_LIST } from '@/types/auth';
import { GLOBAL_ROLES, CLIENT_ROLES } from '@/lib/roles';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import {
  Users, Search, Plus, MoreHorizontal, Edit, Shield, UserCheck, UserX, Loader2, Mail, PackageSearch, MapPin, Phone, Calendar,
} from 'lucide-react';
import ClientProductAccessDialog from '@/components/ClientProductAccessDialog';
import CommercialZonesDialog from '@/components/CommercialZonesDialog';

interface AdminUser {
  id: string;
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  paysId: string | null;
  phone: string | null;
  localite: string | null;
  avatarUrl: string | null;
}


const UsersAdmin = () => {
  const { selectedPaysId, user: currentUser } = useAuth();
  const { toast } = useToast();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [accessUser, setAccessUser] = useState<AdminUser | null>(null);
  const [zonesUser, setZonesUser] = useState<AdminUser | null>(null);
  const [viewUser, setViewUser] = useState<AdminUser | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [editUser, setEditUser] = useState<AdminUser | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create form state
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('vendeur');
  const [newPaysId, setNewPaysId] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newActive, setNewActive] = useState(true);

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFirstName, setInviteFirstName] = useState('');
  const [inviteLastName, setInviteLastName] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('vendeur');
  const [invitePaysId, setInvitePaysId] = useState('');

  // Edit form state
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('vendeur');
  const [editPaysId, setEditPaysId] = useState('');
  const [editActive, setEditActive] = useState(true);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const { data: profiles } = await supabase.from('profiles').select('*');
      const { data: roles } = await supabase.from('user_roles').select('*');
      
      if (profiles && roles) {
        const roleMap = new Map(roles.map(r => [r.user_id, r.role as UserRole]));
        const mapped: AdminUser[] = profiles.map(p => ({
          id: p.id,
          userId: p.user_id,
          firstName: p.first_name,
          lastName: p.last_name,
          email: p.email || '',
          role: roleMap.get(p.user_id) || 'client_direct',
          isActive: p.is_active,
          createdAt: new Date(p.created_at).toLocaleDateString('fr-FR'),
          paysId: p.pays_id,
          phone: p.phone ?? null,
          localite: p.localite ?? null,
          avatarUrl: p.avatar_url ?? null,
        }));
        setUsers(mapped);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchUsers(); }, []);

  const filteredUsers = users.filter(u => {
    const matchSearch = `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(search.toLowerCase());
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    const matchStatus = statusFilter === 'all' || (statusFilter === 'active' ? u.isActive : !u.isActive);
    const matchPays = selectedPaysId === 'all' || !u.paysId || u.paysId === selectedPaysId;
    return matchSearch && matchRole && matchStatus && matchPays;
  });

  const stats = {
    total: users.length,
    active: users.filter(u => u.isActive).length,
    inactive: users.filter(u => !u.isActive).length,
    roles: new Set(users.map(u => u.role)).size,
  };

  const handleCreate = async () => {
    if (!newEmail || !newPassword || !newFirstName) {
      toast({ title: 'Erreur', description: 'Veuillez remplir tous les champs obligatoires', variant: 'destructive' });
      return;
    }
    if (!GLOBAL_ROLES.includes(newRole) && !newPaysId) {
      toast({ title: 'Erreur', description: 'Un pays doit être assigné pour ce rôle', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const res = await supabase.functions.invoke('admin-create-user', {
        body: {
          email: newEmail,
          password: newPassword,
          firstName: newFirstName,
          lastName: newLastName,
          role: newRole,
          paysId: GLOBAL_ROLES.includes(newRole) ? null : newPaysId,
        },
      });
      if (res.error || res.data?.error) {
        throw new Error(res.data?.error || res.error?.message);
      }
      toast({ title: 'Succès', description: 'Utilisateur créé avec succès' });
      setShowCreate(false);
      resetCreateForm();
      fetchUsers();
    } catch (err: any) {
      toast({ title: 'Erreur', description: err.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!editUser) return;
    if (!GLOBAL_ROLES.includes(editRole) && !editPaysId) {
      toast({ title: 'Erreur', description: 'Un pays doit être assigné pour ce rôle', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const res = await supabase.functions.invoke('admin-update-user', {
        body: {
          userId: editUser.userId,
          firstName: editFirstName,
          lastName: editLastName,
          role: editRole,
          paysId: GLOBAL_ROLES.includes(editRole) ? null : editPaysId,
          isActive: editActive,
        },
      });
      if (res.error || res.data?.error) {
        throw new Error(res.data?.error || res.error?.message);
      }
      toast({ title: 'Succès', description: 'Utilisateur mis à jour' });
      setEditUser(null);
      fetchUsers();
    } catch (err: any) {
      toast({ title: 'Erreur', description: err.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const resetCreateForm = () => {
    setNewFirstName(''); setNewLastName(''); setNewEmail('');
    setNewRole('vendeur'); setNewPaysId(''); setNewPassword(''); setNewActive(true);
  };

  const resetInviteForm = () => {
    setInviteEmail(''); setInviteFirstName(''); setInviteLastName('');
    setInviteRole('vendeur'); setInvitePaysId('');
  };

  const handleInvite = async () => {
    if (!inviteEmail) {
      toast({ title: 'Erreur', description: "L'email est requis", variant: 'destructive' });
      return;
    }
    if (!GLOBAL_ROLES.includes(inviteRole) && !invitePaysId) {
      toast({ title: 'Erreur', description: 'Un pays doit être assigné pour ce rôle', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const res = await supabase.functions.invoke('admin-invite-user', {
        body: {
          email: inviteEmail,
          firstName: inviteFirstName,
          lastName: inviteLastName,
          role: inviteRole,
          paysId: GLOBAL_ROLES.includes(inviteRole) ? null : invitePaysId,
        },
      });
      if (res.error || res.data?.error) {
        throw new Error(res.data?.error || res.error?.message);
      }
      toast({ title: 'Succès', description: `Invitation envoyée à ${inviteEmail}` });
      setShowInvite(false);
      resetInviteForm();
      fetchUsers();
    } catch (err: any) {
      toast({ title: 'Erreur', description: err.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (u: AdminUser) => {
    setEditUser(u);
    setEditFirstName(u.firstName);
    setEditLastName(u.lastName);
    setEditRole(u.role);
    setEditPaysId(u.paysId || '');
    setEditActive(u.isActive);
  };

  const needsCountry = (role: UserRole) => !GLOBAL_ROLES.includes(role);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Administration des Utilisateurs</h1>
          <p className="text-muted-foreground">Gestion des comptes, rôles et permissions</p>
        </div>
        {(currentUser?.role === 'manager_general' || currentUser?.role === 'administrateur') && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowInvite(true)}>
              <Mail className="mr-2 h-4 w-4" /> Inviter
            </Button>
            <Button className="gradient-primary" onClick={() => setShowCreate(true)}>
              <Plus className="mr-2 h-4 w-4" /> Nouvel utilisateur
            </Button>
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-primary/10"><Users className="h-5 w-5 text-primary" /></div>
          <div><p className="text-2xl font-bold">{stats.total}</p><p className="text-sm text-muted-foreground">Total</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><UserCheck className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{stats.active}</p><p className="text-sm text-muted-foreground">Actifs</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-destructive/10"><UserX className="h-5 w-5 text-destructive" /></div>
          <div><p className="text-2xl font-bold">{stats.inactive}</p><p className="text-sm text-muted-foreground">Inactifs</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-accent"><Shield className="h-5 w-5 text-primary" /></div>
          <div><p className="text-2xl font-bold">{stats.roles}</p><p className="text-sm text-muted-foreground">Rôles</p></div>
        </CardContent></Card>
      </div>

      {/* Users Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Rechercher..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-[220px]"><SelectValue placeholder="Rôle" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les rôles</SelectItem>
                {Object.entries(ROLES_CONFIG).map(([key, config]) => (
                  <SelectItem key={key} value={key}>{config.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[160px]"><SelectValue placeholder="Statut" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous</SelectItem>
                <SelectItem value="active">Actifs</SelectItem>
                <SelectItem value="inactive">Inactifs</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
          ) : (
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Utilisateur</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Rôle</TableHead>
                  <TableHead>Pays</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Créé le</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map(user => {
                  const roleConfig = ROLES_CONFIG[user.role];
                  return (
                    <TableRow key={user.id}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setViewUser(user)}
                          className="flex items-center gap-3 text-left group"
                        >
                          <Avatar className="h-9 w-9">
                            <AvatarImage src={user.avatarUrl || undefined} alt={`${user.firstName} ${user.lastName}`} />
                            <AvatarFallback className={`${roleConfig?.color || 'bg-muted'} text-white text-xs`}>
                              {user.firstName?.[0]}{user.lastName?.[0]}
                            </AvatarFallback>
                          </Avatar>
                          <p className="font-medium group-hover:text-primary group-hover:underline transition-colors">{user.firstName} {user.lastName}</p>
                        </button>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{user.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="gap-1">
                          <Shield className="h-3 w-3" />
                          {roleConfig?.label || user.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {user.paysId ? PAYS_LIST.find(p => p.id === user.paysId)?.nom || user.paysId : 'Tous'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={user.isActive ? 'default' : 'secondary'}>
                          {user.isActive ? 'Actif' : 'Inactif'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">{user.createdAt}</TableCell>
                      <TableCell>
                        {(currentUser?.role === 'manager_general' || currentUser?.role === 'administrateur') && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openEdit(user)}>
                                <Edit className="mr-2 h-4 w-4" /> Modifier
                              </DropdownMenuItem>
                              {CLIENT_ROLES.includes(user.role) && (
                                <DropdownMenuItem onClick={() => setAccessUser(user)}>
                                  <PackageSearch className="mr-2 h-4 w-4" /> Accès produits
                                </DropdownMenuItem>
                              )}
                              {(user.role === 'commercial_terrain' || user.role === 'point_de_vente' || user.role === 'boutique' || user.role === 'vendeur') && (
                                <DropdownMenuItem onClick={() => setZonesUser(user)}>
                                  <MapPin className="mr-2 h-4 w-4" /> Zones d'intervention
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      Aucun utilisateur trouvé
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create User Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Créer un utilisateur</DialogTitle>
            <DialogDescription>Le compte sera immédiatement actif avec l'email confirmé.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Prénom *</Label><Input value={newFirstName} onChange={e => setNewFirstName(e.target.value)} /></div>
              <div className="space-y-2"><Label>Nom *</Label><Input value={newLastName} onChange={e => setNewLastName(e.target.value)} /></div>
            </div>
            <div className="space-y-2"><Label>Email *</Label><Input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} /></div>
            <div className="space-y-2"><Label>Mot de passe temporaire *</Label><Input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} /></div>
            <div className="space-y-2">
              <Label>Rôle *</Label>
              <Select value={newRole} onValueChange={v => setNewRole(v as UserRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ROLES_CONFIG).map(([key, config]) => (
                    <SelectItem key={key} value={key}>{config.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {needsCountry(newRole) && (
              <div className="space-y-2">
                <Label>Pays d'affectation *</Label>
                <Select value={newPaysId} onValueChange={setNewPaysId}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un pays" /></SelectTrigger>
                  <SelectContent>
                    {PAYS_LIST.map(p => (
                      <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Annuler</Button>
            <Button className="gradient-primary" onClick={handleCreate} disabled={saving}>
              {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Création...</> : "Créer l'utilisateur"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={!!editUser} onOpenChange={() => setEditUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modifier l'utilisateur</DialogTitle>
            <DialogDescription>Mettez à jour les informations de {editUser?.firstName} {editUser?.lastName}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Prénom</Label><Input value={editFirstName} onChange={e => setEditFirstName(e.target.value)} /></div>
              <div className="space-y-2"><Label>Nom</Label><Input value={editLastName} onChange={e => setEditLastName(e.target.value)} /></div>
            </div>
            <div className="space-y-2">
              <Label>Rôle</Label>
              <Select value={editRole} onValueChange={v => setEditRole(v as UserRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ROLES_CONFIG).map(([key, config]) => (
                    <SelectItem key={key} value={key}>{config.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {needsCountry(editRole) && (
              <div className="space-y-2">
                <Label>Pays d'affectation *</Label>
                <Select value={editPaysId} onValueChange={setEditPaysId}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un pays" /></SelectTrigger>
                  <SelectContent>
                    {PAYS_LIST.map(p => (
                      <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <Separator />
            <div className="flex items-center justify-between">
              <div><Label>Compte actif</Label><p className="text-sm text-muted-foreground">L'utilisateur peut se connecter</p></div>
              <Switch checked={editActive} onCheckedChange={setEditActive} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditUser(null)}>Annuler</Button>
            <Button className="gradient-primary" onClick={handleUpdate} disabled={saving}>
              {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Enregistrement...</> : 'Enregistrer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Invite User Dialog */}
      <Dialog open={showInvite} onOpenChange={setShowInvite}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Inviter un utilisateur</DialogTitle>
            <DialogDescription>Un email d'invitation sera envoyé pour créer son compte.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Prénom</Label><Input value={inviteFirstName} onChange={e => setInviteFirstName(e.target.value)} /></div>
              <div className="space-y-2"><Label>Nom</Label><Input value={inviteLastName} onChange={e => setInviteLastName(e.target.value)} /></div>
            </div>
            <div className="space-y-2"><Label>Email *</Label><Input type="email" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} /></div>
            <div className="space-y-2">
              <Label>Rôle *</Label>
              <Select value={inviteRole} onValueChange={v => setInviteRole(v as UserRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ROLES_CONFIG).map(([key, config]) => (
                    <SelectItem key={key} value={key}>{config.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {needsCountry(inviteRole) && (
              <div className="space-y-2">
                <Label>Pays d'affectation *</Label>
                <Select value={invitePaysId} onValueChange={setInvitePaysId}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un pays" /></SelectTrigger>
                  <SelectContent>
                    {PAYS_LIST.map(p => (
                      <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowInvite(false)}>Annuler</Button>
            <Button className="gradient-primary" onClick={handleInvite} disabled={saving}>
              {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Envoi...</> : <><Mail className="mr-2 h-4 w-4" />Envoyer l'invitation</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* View Profile Dialog (read-only) */}
      <Dialog open={!!viewUser} onOpenChange={() => setViewUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Profil utilisateur</DialogTitle>
            <DialogDescription>Informations détaillées du compte</DialogDescription>
          </DialogHeader>
          {viewUser && (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-4">
                <Avatar className="h-16 w-16">
                  <AvatarImage src={viewUser.avatarUrl || undefined} alt={`${viewUser.firstName} ${viewUser.lastName}`} />
                  <AvatarFallback className={`${ROLES_CONFIG[viewUser.role]?.color || 'bg-muted'} text-white text-lg`}>
                    {viewUser.firstName?.[0]}{viewUser.lastName?.[0]}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <h3 className="text-lg font-semibold">{viewUser.firstName} {viewUser.lastName}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="outline" className="gap-1">
                      <Shield className="h-3 w-3" />{ROLES_CONFIG[viewUser.role]?.label || viewUser.role}
                    </Badge>
                    <Badge variant={viewUser.isActive ? 'default' : 'secondary'}>
                      {viewUser.isActive ? 'Actif' : 'Inactif'}
                    </Badge>
                  </div>
                </div>
              </div>
              <Separator />
              <div className="grid gap-3 text-sm">
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground w-24">Email</span>
                  <span className="font-medium">{viewUser.email || '—'}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground w-24">Téléphone</span>
                  <span className="font-medium">{viewUser.phone || '—'}</span>
                </div>
                <div className="flex items-center gap-3">
                  <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground w-24">Localité</span>
                  <span className="font-medium">{viewUser.localite || '—'}</span>
                </div>
                <div className="flex items-center gap-3">
                  <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground w-24">Pays</span>
                  <span className="font-medium">{viewUser.paysId ? PAYS_LIST.find(p => p.id === viewUser.paysId)?.nom || viewUser.paysId : 'Tous'}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground w-24">Créé le</span>
                  <span className="font-medium">{viewUser.createdAt}</span>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            {viewUser && (currentUser?.role === 'manager_general' || currentUser?.role === 'administrateur') && (
              <Button variant="outline" onClick={() => { const u = viewUser; setViewUser(null); openEdit(u); }}>
                <Edit className="mr-2 h-4 w-4" /> Modifier
              </Button>
            )}
            <Button className="gradient-primary" onClick={() => setViewUser(null)}>Fermer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {accessUser && (
        <ClientProductAccessDialog
          open={!!accessUser}
          onClose={() => setAccessUser(null)}
          clientUserId={accessUser.userId}
          clientName={`${accessUser.firstName} ${accessUser.lastName}`.trim() || accessUser.email}
          clientPaysId={accessUser.paysId}
        />
      )}
      {zonesUser && (
        <CommercialZonesDialog
          open={!!zonesUser}
          onClose={() => setZonesUser(null)}
          userId={zonesUser.userId}
          userName={`${zonesUser.firstName} ${zonesUser.lastName}`.trim() || zonesUser.email}
          paysId={zonesUser.paysId || 'tg'}
        />
      )}
    </div>
  );
};

export default UsersAdmin;
