import { cn } from '@/lib/utils';
import { appearance } from '@/routes';
import { Link } from '@inertiajs/react';
import { KeyRound, Palette, Settings2, UserRound, type LucideIcon } from 'lucide-react';
import { type PropsWithChildren } from 'react';

type Seccion = { titulo: string; detalle: string; href: string; icono: LucideIcon; tono: string };

const SECCIONES: Seccion[] = [
    {
        titulo: 'Perfil',
        detalle: 'Foto, nombre y correo',
        href: '/settings/profile',
        icono: UserRound,
        tono: 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
    },
    {
        titulo: 'Contraseña',
        detalle: 'Seguridad de la cuenta',
        href: '/settings/password',
        icono: KeyRound,
        tono: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
    },
    {
        titulo: 'Apariencia',
        detalle: 'Tema claro u oscuro',
        href: appearance().url,
        icono: Palette,
        tono: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
    },
];

export default function SettingsLayout({ children }: PropsWithChildren) {
    // En SSR el layout solo se pinta en el cliente
    if (typeof window === 'undefined') {
        return null;
    }

    const rutaActual = window.location.pathname;

    return (
        <div className="space-y-5 px-4 py-5">
            <header className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 text-white shadow-sm dark:from-slate-600 dark:to-slate-800">
                    <Settings2 className="h-5 w-5" />
                </span>
                <div>
                    <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Mi cuenta</h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Tu perfil, tu contraseña y cómo se ve el sistema</p>
                </div>
            </header>

            <div className="grid gap-5 lg:grid-cols-[15rem_1fr]">
                <nav
                    aria-label="Secciones de la cuenta"
                    className="-mx-1 flex gap-1 overflow-x-auto px-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0"
                >
                    {SECCIONES.map((s) => {
                        const activa = rutaActual === s.href;
                        return (
                            <Link
                                key={s.href}
                                href={s.href}
                                prefetch
                                aria-current={activa ? 'page' : undefined}
                                className={cn(
                                    'group flex shrink-0 items-center gap-3 rounded-xl border px-3 py-2.5 transition',
                                    activa
                                        ? 'border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900'
                                        : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/60',
                                )}
                            >
                                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', s.tono)}>
                                    <s.icono className="h-4 w-4" />
                                </span>
                                <span className="min-w-0">
                                    <span
                                        className={cn(
                                            'block text-sm font-medium',
                                            activa ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300',
                                        )}
                                    >
                                        {s.titulo}
                                    </span>
                                    <span className="hidden truncate text-[11px] text-slate-400 lg:block">{s.detalle}</span>
                                </span>
                            </Link>
                        );
                    })}
                </nav>

                <main className="min-w-0">{children}</main>
            </div>
        </div>
    );
}
