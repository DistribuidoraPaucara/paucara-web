import AppLayout from '@/layouts/app-layout';
import { Head, Link, router, usePoll } from '@inertiajs/react';
import { Check, MessageCircle, Reply } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';

interface Respuesta {
    id: number;
    texto: string;
    recibido_en: string;
    telefono: string | null;
    nombre: string;
    cliente_id: number | null;
    aviso: { tipo: string; numero: string | null; venta_id: number | null } | null;
    atendido_en: string | null;
    atendido_por: string | null;
}

interface Props {
    todas: boolean;
    pendientes: number;
    respuestas: { data: Respuesta[]; prev_page_url: string | null; next_page_url: string | null };
}

const RUTA = '/whatsapp/respuestas';

const AVISO: Record<string, string> = {
    recibido: 'Pedido recibido',
    aceptado: 'Pedido aceptado',
    no_aceptado: 'Pedido no aceptado',
    en_camino: 'En camino',
    entregado: 'Entregado',
    rechazado: 'Rechazado en la entrega',
    no_encontrado: 'No lo encontramos',
};

const BOTON =
    'inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none';
const ENLACE = 'text-sky-700 hover:underline dark:text-sky-300';

const fecha = (iso: string) => new Date(iso).toLocaleString('es-BO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

export default function RespuestasWhatsapp({ todas, pendientes, respuestas }: Props) {
    const [ocupado, setOcupado] = useState<number | null>(null);
    usePoll(30000, { only: ['respuestas', 'pendientes'] });

    const atender = (id: number) =>
        router.post(
            `${RUTA}/${id}/atender`,
            {},
            {
                preserveScroll: true,
                onStart: () => setOcupado(id),
                onFinish: () => setOcupado(null),
                onError: () => toast.error('No se pudo guardar'),
            },
        );

    return (
        <AppLayout breadcrumbs={[{ title: 'Respuestas de WhatsApp', href: RUTA }]}>
            <Head title="Respuestas de WhatsApp" />
            <div className="p-3 md:p-4">
                <section className="rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]">
                    <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                            <MessageCircle className="h-4.5 w-4.5" />
                        </span>
                        <div className="mr-auto">
                            <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">Respuestas de WhatsApp</h1>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Lo que los clientes escriben al número de avisos. «Responder» abre tu propio WhatsApp.
                            </p>
                        </div>
                        <div className="flex gap-2" role="group" aria-label="Filtrar respuestas">
                            {[false, true].map((valor) => (
                                <button
                                    key={String(valor)}
                                    type="button"
                                    aria-pressed={todas === valor}
                                    onClick={() => router.get(RUTA, valor ? { todas: 1 } : {}, { preserveScroll: true })}
                                    className={`${BOTON} ${
                                        todas === valor
                                            ? 'border-emerald-600 bg-emerald-600 text-white'
                                            : 'border-slate-200 text-slate-700 hover:border-slate-400 dark:border-white/[0.1] dark:text-slate-300'
                                    }`}
                                >
                                    {valor ? 'Todas' : `Pendientes (${pendientes})`}
                                </button>
                            ))}
                        </div>
                    </div>

                    {respuestas.data.length === 0 && (
                        <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                            {todas ? 'Todavía no hay respuestas.' : 'No hay respuestas pendientes.'}
                        </p>
                    )}

                    <ul>
                        {respuestas.data.map((r) => (
                            <li key={r.id} className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 last:border-b-0 sm:flex-row sm:items-start sm:gap-4 dark:border-white/[0.07]">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                                        {r.cliente_id ? (
                                            <Link href={`/clientes/${r.cliente_id}`} className={`font-semibold ${ENLACE}`}>
                                                {r.nombre}
                                            </Link>
                                        ) : (
                                            <span className="font-semibold text-slate-900 dark:text-slate-100">{r.nombre}</span>
                                        )}
                                        <span className="text-xs text-slate-500 dark:text-slate-400">
                                            {r.telefono ? `+${r.telefono}` : 'Sin número visible'} · {fecha(r.recibido_en)}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-sm break-words whitespace-pre-wrap text-slate-800 dark:text-slate-200">{r.texto}</p>
                                    {r.aviso && (
                                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                            Último aviso: {AVISO[r.aviso.tipo] ?? r.aviso.tipo}{' '}
                                            {r.aviso.venta_id ? (
                                                <a href={`/ventas/${r.aviso.venta_id}`} target="_blank" rel="noreferrer" className={ENLACE}>
                                                    #{r.aviso.venta_id}
                                                </a>
                                            ) : (
                                                r.aviso.numero
                                            )}
                                        </p>
                                    )}
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                    {r.telefono && (
                                        <a
                                            href={`https://wa.me/${r.telefono}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className={`${BOTON} border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-400 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300`}
                                        >
                                            <Reply className="h-3.5 w-3.5" /> Responder
                                        </a>
                                    )}
                                    {r.atendido_en ? (
                                        <span className="text-xs text-slate-500 dark:text-slate-400">
                                            Atendido por {r.atendido_por ?? 'alguien'} · {fecha(r.atendido_en)}
                                        </span>
                                    ) : (
                                        <button
                                            type="button"
                                            disabled={ocupado === r.id}
                                            onClick={() => atender(r.id)}
                                            className={`${BOTON} border-slate-200 text-slate-700 hover:border-slate-400 dark:border-white/[0.1] dark:text-slate-300`}
                                        >
                                            <Check className="h-3.5 w-3.5" /> Atendido
                                        </button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>

                    {(respuestas.prev_page_url || respuestas.next_page_url) && (
                        <div className="flex justify-between border-t border-slate-200 px-4 py-3 text-sm dark:border-white/[0.07]">
                            {respuestas.prev_page_url ? <Link href={respuestas.prev_page_url} className={ENLACE}>Más recientes</Link> : <span />}
                            {respuestas.next_page_url && <Link href={respuestas.next_page_url} className={ENLACE}>Más antiguas</Link>}
                        </div>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}
