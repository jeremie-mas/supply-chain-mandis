import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ROLES_CONFIG, UserRole } from '@/types/auth';
import { useModuleAccess } from '@/hooks/useModuleAccess';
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
  { title: 'Rapports', url: '/dashboard/reports', icon: BarChart3, moduleKey: 'reports', roles: 'all' },
];

const settingsItems: MenuItem[] = [
  { title: 'Paramètres', url: '/dashboard/settings', icon: Settings, moduleKey: 'settings', roles: ['manager_general', 'directeur_operations'] },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === 'collapsed';
  const location = useLocation();
  const { user, logout } = useAuth();
  const { hasModuleAccess, loading: accessLoading } = useModuleAccess();

  const hasAccess = (item: MenuItem): boolean => {
    if (!user) return false;
    if (!item.moduleKey) return true;
    if (['manager_general', 'directeur_operations'].includes(user.role)) return true;
    if (item.roles !== 'all' && !item.roles.includes(user.role)) return false;
    return hasModuleAccess(item.moduleKey);
  };

  const filteredMenuItems = menuItems.filter(item => hasAccess(item));
  const filteredSettingsItems = settingsItems.filter(item => hasAccess(item));

  const roleConfig = user ? ROLES_CONFIG[user.role] : null;

  return (
    <Sidebar 
      collapsible="icon"
      className="border-r border-sidebar-border"
    >
      <SidebarHeader className="p-4 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-sidebar-primary/20">
            <Package className="h-6 w-6 text-sidebar-primary" />
          </div>
          {!collapsed && (
            <div>
              <span className="text-lg font-bold text-sidebar-foreground">SCM Pro</span>
              <p className="text-xs text-sidebar-foreground/60">Supply Chain</p>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="px-2">
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/50 text-xs uppercase tracking-wider">
            {!collapsed && 'Navigation'}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {filteredMenuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton 
                    asChild
                    isActive={location.pathname === item.url}
                    tooltip={collapsed ? item.title : undefined}
                  >
                    <NavLink 
                      to={item.url} 
                      end={item.url === '/dashboard'}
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
                <AvatarFallback className="bg-sidebar-primary text-sidebar-primary-foreground text-sm">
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
