import { type Appearance, useAppearance } from '@/presentation/hooks/use-appearance';
import { type LucideIcon, Monitor, Moon, Sun } from 'lucide-react';

const OPCIONES: { value: Appearance; icon: LucideIcon; label: string }[] = [
    { value: 'light', icon: Sun, label: 'Modo claro' },
    { value: 'dark', icon: Moon, label: 'Modo oscuro' },
    { value: 'system', icon: Monitor, label: 'Según el sistema' },
];

/** Selector compacto de tema (claro / oscuro / sistema) para el header. */
export function AppearanceToggleCompact() {
    const { appearance, updateAppearance } = useAppearance();

    return (
        <div
            role="radiogroup"
            aria-label="Tema"
            className="inline-flex h-8 items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900"
        >
            {OPCIONES.map(({ value, icon: Icon, label }) => {
                const activo = appearance === value;
                return (
                    <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={activo}
                        aria-label={label}
                        title={label}
                        onClick={() => updateAppearance(value)}
                        className={`flex h-full w-7 items-center justify-center rounded transition ${
                            activo
                                ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
                                : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200'
                        }`}
                    >
                        <Icon className="h-3.5 w-3.5" />
                    </button>
                );
            })}
        </div>
    );
}
