import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Truck,
  CreditCard,
  BarChart3,
  Settings,
  Activity,
  FileText,
  Search,
  CheckCircle,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { useGlobalSearch, SearchResult } from '@/hooks/useGlobalSearch';
import { Badge } from '@/components/ui/badge';

interface CommandPaletteProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function CommandPalette({ open: externalOpen, onOpenChange }: CommandPaletteProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = externalOpen !== undefined ? externalOpen : internalOpen;
  const setIsOpen = (value: boolean) => {
    setInternalOpen(value);
    if (onOpenChange) onOpenChange(value);
  };

  const navigate = useNavigate();
  const { results, loading, search, clearResults } = useGlobalSearch();
  const [query, setQuery] = useState('');

  // Ecouteur de raccourci clavier Ctrl + K / Cmd + K
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setIsOpen(!isOpen);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, [isOpen]);

  const handleSelectRoute = (path: string) => {
    setIsOpen(false);
    navigate(path);
  };

  const handleSelectResult = (result: SearchResult) => {
    setIsOpen(false);
    clearResults();
    setQuery('');
    navigate(result.link);
  };

  return (
    <CommandDialog open={isOpen} onOpenChange={setIsOpen}>
      <CommandInput
        placeholder="Tapez une commande, N° ORD-XXXX, produit ou navigation... (ex: Commandes)"
        value={query}
        onValueChange={(val) => {
          setQuery(val);
          if (val.length >= 2) search(val);
          else clearResults();
        }}
      />
      <CommandList className="max-h-[380px] overflow-y-auto">
        <CommandEmpty>Aucun résultat trouvé pour "{query}".</CommandEmpty>

        {/* Résultats de recherche dynamique */}
        {results.length > 0 && (
          <CommandGroup heading="Résultats de recherche">
            {results.map((r) => (
              <CommandItem key={`${r.type}-${r.id}`} onSelect={() => handleSelectResult(r)}>
                {r.type === 'order' && <ShoppingCart className="mr-2 h-4 w-4 text-blue-500" />}
                {r.type === 'product' && <Package className="mr-2 h-4 w-4 text-emerald-500" />}
                {r.type === 'document' && <FileText className="mr-2 h-4 w-4 text-purple-500" />}
                <div className="flex flex-col">
                  <span className="font-medium text-sm">{r.title}</span>
                  <span className="text-xs text-muted-foreground">{r.subtitle}</span>
                </div>
                <Badge variant="outline" className="ml-auto text-[10px]">
                  {r.type === 'order' ? 'Commande' : r.type === 'product' ? 'Produit' : 'Document'}
                </Badge>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        <CommandSeparator />

        {/* Raccourcis de navigation rapides */}
        <CommandGroup heading="Navigation Rapide">
          <CommandItem onSelect={() => handleSelectRoute('/dashboard')}>
            <LayoutDashboard className="mr-2 h-4 w-4 text-primary" />
            <span>Tableau de bord</span>
            <CommandShortcut>⌘D</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => handleSelectRoute('/dashboard/orders')}>
            <ShoppingCart className="mr-2 h-4 w-4 text-blue-500" />
            <span>Commandes</span>
            <CommandShortcut>⌘O</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => handleSelectRoute('/dashboard/inventory')}>
            <Package className="mr-2 h-4 w-4 text-emerald-500" />
            <span>Stocks & Inventaire</span>
            <CommandShortcut>⌘I</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => handleSelectRoute('/dashboard/deliveries')}>
            <Truck className="mr-2 h-4 w-4 text-cyan-500" />
            <span>Expéditions & Livraisons</span>
            <CommandShortcut>⌘L</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => handleSelectRoute('/dashboard/payments')}>
            <CreditCard className="mr-2 h-4 w-4 text-purple-500" />
            <span>Paiements</span>
            <CommandShortcut>⌘P</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => handleSelectRoute('/dashboard/reports')}>
            <BarChart3 className="mr-2 h-4 w-4 text-amber-500" />
            <span>Rapports & Exports</span>
          </CommandItem>
          <CommandItem onSelect={() => handleSelectRoute('/dashboard/activity')}>
            <Activity className="mr-2 h-4 w-4 text-indigo-500" />
            <span>Journaux d'Activité</span>
          </CommandItem>
          <CommandItem onSelect={() => handleSelectRoute('/dashboard/settings')}>
            <Settings className="mr-2 h-4 w-4 text-muted-foreground" />
            <span>Paramètres Système</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
