import AppLayout from '@/layouts/app-layout';
import AvisarDiasBloqueadosDialog, { type Aviso } from '@/presentation/components/entregas/AvisarDiasBloqueadosDialog';
import { Head, router, useForm } from '@inertiajs/react';
import { BellRing, CalendarX, Loader2, Lock, Trash2 } from 'lucide-react';
import { FormEvent, useState } from 'react';
import toast from 'react-hot-toast';

interface Bloqueo {
    id: number;
    fecha_inicio: string;
    fecha_fin: string;
    motivo: string | null;
    usuario: string | null;
    proformas: number;
    ventas: number;
}

interface Props {
    hoy: string;
    semana: number[];
    fechas: Bloqueo[];
    /** Rol => usuarios activos que recibirían el aviso */
    destinatarios: Record<string, number>;
}

const RUTA = '/logistica/dias-bloqueados';

/** De lunes a domingo; el valor es el día de la semana (0 = domingo) */
const SEMANA = [
    [1, 'Lunes'],
    [2, 'Martes'],
    [3, 'Miércoles'],
    [4, 'Jueves'],
    [5, 'Viernes'],
    [6, 'Sábado'],
    [0, 'Domingo'],
] as const;

const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const LABEL = 'mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300';
const INPUT =
    'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100';
const ERROR = 'mt-1 text-xs text-rose-600 dark:text-rose-400';

