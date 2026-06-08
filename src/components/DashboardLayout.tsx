import { ReactNode, useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { useAuth } from '@/contexts/AuthContext';
import { ROLES_CONFIG } from '@/types/auth';
import { hasNewWorldBranding } from '@/lib/roles';
import { Search, ShoppingCart, Package, FileText, Loader2, Sun, Moon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import CountrySelector from '@/components/CountrySelector';
import { useGlobalSearch, SearchResult } from '@/hooks/useGlobalSearch';
import { useTheme } from '@/hooks/useTheme';

interface DashboardLayoutProps {
  children: ReactNode;
}

const typeIcons: Record<string, React.ElementType> = {
  order: ShoppingCart,
  product: Package,
  document: FileText,
};

const DashboardLayout = ({ children }: DashboardLayoutProps) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const roleConfig = user ? ROLES_CONFIG[user.role] : null;
  const isNWRole = hasNewWorldBranding(user?.role);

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
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />
        
        <div className="flex-1 flex flex-col min-w-0">
          {/* Brand bar */}
          <div className={`h-1 w-full sticky top-0 z-20 ${isNWRole ? 'bg-[#1D44E8]' : 'bg-[#F07800]'}`} />

          {/* Header */}
          <header className="h-16 border-b border-border bg-card/95 backdrop-blur-sm flex items-center justify-between px-4 sticky top-0 z-10">
            <div className="flex items-center gap-4">
              <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
              
              {/* Global Search */}
              <div ref={searchRef} className="hidden md:block relative">
                <div className="flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2 w-72">
                  <Search className="h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Rechercher commandes, produits..." 
                    className="border-0 bg-transparent h-auto p-0 focus-visible:ring-0 text-sm"
                    value={searchQuery}
                    onChange={(e) => handleSearch(e.target.value)}
                    onFocus={() => results.length > 0 && setShowResults(true)}
                  />
                  {searchLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                </div>

                {showResults && results.length > 0 && (
                  <div className="absolute top-full mt-1 left-0 w-96 bg-popover border border-border rounded-lg shadow-lg z-50">
                    <ScrollArea className="max-h-80">
                      <div className="p-2 space-y-1">
                        {results.map((r) => {
                          const Icon = typeIcons[r.type] || Package;
                          return (
                            <button
                              key={`${r.type}-${r.id}`}
                              onClick={() => handleResultClick(r)}
                              className="w-full flex items-center gap-3 px-3 py-2 rounded-md hover:bg-accent text-left transition-colors"
                            >
                              <Icon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{r.title}</p>
                                <p className="text-xs text-muted-foreground truncate">{r.subtitle}</p>
                              </div>
                              <Badge variant="outline" className="ml-auto text-[10px] flex-shrink-0">
                                {r.type === 'order' ? 'Commande' : r.type === 'product' ? 'Produit' : 'Document'}
                              </Badge>
                            </button>
                          );
                        })}
                      </div>
                    </ScrollArea>
                  </div>
                )}

                {showResults && searchQuery.length >= 2 && results.length === 0 && !searchLoading && (
                  <div className="absolute top-full mt-1 left-0 w-96 bg-popover border border-border rounded-lg shadow-lg z-50 p-4 text-center text-sm text-muted-foreground">
                    Aucun résultat pour "{searchQuery}"
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <CountrySelector />
              {roleConfig && (
                isNWRole ? (
                  <div className="flex items-center gap-2 bg-[#1D44E8] rounded-md px-2 py-1 text-xs font-bold text-white">
                    <img
                      src="/nw-logo.png"
                      alt="NW"
                      className="h-5 w-auto object-contain"
                      style={{ filter: 'brightness(0) invert(1)' }}
                    />
                    <span>{roleConfig.label}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 bg-white border border-[#F07800]/50 rounded-md px-2 py-1 text-xs font-bold">
                    <img src="/ma-logo.png" alt="MA" className="h-5 w-auto object-contain" />
                    <span className="text-[#1A1A1A]">{roleConfig.label}</span>
                  </div>
                )
              )}

              {/* Dark mode toggle */}
              <Button variant="ghost" size="icon" onClick={toggleTheme} className="text-muted-foreground hover:text-foreground">
                {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </Button>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 p-6 overflow-auto">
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
