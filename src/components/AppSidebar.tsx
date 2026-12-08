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
  ChevronsUpDown,
  History,
  Sparkles,
  Tv,
  Store,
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
  <div className={`flex items-center ${collapsed ? 'justify-center px-1' : 'gap-2.5 px-3'} py-4`}>
    <img
      src="/ma-logo.png"
      alt="Mandi's @frica Network"
      className={`${collapsed ? "h-8 w-8" : "h-10 w-auto max-w-[150px]"} object-contain dark:rounded-lg dark:bg-white dark:p-1`}
    />
  </div>
);

const NWLogo = ({ collapsed }: { collapsed: boolean }) => (
  <div className={`flex items-center ${collapsed ? 'justify-center px-1' : 'gap-2.5 px-3'} py-4`}>
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D44E8]">
      <img
        src="/nw-logo.png"
        alt="New World TV"
        className="h-7 w-7 object-contain"
        style={{ filter: 'brightness(0) invert(1)' }}
      />
    </div>
    {!collapsed && (
      <div className="leading-tight">
        <p className="text-base font-bold text-sidebar-accent-foreground">New World TV</p>
        <p className="text-[10px] italic tracking-wider text-sidebar-foreground/70">by MANDI'S AFRICA</p>
      </div>
    )}
  </div>
);

const NAV_LINK = "relative flex items-center gap-3 px-3 py-2.5 rounded-xl border border-transparent text-sm transition-colors text-sidebar-foreground hover:text-sidebar-accent-foreground hover:bg-sidebar-accent/70";
const NAV_ACTIVE = "bg-sidebar-accent text-sidebar-accent-foreground font-semibold border-sidebar-border shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:bg-sidebar-accent [&>svg]:text-primary";

interface MenuItem {
  title: string;
  url: string;
  icon: React.ElementType;
  moduleKey?: string;
  roles: UserRole[] | 'all';
}

const menuItems: MenuItem[] = [
  { title: 'Tableau de bord', url: '/dashboard', icon: LayoutDashboard, moduleKey: 'dashboard', roles: 'all' },
  { title: 'Commandes', url: '/dashboard/orders', icon: ShoppingCart, moduleKey: 'orders', roles: 'all' },
  { title: 'Stocks', url: '/dashboard/inventory', icon: BoxIcon, moduleKey: 'inventory', roles: 'all' },
  { title: 'Produits', url: '/dashboard/products', icon: Package, moduleKey: 'products', roles: 'all' },
  { title: 'Livraisons', url: '/dashboard/deliveries', icon: Truck, moduleKey: 'deliveries', roles: 'all' },
  { title: 'Paiements', url: '/dashboard/payments', icon: Wallet, moduleKey: 'payments', roles: 'all' },
  { title: 'Documents', url: '/dashboard/documents', icon: FileText, moduleKey: 'documents', roles: 'all' },
  { title: 'Abonnements', url: '/dashboard/subscriptions', icon: Tv, moduleKey: 'subscriptions', roles: 'all' },
  { title: 'Suivi Boutiques', url: '/dashboard/shops', icon: Store, moduleKey: 'shops', roles: 'all' },
  { title: 'Rapports', url: '/dashboard/reports', icon: BarChart3, moduleKey: 'reports', roles: 'all' },
  { title: 'Assistant IA', url: '/dashboard/assistant', icon: Sparkles, moduleKey: 'assistant', roles: 'all' },
];

const settingsItems: MenuItem[] = [
  { title: 'Historique', url: '/dashboard/activity', icon: History, moduleKey: 'activity', roles: 'all' },
  { title: 'Paramètres', url: '/dashboard/settings', icon: Settings, moduleKey: 'settings', roles: 'all' },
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
      <SidebarHeader className="p-0">
        {isNWRole ? (
          <NWLogo collapsed={collapsed} />
        ) : (
          <MandisLogo collapsed={collapsed} />
        )}
      </SidebarHeader>

      <SidebarContent className="px-2">
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/60 text-xs font-medium">
            {!collapsed && 'Menu'}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {filteredMenuItems.map((item) => {
                const unread = unreadForItem(item).length;
                const itemTitle = item.moduleKey === 'deliveries'
                  ? user?.role === 'responsable_ventes'
                    ? 'Livraisons Vouchers'
                    : user?.role === 'responsable_logistique'
                      ? 'Livraisons Matériel'
                      : item.title
                  : item.title;
                return (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === item.url}
                    tooltip={collapsed ? itemTitle : undefined}
                  >
                    <NavLink
                      to={item.url}
                      end={item.url === '/dashboard'}
                      onClick={() => handleNavClick(item)}
                      className={NAV_LINK}
                      activeClassName={NAV_ACTIVE}
                    >
                      <item.icon className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.75} />
                      {!collapsed && <span className="flex-1">{itemTitle}</span>}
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
            <SidebarGroupLabel className="text-sidebar-foreground/60 text-xs font-medium">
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
                        className={NAV_LINK}
                        activeClassName={NAV_ACTIVE}
                      >
                        <item.icon className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.75} />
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

      <SidebarFooter className="p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button 
              variant="ghost" 
              className={`w-full justify-start gap-3 h-auto rounded-2xl border border-sidebar-border bg-sidebar-accent shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:bg-sidebar-accent/80 ${collapsed ? 'p-1' : 'py-2.5 px-2.5'}`}
            >
              <Avatar className="h-9 w-9">
                <AvatarImage src={user?.avatarUrl} alt={`${user?.firstName} ${user?.lastName}`} />
                <AvatarFallback className={`text-sm text-white ${isNWRole ? 'bg-[#1D44E8]' : 'bg-[#F07800]'}`}>
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </AvatarFallback>
              </Avatar>
              {!collapsed && (
                <div className="flex-1 min-w-0 text-left">
                  <p className="truncate text-sm font-semibold text-sidebar-accent-foreground">
                    {user?.firstName} {user?.lastName}
                  </p>
                  <p className="truncate text-xs text-sidebar-foreground">
                    {roleConfig?.label}
                  </p>
                </div>
              )}
              {!collapsed && <ChevronsUpDown className="h-4 w-4 text-sidebar-foreground/60" />}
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
