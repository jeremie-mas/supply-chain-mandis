import type { ElementType, ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Couleur discrète de l'icône (le fond reste neutre, comme le tableau de bord). */
const TONES: Record<string, string> = {
  blue: 'text-blue-500',
  emerald: 'text-emerald-500',
  green: 'text-emerald-500',
  amber: 'text-amber-500',
  orange: 'text-orange-500',
  yellow: 'text-yellow-500',
  red: 'text-red-500',
  purple: 'text-purple-500',
  violet: 'text-violet-500',
  indigo: 'text-indigo-500',
  cyan: 'text-cyan-500',
  teal: 'text-teal-500',
  pink: 'text-pink-500',
  primary: 'text-primary',
  slate: 'text-slate-500',
  muted: 'text-foreground/70',
};

interface StatCardProps {
  icon: ElementType;
  label: ReactNode;
  value: ReactNode;
  /** Ligne secondaire facultative sous la valeur. */
  hint?: ReactNode;
  tone?: keyof typeof TONES | string;
  className?: string;
}

/** Carte d'indicateur commune à tous les écrans : libellé + icône en haut, valeur en grand. */
export function StatCard({ icon: Icon, label, value, hint, tone = 'muted', className }: StatCardProps) {
  return (
    <Card className={cn('glass-card-premium', className)}>
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50">
            <Icon className={cn('h-4 w-4', TONES[tone] ?? TONES.muted)} strokeWidth={1.75} />
          </span>
          <span className="truncate">{label}</span>
        </div>
        <p className="mt-2 text-xl font-bold tracking-tight text-foreground sm:mt-3 sm:text-2xl">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}