const formatear = (iso: string) => {
    const [a, m, d] = iso.split('-').map(Number);
    return new Date(a, m - 1, d).toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

const fechaLarga = (iso: string) => {
    const [a, m, d] = iso.split('-').map(Number);
    return new Date(a, m - 1, d).toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long' });
};

const textoFechas = (inicio: string, fin: string) =>
    !fin || fin === inicio ? `el ${fechaLarga(inicio)}` : `del ${fechaLarga(inicio)} al ${fechaLarga(fin)}`;

/** "los lunes, martes y domingos" */
const textoSemana = (dias: number[]) => {
    const nombres = SEMANA.filter(([v]) => dias.includes(v)).map(([, n]) => (n.endsWith('s') ? n : `${n}s`).toLowerCase());
    const ultimo = nombres.pop();
    return `los ${nombres.length ? `${nombres.join(', ')} y ` : ''}${ultimo}`;
};

const avisoSinEntregas = (cuando: string, motivo?: string | null): Aviso => ({
    titulo: 'Días sin entregas',
    descripcion: `No haremos entregas ${cuando}${motivo ? ` (${motivo})` : ''}. Programa tu pedido para otra fecha.`,
});

const avisoConEntregas = (cuando: string): Aviso => ({
    titulo: 'Entregas habilitadas',
    descripcion: `Sí haremos entregas ${cuando}. Ya puedes programar tu pedido.`,
});

/** Si el rango liberado incluye un día fijo bloqueado, no se puede anunciar que hay entregas */
const incluyeDiaFijo = (b: Bloqueo, semana: number[]) => {
    const [a, m, d] = b.fecha_inicio.split('-').map(Number);
    const [a2, m2, d2] = b.fecha_fin.split('-').map(Number);
    const fin = new Date(a2, m2 - 1, d2);
    for (let i = 0, dia = new Date(a, m - 1, d); i < 7 && dia <= fin; i++, dia = new Date(a, m - 1, d + i)) {
        if (semana.includes(dia.getDay())) return true;
    }
    return false;
};

const BOTON_AVISAR =
    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 text-xs font-medium text-sky-700 transition hover:border-sky-400 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300';

export default function DiasBloqueados({ hoy, semana, fechas, destinatarios }: Props) {
    const [ocupado, setOcupado] = useState(false);
    const [aviso, setAviso] = useState<Aviso | null>(null);
    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({ fecha_inicio: '', fecha_fin: '', motivo: '' });

    const bloquear = (e: FormEvent) => {
        e.preventDefault();
        post(RUTA, {
            preserveScroll: true,
            onSuccess: () => {
                setAviso(avisoSinEntregas(textoFechas(data.fecha_inicio, data.fecha_fin), data.motivo));
                reset();
                toast.success('Bloqueo guardado');
            },
        });
    };

    const opciones = {
        preserveScroll: true,
        onStart: () => setOcupado(true),
        onFinish: () => setOcupado(false),
        onError: (errores: Record<string, string>) => {
            toast.error(Object.values(errores)[0] ?? 'No se pudo guardar');
        },
    };

    return (
        <AppLayout breadcrumbs={[{ title: 'Días bloqueados', href: RUTA }]}>
            <Head title="Días bloqueados" />
            <div className="flex flex-col gap-3 p-3 md:p-4">
                <section className={CARD}>
                    <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                            <CalendarX className="h-4.5 w-4.5" />
                        </span>
                        <div>
                            <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">Días bloqueados</h1>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                En estos días no se puede pedir entrega en proformas ni ventas. El retiro en tienda sigue disponible.
                            </p>
                        </div>
                    </div>

                    <div className="border-b border-slate-200 px-4 py-4 dark:border-white/[0.07]">
                        <div className="mb-3 flex items-start justify-between gap-3">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Todas las semanas</h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Toca un día para bloquearlo o liberarlo.</p>
                            </div>
                            {semana.length > 0 && (
                                <button type="button" onClick={() => setAviso(avisoSinEntregas(textoSemana(semana)))} className={BOTON_AVISAR}>
                                    <BellRing className="h-3.5 w-3.5" />
                                    Avisar
                                </button>
                            )}
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                            {SEMANA.map(([valor, nombre]) => {
                                const bloqueado = semana.includes(valor);
                                return (
                                    <button
                                        key={valor}
                                        type="button"
                                        aria-pressed={bloqueado}
                                        disabled={ocupado}
                                        onClick={() =>
                                            router.put(
                                                `${RUTA}/semana`,
                                                { dia_semana: valor, bloqueado: !bloqueado },
                                                {
                                                    ...opciones,
                                                    onSuccess: () =>
                                                        setAviso((bloqueado ? avisoConEntregas : avisoSinEntregas)(textoSemana([valor]))),
                                                },
                                            )
                                        }
                                        className={`rounded-lg border px-3 py-2 text-left transition disabled:opacity-60 ${
                                            bloqueado
                                                ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300'
                                                : 'border-slate-200 text-slate-700 hover:border-slate-400 dark:border-white/[0.1] dark:text-slate-300 dark:hover:border-white/25'
                                        }`}
                                    >
                                        <span className="block text-sm font-medium">{nombre}</span>
                                        <span
                                            className={`flex items-center gap-1 text-[11px] ${bloqueado ? '' : 'text-emerald-700 dark:text-emerald-400'}`}
                                        >
                                            {bloqueado && <Lock className="h-3 w-3" />}
                                            {bloqueado ? 'Bloqueado' : 'Con entregas'}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <form onSubmit={bloquear} className="px-4 py-4">
                        <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">Bloquear una fecha</h2>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[11rem_11rem_1fr_auto]">
                            <div>
                                <label htmlFor="fecha_inicio" className={LABEL}>
                                    Día
                                </label>
                                <input
                                    id="fecha_inicio"
                                    type="date"
                                    required
                                    min={hoy}
                                    value={data.fecha_inicio}
                                    onChange={(e) => {
                                        setData('fecha_inicio', e.target.value);
                                        clearErrors('fecha_inicio');
                                    }}
                                    className={INPUT}
                                />
                                {errors.fecha_inicio && <p className={ERROR}>{errors.fecha_inicio}</p>}
                            </div>
                            <div>
                                <label htmlFor="fecha_fin" className={LABEL}>
                                    Hasta <span className="font-normal text-slate-400">(si son varios)</span>
                                </label>
                                <input
                                    id="fecha_fin"
                                    type="date"
                                    min={data.fecha_inicio || hoy}
                                    value={data.fecha_fin}
                                    onChange={(e) => {
                                        setData('fecha_fin', e.target.value);
                                        clearErrors('fecha_fin');
                                    }}
                                    className={INPUT}
                                />
                                {errors.fecha_fin && <p className={ERROR}>{errors.fecha_fin}</p>}
                            </div>
                            <div>
                                <label htmlFor="motivo" className={LABEL}>
                                    Motivo <span className="font-normal text-slate-400">(lo verá quien haga el pedido)</span>
                                </label>
                                <input
                                    id="motivo"
                                    type="text"
                                    maxLength={150}
                                    placeholder="Feriado, inventario…"
                                    value={data.motivo}
                                    onChange={(e) => setData('motivo', e.target.value)}
                                    className={INPUT}
                                />
                                {errors.motivo && <p className={ERROR}>{errors.motivo}</p>}
                            </div>
                            <button
                                type="submit"
                                disabled={processing}
                                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700 disabled:opacity-60 lg:mt-5"
                            >
                                {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                                Bloquear
                            </button>
                        </div>
                    </form>
                </section>

                <section className={CARD}>
                    <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900 dark:border-white/[0.07] dark:text-slate-100">
                        Próximas fechas bloqueadas
                    </h2>
                    {fechas.length === 0 ? (
                        <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">No hay fechas bloqueadas.</p>
                    ) : (
                        <ul className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                            {fechas.map((b) => (
                                <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-3">
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                            {formatear(b.fecha_inicio)}
                                            {b.fecha_fin !== b.fecha_inicio && ` al ${formatear(b.fecha_fin)}`}
                                        </p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            {b.motivo || 'Sin motivo'}
                                            {b.usuario && ` · Bloqueado por ${b.usuario}`}
                                        </p>
                                        {b.proformas + b.ventas > 0 && (
                                            <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                                                Ya tenían entrega ese día:{' '}
                                                {[
                                                    b.proformas > 0 && plural(b.proformas, 'proforma pendiente', 'proformas pendientes'),
                                                    b.ventas > 0 && plural(b.ventas, 'venta', 'ventas'),
                                                ]
                                                    .filter(Boolean)
                                                    .join(' y ')}
                                                . No cambian solas.
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex shrink-0 flex-wrap justify-end gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setAviso(avisoSinEntregas(textoFechas(b.fecha_inicio, b.fecha_fin), b.motivo))}
                                            className={BOTON_AVISAR}
                                        >
                                            <BellRing className="h-3.5 w-3.5" />
                                            Avisar
                                        </button>
                                        <button
                                            type="button"
                                            disabled={ocupado}
                                            onClick={() =>
                                                router.delete(`${RUTA}/${b.id}`, {
                                                    ...opciones,
                                                    onSuccess: () => {
                                                        toast.success('Día liberado');
                                                        if (!incluyeDiaFijo(b, semana)) {
                                                            setAviso(avisoConEntregas(textoFechas(b.fecha_inicio, b.fecha_fin)));
                                                        }
                                                    },
                                                })
                                            }
                                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 transition hover:border-rose-300 hover:text-rose-700 disabled:opacity-60 dark:border-white/[0.1] dark:text-slate-300 dark:hover:text-rose-300"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                            Liberar
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
            {aviso && <AvisarDiasBloqueadosDialog aviso={aviso} destinatarios={destinatarios} onCerrar={() => setAviso(null)} />}
        </AppLayout>
    );
}
