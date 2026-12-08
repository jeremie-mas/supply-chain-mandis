import { ReactNode, useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { useAuth } from '@/contexts/AuthContext';
import { ROLES_CONFIG } from '@/types/auth';
import { hasNewWorldBranding } from '@/lib/roles';
import { Search, ShoppingCart, Package, FileText, Sun, Moon, Bell } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useNotifications } from '@/hooks/useNotifications';
import { Button } from '@/components/ui/button';
import CountrySelector from '@/components/CountrySelector';
import { useGlobalSearch, SearchResult } from '@/hooks/useGlobalSearch';
import { useTheme } from '@/hooks/useTheme';
import { CommandPalette } from '@/components/CommandPalette';

interface DashboardLayoutProps {
  children: ReactNode;
}

const typeIcons: Record<string, React.ElementType> = {
  order: ShoppingCart,
  product: Package,
  document: FileText,
};

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Bonjour';
  if (h < 18) return 'Bon après-midi';
  return 'Bonsoir';
};

const DashboardLayout = ({ children }: DashboardLayoutProps) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const roleConfig = user ? ROLES_CONFIG[user.role] : null;
  const isNWRole = hasNewWorldBranding(user?.role);
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    const brand = isNWRole ? 'nw' : 'mandis';
    document.documentElement.setAttribute('data-brand', brand);

    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/svg+xml';
      document.head.appendChild(link);
    }
    link.href = isNWRole ? '/nw-logo.png' : '/ma-logo.png';

    return () => { document.documentElement.removeAttribute('data-brand'); };
  }, [isNWRole]);
  const { results, loading: searchLoading, search, clearResults } = useGlobalSearch();
  const { theme, toggleTheme } = useTheme();
  const { unreadCount } = useNotifications();
  const [searchQuery, setSearchQuery] = useState('');
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<NodeJS.Timeout>();

  const handleSearch = (value: string) => {
    setSearchQuery(value);
    clearTimeout(debounceRef.current);
    if (value.length < 2) { clearResults(); setShowResults(false); return; }
    debounceRef.current = setTimeout(() => {
      search(value);
      setShowResults(true);
    }, 300);
  };

  const handleResultClick = (result: SearchResult) => {
    setShowResults(false);
    setSearchQuery('');
    clearResults();
    navigate(result.link);
  };

  // Close results on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setShowResults(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <SidebarProvider>
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />
        
        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <header className="h-[72px] bg-background/90 backdrop-blur-sm flex items-center justify-between gap-4 px-4 md:px-6 sticky top-0 z-10">
            <div className="flex items-center gap-3 min-w-0">
              <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
              <h1 className="hidden sm:block truncate text-lg md:text-xl font-semibold text-foreground">
                {getGreeting()} {user?.firstName || ''} 👋<span className="hidden sm:inline text-muted-foreground font-normal">, bon retour !</span>
              </h1>
            </div>

            <div className="flex items-center gap-2">
              {/* Recherche globale (ouvre la palette ⌘K) */}
              <button
                onClick={() => setCmdOpen(true)}
                className="hidden md:flex items-center gap-2 rounded-full border border-border bg-card px-4 h-10 w-64 lg:w-72 text-left text-sm text-muted-foreground transition-colors hover:border-primary/40"
              >
                <Search className="h-4 w-4" />
                <span className="flex-1">Rechercher...</span>
                <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded-md border border-border bg-muted px-1.5 font-mono text-[10px] font-medium">
                  <span className="text-xs">⌘</span>K
                </kbd>
              </button>
              <Button variant="outline" size="icon" onClick={() => setCmdOpen(true)} className="md:hidden h-10 w-10 rounded-full bg-card">
                <Search className="h-4 w-4" />
              </Button>

              <CountrySelector />

              <Button variant="outline" size="icon" onClick={toggleTheme} className="h-10 w-10 rounded-full bg-card text-muted-foreground hover:text-foreground" title="Thème clair / sombre">
                {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
              </Button>

              <Button variant="outline" size="icon" onClick={() => navigate('/dashboard/notifications')} className="relative h-10 w-10 rounded-full bg-card text-muted-foreground hover:text-foreground" title="Notifications">
                <Bell className="h-[18px] w-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white ring-2 ring-background">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Button>

              <button onClick={() => navigate('/dashboard/profile')} className="flex items-center gap-2 rounded-full" title={roleConfig?.label}>
                <Avatar className="h-10 w-10 border border-border">
                  <AvatarFallback className="bg-primary text-sm font-semibold text-primary-foreground">
                    {user?.firstName?.[0]}{user?.lastName?.[0]}
                  </AvatarFallback>
                </Avatar>
              </button>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 px-4 pb-6 pt-2 md:px-6 overflow-auto">
            <div className="page-enter">
              {children}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default DashboardLayout;
