// Pie de tabla: rango, total y páginas de un paginador de Laravel
import { cn } from '@/lib/utils';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface Paginado<T> {
    data: T[];
    links: { url: string | null; label: string; active: boolean }[];
    total: number;
    current_page: number;
    last_page: number;
    from: number | null;
    to: number | null;
}

interface PaginacionProps {
    pagina: Paginado<unknown>;
    nombre: string;
    cargando: boolean;
    onIr: (pagina: number) => void;
}

const BOTON =
    'flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-xs font-medium tabular-nums transition disabled:cursor-not-allowed disabled:opacity-40';
const INACTIVO = 'text-slate-600 enabled:hover:bg-slate-100 dark:text-slate-300 dark:enabled:hover:bg-slate-800';

export default function Paginacion({ pagina, nombre, cargando, onIr }: PaginacionProps) {
    const { total, from, to, current_page: actual, last_page: ultima, links } = pagina;
    if (total === 0) return null;

    return (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 dark:border-slate-800">
            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {from ?? 0}–{to ?? 0} de <b className="font-semibold text-slate-900 dark:text-white">{total}</b> {nombre}
            </p>
            {ultima > 1 && (
                <nav aria-label="Paginación" className="flex flex-wrap items-center gap-1">
                    <button
                        type="button"
                        aria-label="Página anterior"
                        disabled={cargando || actual <= 1}
                        onClick={() => onIr(actual - 1)}
                        className={cn(BOTON, INACTIVO)}
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    {/* El primero y el último de Laravel son anterior y siguiente */}
                    {links.slice(1, -1).map((link, i) =>
                        link.url ? (
                            <button
                                key={i}
                                type="button"
                                aria-label={`Página ${link.label}`}
                                aria-current={link.active ? 'page' : undefined}
                                disabled={cargando}
                                onClick={() => onIr(Number(link.label))}
                                className={cn(BOTON, link.active ? 'bg-blue-600 text-white' : INACTIVO)}
                            >
                                {link.label}
                            </button>
                        ) : (
                            <span key={i} className="px-1 text-xs text-slate-400">
                                …
                            </span>
                        ),
                    )}
                    <button
                        type="button"
                        aria-label="Página siguiente"
                        disabled={cargando || actual >= ultima}
                        onClick={() => onIr(actual + 1)}
                        className={cn(BOTON, INACTIVO)}
                    >
                        <ChevronRight className="h-4 w-4" />
                    </button>
                </nav>
            )}
        </div>
    );
}
