import { Head } from '@inertiajs/react';
import { Check, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';

import AppLayout from '@/layouts/app-layout';
import SettingsLayout from '@/layouts/settings/layout';
import { useAppearance, type Appearance } from '@/presentation/hooks/use-appearance';
import { appearance as rutaApariencia } from '@/routes/index';
import { type BreadcrumbItem } from '@/types';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Apariencia', href: rutaApariencia().url }];

const OPCIONES: { valor: Appearance; titulo: string; detalle: string; icono: LucideIcon }[] = [
    { valor: 'light', titulo: 'Claro', detalle: 'Fondo blanco, ideal con buena luz', icono: Sun },
    { valor: 'dark', titulo: 'Oscuro', detalle: 'Cansa menos la vista de noche', icono: Moon },
    { valor: 'system', titulo: 'Como el equipo', detalle: 'Cambia solo según tu sistema', icono: Monitor },
];

/** Miniatura de la app con el tema indicado */
function Miniatura({ oscuro }: { oscuro: boolean }) {
    const fondo = oscuro ? 'bg-slate-900' : 'bg-slate-50';
    const panel = oscuro ? 'bg-slate-800' : 'bg-white';
    const linea = oscuro ? 'bg-slate-700' : 'bg-slate-200';
    return (
        <div className={`flex h-full w-full gap-1.5 p-2 ${fondo}`}>
            <div className={`flex w-1/4 flex-col gap-1 rounded p-1 ${panel}`}>
                <span className="h-1.5 w-3/4 rounded-full bg-blue-500" />
                <span className={`h-1 w-full rounded-full ${linea}`} />
                <span className={`h-1 w-2/3 rounded-full ${linea}`} />
                <span className={`h-1 w-3/4 rounded-full ${linea}`} />
            </div>
            <div className="flex flex-1 flex-col gap-1.5">
                <div className={`h-2.5 rounded ${panel}`} />
                <div className="grid grid-cols-3 gap-1">
                    <span className="h-5 rounded bg-blue-500/80" />
                    <span className="h-5 rounded bg-emerald-500/80" />
                    <span className="h-5 rounded bg-amber-400/80" />
                </div>
                <div className={`flex flex-1 flex-col gap-1 rounded p-1 ${panel}`}>
                    <span className={`h-1 w-full rounded-full ${linea}`} />
                    <span className={`h-1 w-5/6 rounded-full ${linea}`} />
                    <span className={`h-1 w-4/6 rounded-full ${linea}`} />
                </div>
            </div>
        </div>
    );
}

export default function AppearancePage() {
    const { appearance, updateAppearance } = useAppearance();

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Apariencia" />

            <SettingsLayout>
                <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Tema</h2>
                        <p className="text-xs text-slate-500">Se aplica al instante y solo en este navegador.</p>
                    </div>
                    <div role="radiogroup" aria-label="Tema" className="grid gap-4 p-5 sm:grid-cols-3">
                        {OPCIONES.map((o) => {
                            const activa = appearance === o.valor;
                            return (
                                <button
                                    key={o.valor}
                                    type="button"
                                    role="radio"
                                    aria-checked={activa}
                                    onClick={() => updateAppearance(o.valor)}
                                    className={`group overflow-hidden rounded-xl border-2 text-left transition ${
                                        activa
                                            ? 'border-violet-500 shadow-md shadow-violet-500/10'
                                            : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                                    }`}
                                >
                                    <div className="relative h-28 border-b border-slate-200 dark:border-slate-700">
                                        {o.valor === 'system' ? (
                                            <div className="flex h-full">
                                                <div className="w-1/2 overflow-hidden">
                                                    <div className="h-full w-[200%]">
                                                        <Miniatura oscuro={false} />
                                                    </div>
                                                </div>
                                                <div className="w-1/2 overflow-hidden">
                                                    <div className="-ml-[100%] h-full w-[200%]">
                                                        <Miniatura oscuro />
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <Miniatura oscuro={o.valor === 'dark'} />
                                        )}
                                        {activa && (
                                            <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-white shadow">
                                                <Check className="h-3.5 w-3.5" />
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2.5 p-3">
                                        <span
                                            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                                                activa
                                                    ? 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300'
                                                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                            }`}
                                        >
                                            <o.icono className="h-4 w-4" />
                                        </span>
                                        <span>
                                            <span className="block text-sm font-medium text-slate-900 dark:text-white">{o.titulo}</span>
                                            <span className="block text-[11px] text-slate-500">{o.detalle}</span>
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
                        También puedes cambiarlo rápido con el botón de sol/luna del encabezado.
                    </p>
                </section>
            </SettingsLayout>
        </AppLayout>
    );
}
