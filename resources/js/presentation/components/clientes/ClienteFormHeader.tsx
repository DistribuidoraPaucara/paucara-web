// Franja de datos del cliente en edición: solo lo que el formulario no muestra
import type { Cliente } from '@/domain/entities/clientes';
import { Link } from '@inertiajs/react';
import { User } from 'lucide-react';
import { useState, type ReactNode } from 'react';

const bs = (v: unknown) => `Bs ${(Number(v) || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Dato({ etiqueta, borde, children }: { etiqueta: string; borde: string; children: ReactNode }) {
    return (
        <div className={`min-w-0 border-l-2 pl-2.5 ${borde}`}>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">{etiqueta}</dt>
            <dd className="truncate text-sm font-semibold text-slate-900 tabular-nums dark:text-white">{children}</dd>
        </div>
    );
}

export default function ClienteFormHeader({ cliente }: { cliente: Cliente }) {
    const [fotoFallo, setFotoFallo] = useState(false);

    const limite = Number(cliente.limite_credito) || 0;
    const comprometido = Number(cliente.credito_total_comprometido) || 0;
    const usado = limite > 0 ? Math.min(100, Math.round((comprometido / limite) * 100)) : 0;
    const colorUso = usado > 75 ? 'bg-red-500' : usado > 50 ? 'bg-amber-500' : 'bg-emerald-500';

    return (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300">
                {cliente.foto_perfil && !fotoFallo ? (
                    <img
                        src={`/storage/${cliente.foto_perfil}`}
                        alt={cliente.nombre}
                        className="h-full w-full object-cover"
                        onError={() => setFotoFallo(true)}
                    />
                ) : (
                    <User className="h-5 w-5" />
                )}
            </span>

            <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3 xl:grid-cols-6">
                <Dato etiqueta="Estado" borde={cliente.activo ? 'border-emerald-500' : 'border-red-500'}>
                    <span className={cliente.activo ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}>
                        {cliente.activo ? 'Activo' : 'Inactivo'}
                    </span>
                </Dato>
                <Dato etiqueta="Localidad" borde="border-sky-500">
                    {cliente.localidad?.nombre ?? '—'}
                </Dato>
                <Dato etiqueta="Cliente desde" borde="border-violet-500">
                    {cliente.fecha_registro ? new Date(String(cliente.fecha_registro)).toLocaleDateString('es-BO') : '—'}
                </Dato>
                {cliente.puede_tener_credito ? (
                    <>
                        <Dato etiqueta="Límite de crédito" borde="border-blue-500">
                            <span className="text-blue-700 dark:text-blue-300">{limite > 0 ? bs(limite) : 'Sin límite'}</span>
                        </Dato>
                        <Dato etiqueta={limite > 0 ? `Comprometido (${usado}%)` : 'Comprometido'} borde="border-amber-500">
                            <span className="text-amber-700 dark:text-amber-300">{bs(comprometido)}</span>
                            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <span className={`block h-full ${colorUso}`} style={{ width: `${usado}%` }} />
                            </span>
                        </Dato>
                        <Dato etiqueta="Disponible" borde="border-emerald-500">
                            <span className="text-emerald-700 dark:text-emerald-300">{limite > 0 ? bs(cliente.credito_disponible) : 'Sin límite'}</span>
                            <Link
                                href={`/clientes/${cliente.id}/credito`}
                                className="ml-2 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                                Ver crédito
                            </Link>
                        </Dato>
                    </>
                ) : (
                    <Dato etiqueta="Crédito" borde="border-slate-300 dark:border-slate-600">
                        <span className="text-slate-500 dark:text-slate-400">No habilitado</span>
                        <Link
                            href={`/clientes/${cliente.id}/credito`}
                            className="ml-2 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                            Ver historial
                        </Link>
                    </Dato>
                )}
            </dl>
        </div>
    );
}
