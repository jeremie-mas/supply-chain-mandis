import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ROLES_CONFIG, UserRole } from '@/types/auth';
import { isGlobalRole, hasNewWorldBranding } from '@/lib/roles';
import { useModuleAccess } from '@/hooks/useModuleAccess';
import { useNotifications } from '@/hooks/useNotifications';
import { Badge } from '@/components/ui/badge';
import { NavLink } from '@/components/NavLink';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Truck,
  Settings,
  BarChart3,
  Wallet,
  BoxIcon,
  FileText,
  LogOut,
  ChevronDown,
  History,
  Sparkles,
  Tv,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const MandisLogo = ({ collapsed }: { collapsed: boolean }) => (
  <div className="bg-white border-b-2 border-[#F07800] flex items-center justify-center px-3 py-2">
    <img
      src="/ma-logo.png"
      alt="Mandi's @frica Network"
      className={collapsed ? "h-8 w-8 object-contain" : "h-11 w-auto max-w-[160px] object-contain"}
    />
  </div>
);

const NWLogo = ({ collapsed }: { collapsed: boolean }) => (
  <div className="bg-[#1D44E8] flex flex-col items-center justify-center px-3 py-2">
    <img
      src="/nw-logo.png"
      alt="New World TV"
      className={collapsed ? "h-8 w-8 object-contain" : "h-14 w-auto max-w-[180px] object-contain"}
      style={{ filter: 'brightness(0) invert(1)' }}
    />
    {!collapsed && (
      <p className="text-[9px] italic text-white/60 mt-0.5 tracking-wider">by MANDI'S AFRICA</p>
    )}
  </div>
);

interface MenuItem {
  title: string;
  url: string;
  icon: React.ElementType;
  moduleKey?: string;
  roles: UserRole[] | 'all';
}

const menuItems: MenuItem[] = [
  { title: 'Tableau de bord', url: '/dashboard', icon: LayoutDashboard, roles: 'all' },
  { title: 'Commandes', url: '/dashboard/orders', icon: ShoppingCart, moduleKey: 'orders', roles: 'all' },
  { title: 'Stocks', url: '/dashboard/inventory', icon: BoxIcon, moduleKey: 'inventory', roles: 'all' },
  { title: 'Produits', url: '/dashboard/products', icon: Package, moduleKey: 'products', roles: 'all' },
  { title: 'Livraisons', url: '/dashboard/deliveries', icon: Truck, moduleKey: 'deliveries', roles: 'all' },
  { title: 'Paiements', url: '/dashboard/payments', icon: Wallet, moduleKey: 'payments', roles: 'all' },
  { title: 'Documents', url: '/dashboard/documents', icon: FileText, moduleKey: 'documents', roles: 'all' },
  { title: 'Abonnements', url: '/dashboard/subscriptions', icon: Tv, moduleKey: 'subscriptions', roles: ['point_de_vente','boutique','commercial_terrain','vendeur','manager_general','directeur_operations','responsable_ventes','responsable_operations_pays','responsable_regional','administrateur'] },
  { title: 'Rapports', url: '/dashboard/reports', icon: BarChart3, moduleKey: 'reports', roles: 'all' },
  { title: 'Assistant IA', url: '/dashboard/assistant', icon: Sparkles, moduleKey: 'assistant', roles: ['manager_general', 'directeur_operations', 'administrateur', 'responsable_operations_pays', 'responsable_regional', 'responsable_ventes', 'comptable', 'responsable_logistique'] },
];

