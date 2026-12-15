import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/presentation/components/ui/dropdown-menu';
import { type Appearance, useAppearance } from '@/presentation/hooks/use-appearance';
import { Check, type LucideIcon, Monitor, Moon, Sun } from 'lucide-react';

const OPCIONES: { value: Appearance; icon: LucideIcon; label: string }[] = [
    { value: 'light', icon: Sun, label: 'Claro' },
    { value: 'dark', icon: Moon, label: 'Oscuro' },
    { value: 'system', icon: Monitor, label: 'Según el sistema' },
];

/** Selector de tema para el header: un solo botón con el tema actual y un menú con las opciones. */
export function AppearanceToggleCompact() {
    const { appearance, updateAppearance } = useAppearance();
    const actual = OPCIONES.find((o) => o.value === appearance) ?? OPCIONES[2];
    const Icono = actual.icon;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label={`Tema: ${actual.label}`}
                    title={`Tema: ${actual.label}`}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 data-[state=open]:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:data-[state=open]:bg-slate-800"
                >
                    <Icono className="h-4 w-4" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
                {OPCIONES.map(({ value, icon: I, label }) => (
                    <DropdownMenuItem key={value} onClick={() => updateAppearance(value)} className="gap-2">
                        <I className="h-4 w-4" />
                        <span className="flex-1">{label}</span>
                        {appearance === value && <Check className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
