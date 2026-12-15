interface PeriodSelectorProps {
    value: string;
    onChange: (period: string) => void;
    className?: string;
}

const PERIODOS = [
    { value: 'hoy', label: 'Hoy', title: 'Hoy' },
    { value: 'semana_actual', label: 'Semana', title: 'Esta semana' },
    { value: 'ultimos_30_dias', label: '30 días', title: 'Últimos 30 días' },
    { value: 'mes_actual', label: 'Mes', title: 'Este mes' },
    { value: 'año_actual', label: 'Año', title: 'Este año' },
];

/** Control segmentado de período (Enterprise Minimal). */
export function PeriodSelector({ value, onChange, className = '' }: PeriodSelectorProps) {
    return (
        <div
            role="radiogroup"
            aria-label="Período"
            className={`inline-flex h-8 items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900 ${className}`}
        >
            {PERIODOS.map((p) => {
                const activo = value === p.value;
                return (
                    <button
                        key={p.value}
                        type="button"
                        role="radio"
                        aria-checked={activo}
                        title={p.title}
                        onClick={() => !activo && onChange(p.value)}
                        className={`h-full rounded px-2.5 text-xs font-medium transition ${
                            activo
                                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25 dark:bg-blue-500'
                                : 'text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300'
                        }`}
                    >
                        {p.label}
                    </button>
                );
            })}
        </div>
    );
}
