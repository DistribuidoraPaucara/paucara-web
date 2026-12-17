// Cuadrícula bento de secciones de formulario: todo a la vista, una tarjeta por sección
import type { FormSection } from '@/domain/entities/generic';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface FormBentoGridProps {
    secciones: FormSection[];
    iconos: Record<string, LucideIcon>;
    erroresEnSeccion: (id: string) => number;
    renderCampos: (seccion: FormSection) => ReactNode;
}

const ACENTOS: Record<NonNullable<FormSection['accent']>, { borde: string; icono: string }> = {
    blue: { borde: 'border-t-blue-500 dark:border-t-blue-500', icono: 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300' },
    violet: {
        borde: 'border-t-violet-500 dark:border-t-violet-500',
        icono: 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300',
    },
    emerald: {
        borde: 'border-t-emerald-500 dark:border-t-emerald-500',
        icono: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300',
    },
    sky: { borde: 'border-t-sky-500 dark:border-t-sky-500', icono: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300' },
    amber: { borde: 'border-t-amber-500 dark:border-t-amber-500', icono: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300' },
    pink: { borde: 'border-t-pink-500 dark:border-t-pink-500', icono: 'bg-pink-50 text-pink-600 dark:bg-pink-500/10 dark:text-pink-300' },
};

export const idSeccion = (id: string) => `seccion-${id.toLowerCase().replace(/\s+/g, '-')}`;

export default function FormBentoGrid({ secciones, iconos, erroresEnSeccion, renderCampos }: FormBentoGridProps) {
    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
            {secciones.map((s) => {
                const Icono = s.icon ? iconos[s.icon] : undefined;
                const acento = ACENTOS[s.accent ?? 'blue'];
                const nErr = erroresEnSeccion(s.id);
                const id = idSeccion(s.id);

                return (
                    // Sin overflow-hidden: los desplegables deben poder salir de la tarjeta
                    <section
                        key={s.id}
                        id={id}
                        aria-labelledby={`${id}-titulo`}
                        className={`min-w-0 rounded-xl border border-t-2 border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 ${acento.borde} ${s.gridClassName ?? 'xl:col-span-6'}`}
                    >
                        <header className="mb-3 flex items-center gap-2.5">
                            {Icono && (
                                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${acento.icono}`}>
                                    <Icono className="h-4 w-4" />
                                </span>
                            )}
                            <div className="min-w-0 flex-1">
                                <h2 id={`${id}-titulo`} className="text-sm leading-tight font-semibold text-slate-900 dark:text-white">
                                    {s.title}
                                </h2>
                                {s.description && <p className="text-xs text-slate-500 dark:text-slate-400">{s.description}</p>}
                            </div>
                            {nErr > 0 && (
                                <span className="shrink-0 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                                    {nErr} por corregir
                                </span>
                            )}
                        </header>
                        {renderCampos(s)}
                    </section>
                );
            })}
        </div>
    );
}