const settingsItems: MenuItem[] = [
  { title: 'Historique', url: '/dashboard/activity', icon: History, moduleKey: 'activity', roles: ['manager_general', 'directeur_operations', 'administrateur', 'responsable_operations_pays', 'responsable_regional'] },
  { title: 'Paramètres', url: '/dashboard/settings', icon: Settings, moduleKey: 'settings', roles: ['manager_general', 'directeur_operations', 'administrateur'] },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === 'collapsed';
  const location = useLocation();
  const { user, logout } = useAuth();
  const { hasModuleAccess, loading: accessLoading } = useModuleAccess();
  const { notifications, markAsRead } = useNotifications();

  // Compteur de notifications non lues par module (par correspondance d'URL).
  const unreadByUrl = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const n of notifications) {
      if (n.is_read || !n.link) continue;
      map[n.link] = map[n.link] || [];
      map[n.link].push(n.id);
    }
    return map;
  }, [notifications]);

  const unreadForItem = (item: MenuItem): string[] => {
    const ids: string[] = [];
    const isRoot = item.url === '/dashboard';
    for (const link in unreadByUrl) {
      // Le tableau de bord ne capte que ses propres notifications (sinon il
      // absorberait toutes celles des sous-modules /dashboard/*).
      const match = isRoot ? link === item.url : (link === item.url || link.startsWith(item.url + '/'));
      if (match) ids.push(...unreadByUrl[link]);
    }
    return ids;
  };

  const handleNavClick = (item: MenuItem) => {
    for (const id of unreadForItem(item)) markAsRead(id);
  };

  const hasAccess = (item: MenuItem): boolean => {
    if (!user) return false;
    if (!item.moduleKey) return true;
    if (isGlobalRole(user.role)) return true;
    if (item.roles !== 'all' && !item.roles.includes(user.role)) return false;
    return hasModuleAccess(item.moduleKey);
  };

  const filteredMenuItems = menuItems.filter(item => hasAccess(item));
  const filteredSettingsItems = settingsItems.filter(item => hasAccess(item));

  const roleConfig = user ? ROLES_CONFIG[user.role] : null;
  const isNWRole = hasNewWorldBranding(user?.role);

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border"
    >
      <SidebarHeader className="p-0 border-b border-sidebar-border">
        {isNWRole ? (
          <NWLogo collapsed={collapsed} />
        ) : (
          <MandisLogo collapsed={collapsed} />
        )}
      </SidebarHeader>

      <SidebarContent className="px-2">
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/50 text-xs uppercase tracking-wider">
            {!collapsed && 'Navigation'}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {filteredMenuItems.map((item) => {
                const unread = unreadForItem(item).length;
                return (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === item.url}
                    tooltip={collapsed ? item.title : undefined}
                  >
                    <NavLink
                      to={item.url}
                      end={item.url === '/dashboard'}
                      onClick={() => handleNavClick(item)}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                      activeClassName={isNWRole ? "bg-[#1D44E8] text-white font-medium hover:bg-[#1D44E8] hover:text-white" : "bg-[#F07800] text-white font-medium hover:bg-[#F07800] hover:text-white"}
                    >
                      <item.icon className="h-5 w-5 flex-shrink-0" />
                      {!collapsed && <span className="flex-1">{item.title}</span>}
                      {unread > 0 && (
                        collapsed ? (
                          <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-destructive" />
                        ) : (
                          <Badge className="ml-auto h-5 min-w-5 justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-white hover:bg-destructive">
                            {unread > 9 ? '9+' : unread}
                          </Badge>
                        )
                      )}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {filteredSettingsItems.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel className="text-sidebar-foreground/50 text-xs uppercase tracking-wider">
              {!collapsed && 'Administration'}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {filteredSettingsItems.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton 
                      asChild
                      isActive={location.pathname === item.url}
                      tooltip={collapsed ? item.title : undefined}
                    >
                      <NavLink 
                        to={item.url}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                        activeClassName="bg-sidebar-accent text-sidebar-foreground font-medium"
                      >
                        <item.icon className="h-5 w-5 flex-shrink-0" />
                        {!collapsed && <span>{item.title}</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="p-3 border-t border-sidebar-border">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button 
              variant="ghost" 
              className="w-full justify-start gap-3 h-auto py-2 px-2 hover:bg-sidebar-accent"
            >
              <Avatar className="h-9 w-9">
                <AvatarImage src={user?.avatarUrl} alt={`${user?.firstName} ${user?.lastName}`} />
                <AvatarFallback className={`text-sm text-white ${isNWRole ? 'bg-[#1D44E8]' : 'bg-[#F07800]'}`}>
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </AvatarFallback>
              </Avatar>
              {!collapsed && (
                <div className="flex-1 text-left">
                  <p className="text-sm font-medium text-sidebar-foreground">
                    {user?.firstName} {user?.lastName}
                  </p>
                  <p className="text-xs text-sidebar-foreground/60">
                    {roleConfig?.label}
                  </p>
                </div>
              )}
              {!collapsed && <ChevronDown className="h-4 w-4 text-sidebar-foreground/50" />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <div className="px-2 py-1.5">
              <p className="text-sm font-medium">{user?.firstName} {user?.lastName}</p>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => window.location.href = '/dashboard/profile'}>
              <Settings className="mr-2 h-4 w-4" />
              Mon profil
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={logout} className="text-destructive focus:text-destructive">
              <LogOut className="mr-2 h-4 w-4" />
              Déconnexion
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
