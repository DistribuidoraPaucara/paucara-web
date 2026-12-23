import AppLayout from '@/layouts/app-layout';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, usePage } from '@inertiajs/react';
import { AlertTriangle, ChevronDown, ChevronRight, Search, Smartphone, Wifi } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';

interface Dia {
    fecha: string;
    movil: number;
    wifi: number;
}

interface Telefono {
    dispositivo_id: string;
    usuario: { id: number; name: string; roles: string[] } | null;
    modelo: string | null;
    app_version: string | null;
    movil_confiable: boolean;
    reportado_at: string | null;
    hoy: number;
    promedio: number;
    pico: number;
    dias_con_uso: number;
    total_movil: number;
    total_wifi: number;
    recomendado_mb: number;
    dias: Dia[];
}

interface PageProps extends InertiaPageProps {
    telefonos: Telefono[];
    dias: number;
    hoy: string;
}

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';

/** Igual que en la app: 1 MB = 1.000.000 bytes */
const megas = (bytes: number) => {
    const mb = bytes / 1_000_000;
    const fmt = (v: number, d: number) => v.toLocaleString('es-BO', { minimumFractionDigits: d, maximumFractionDigits: d });
    if (mb >= 1000) return `${fmt(mb / 1000, 2)} GB`;
    return `${fmt(mb, mb >= 100 ? 0 : 1)} MB`;
};

const HORAS_SIN_ENVIO = 24;

const haceCuanto = (iso: string | null) => {
    if (!iso) return { texto: 'Nunca', atrasado: true };
    const horas = (Date.now() - new Date(iso).getTime()) / 3_600_000;
    const texto =
        horas < 1 ? 'Hace menos de 1 h' : horas < 24 ? `Hace ${Math.floor(horas)} h` : `Hace ${Math.floor(horas / 24)} d`;
    return { texto, atrasado: horas > HORAS_SIN_ENVIO };
};

const diaCorto = (iso: string) => {
    const [a, m, d] = iso.split('-').map(Number);
    return new Date(a, m - 1, d).toLocaleDateString('es-BO', { weekday: 'short', day: '2-digit', month: '2-digit' });
};

