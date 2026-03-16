import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST } from '@/types/auth';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Globe } from 'lucide-react';

const CountrySelector = () => {
  const { selectedPaysId, setSelectedPaysId, canAccessAllCountries, user } = useAuth();

  // Country-bound users don't see the selector
  if (!canAccessAllCountries) {
    const pays = PAYS_LIST.find(p => p.id === user?.paysId);
    if (!pays) return null;
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/50 text-sm">
        <Globe className="h-4 w-4 text-muted-foreground" />
        <span className="font-medium">{pays.nom}</span>
      </div>
    );
  }

  return (
    <Select value={selectedPaysId} onValueChange={setSelectedPaysId}>
      <SelectTrigger className="w-[200px] h-9">
        <Globe className="h-4 w-4 mr-2 text-muted-foreground" />
        <SelectValue placeholder="Tous les pays" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">🌍 Tous les pays</SelectItem>
        {PAYS_LIST.map(p => (
          <SelectItem key={p.id} value={p.id}>{p.code} — {p.nom}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

export default CountrySelector;