export default function ConsumoDatosIndex() {
    const { telefonos, dias } = usePage<PageProps>().props;
    const [busqueda, setBusqueda] = useState('');
    const [abierto, setAbierto] = useState<string | null>(null);

    const filtrados = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        if (!q) return telefonos;
        return telefonos.filter((t) =>
            [t.usuario?.name, t.modelo, ...(t.usuario?.roles ?? [])].some((v) => v?.toLowerCase().includes(q)),
        );
    }, [telefonos, busqueda]);

    const kpis = [
        {
            label: 'Megas por día para todos',
            valor: `${telefonos.reduce((s, t) => s + t.recomendado_mb, 0).toLocaleString('es-BO')} MB`,
            sub: 'Suma de lo recomendado por teléfono',
            color: 'text-indigo-600 dark:text-indigo-300',
            borde: 'border-t-indigo-500',
        },
        {
            label: 'Consumo de hoy',
            valor: megas(telefonos.reduce((s, t) => s + t.hoy, 0)),
            sub: 'Móvil + WiFi, hasta el último envío',
            color: 'text-sky-600 dark:text-sky-300',
            borde: 'border-t-sky-500',
        },
        {
            label: 'Teléfonos',
            valor: String(telefonos.length),
            sub: `${telefonos.filter((t) => haceCuanto(t.reportado_at).atrasado).length} sin enviar en 24 h`,
            color: 'text-slate-900 dark:text-slate-100',
            borde: 'border-t-slate-400',
        },
    ];

    return (
        <AppLayout breadcrumbs={[{ title: 'Consumo de datos', href: '/consumo-datos' }]}>
            <Head title="Consumo de datos" />
            <div className="flex flex-col gap-3 p-3 md:p-4">
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                                <Wifi className="h-4.5 w-4.5" />
                            </span>
                            <div>
                                <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">Consumo de datos</h1>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Megas que usa la app en cada teléfono Android, últimos {dias} días. Cada teléfono envía su consumo al abrir la
                                    app.
                                </p>
                            </div>
                        </div>
                        <div className="relative w-full sm:w-64">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                placeholder="Buscar usuario, rol o modelo…"
                                className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-2.5 pl-8 text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-white/10"
                            />
                        </div>
                    </div>
                    <dl className="grid grid-cols-1 gap-px bg-slate-200 sm:grid-cols-3 dark:bg-white/[0.07]">
                        {kpis.map((k) => (
                            <div key={k.label} className={`border-t-2 bg-white px-4 py-3 dark:bg-[#10151c] ${k.borde}`}>
                                <dt className={EYEBROW}>{k.label}</dt>
                                <dd className={`mt-1 text-xl font-semibold ${NUM} ${k.color}`}>{k.valor}</dd>
                                <dd className="text-[11px] text-slate-500 dark:text-slate-400">{k.sub}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                <section className={`${CARD} overflow-x-auto`}>
                    <table className="w-full text-sm">
                        <thead className="border-b border-slate-200 text-left dark:border-white/[0.07]">
                            <tr>
                                <th className={TH}>Usuario / teléfono</th>
                                <th className={`${TH} text-right`}>Recomendado / día</th>
                                <th className={`${TH} text-right`}>Hoy</th>
                                <th className={`${TH} text-right`}>Promedio</th>
                                <th className={`${TH} text-right`}>Pico</th>
                                <th className={`${TH} text-right`}>Por datos móviles</th>
                                <th className={TH}>Último envío</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtrados.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="px-3 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                                        {telefonos.length === 0
                                            ? 'Todavía ningún teléfono envió su consumo. Aparecen al abrir la app actualizada.'
                                            : 'Ningún teléfono coincide con la búsqueda.'}
                                    </td>
                                </tr>
                            )}
                            {filtrados.map((t) => {
                                const envio = haceCuanto(t.reportado_at);
                                const total = t.total_movil + t.total_wifi;
                                const pctMovil = total > 0 ? Math.round((t.total_movil / total) * 100) : 0;
                                const esAbierto = abierto === t.dispositivo_id;
                                return (
                                    <Fragment key={t.dispositivo_id}>
                                        <tr
                                            onClick={() => setAbierto(esAbierto ? null : t.dispositivo_id)}
                                            className="cursor-pointer border-b border-slate-100 transition hover:bg-slate-50 dark:border-white/[0.05] dark:hover:bg-white/[0.03]"
                                        >
                                            <td className="px-3 py-2.5">
                                                <div className="flex items-center gap-2">
                                                    {esAbierto ? (
                                                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                                                    ) : (
                                                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                                    )}
                                                    <div className="min-w-0">
                                                        <div className="font-medium text-slate-900 dark:text-slate-100">
                                                            {t.usuario?.name ?? 'Sin usuario'}
                                                            {t.usuario?.roles.length ? (
                                                                <span className="ml-2 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                                                    {t.usuario.roles.join(', ')}
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                        <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                            <Smartphone className="h-3 w-3" />
                                                            {t.modelo ?? 'Modelo desconocido'}
                                                            {t.app_version && <span>· v{t.app_version}</span>}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5 text-right">
                                                {t.recomendado_mb > 0 ? (
                                                    <span className={`text-base font-semibold text-indigo-600 dark:text-indigo-300 ${NUM}`}>
                                                        {t.recomendado_mb.toLocaleString('es-BO')} MB
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-slate-400">Sin uso aún</span>
                                                )}
                                            </td>
                                            <td className={`px-3 py-2.5 text-right text-sky-700 dark:text-sky-300 ${NUM}`}>{megas(t.hoy)}</td>
                                            <td className={`px-3 py-2.5 text-right text-slate-700 dark:text-slate-300 ${NUM}`}>{megas(t.promedio)}</td>
                                            <td className={`px-3 py-2.5 text-right text-slate-700 dark:text-slate-300 ${NUM}`}>{megas(t.pico)}</td>
                                            <td className="px-3 py-2.5 text-right">
                                                <span className={`text-amber-700 dark:text-amber-300 ${NUM}`}>{pctMovil}%</span>
                                                {!t.movil_confiable && (
                                                    <span title="Android anterior a la versión 10: los datos móviles pueden venir incompletos">
                                                        <AlertTriangle className="ml-1 inline h-3.5 w-3.5 text-amber-500" />
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <span
                                                    className={`text-xs ${envio.atrasado ? 'font-medium text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}
                                                >
                                                    {envio.texto}
                                                </span>
                                            </td>
                                        </tr>
                                        {esAbierto && (
                                            <tr className="border-b border-slate-100 bg-slate-50/60 dark:border-white/[0.05] dark:bg-white/[0.02]">
                                                <td colSpan={7} className="px-4 py-3">
                                                    <DetalleDias dias={t.dias} />
                                                </td>
                                            </tr>
                                        )}
                                    </Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </section>

                <p className="px-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Recomendado = el día de mayor consumo (o hoy, si ya lo superó) más un 20%, redondeado de 10 en 10 MB. Suma móvil y WiFi: es lo
                    que gastaría el teléfono un día entero sin WiFi. Android mide por teléfono; si dos personas comparten uno, el consumo figura a
                    nombre de quien tenía la sesión en el último envío. En iPhone no hay medición.
                </p>
            </div>
        </AppLayout>
    );
}

function DetalleDias({ dias }: { dias: Dia[] }) {
    const max = Math.max(1, ...dias.map((d) => d.movil + d.wifi));
    // Del más antiguo al más reciente, para leer de izquierda a derecha
    const orden = [...dias].reverse();
    return (
        <div>
            <div className="mb-2 flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Datos móviles
                </span>
                <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> WiFi
                </span>
            </div>
            <div className="flex h-32 items-end gap-[3px]">
                {orden.map((d) => {
                    const total = d.movil + d.wifi;
                    return (
                        <div
                            key={d.fecha}
                            className="group relative flex h-full flex-1 flex-col justify-end"
                            title={`${diaCorto(d.fecha)}: ${megas(total)} (móvil ${megas(d.movil)}, WiFi ${megas(d.wifi)})`}
                        >
                            <div className="w-full rounded-t-sm bg-sky-500" style={{ height: `${(d.wifi / max) * 100}%` }} />
                            <div className="w-full bg-amber-500" style={{ height: `${(d.movil / max) * 100}%` }} />
                            {total === 0 && <div className="h-px w-full bg-slate-300 dark:bg-white/10" />}
                        </div>
                    );
                })}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                <span>{diaCorto(orden[0].fecha)}</span>
                <span>Hoy</span>
            </div>
        </div>
    );
}
