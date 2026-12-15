import AppLayout from '@/layouts/app-layout';
import { Button } from '@/presentation/components/ui/button';
import { type BreadcrumbItem } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    Boxes,
    CalendarClock,
    CalendarDays,
    CheckCircle2,
    Factory,
    HandCoins,
    PackageSearch,
    PartyPopper,
    Phone,
    Plus,
    RefreshCw,
    ShoppingCart,
    Truck,
    Users,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';

// ─── Tipos ─────────────────────────────────────────────────────────────

type TipoPrestamo = 'cliente' | 'evento' | 'proveedor';

interface PrestamoFecha {
    id: number;
    tipo: TipoPrestamo;
    nombre: string;
    telefono: string | null;
    estado: string;
    fecha: string;
    dias: number; // < 0 vencido hace |dias| días; >= 0 faltan dias días
    garantia: number;
    items: { nombre: string; cantidad: number }[];
    url: string;
}

interface Props {
    resumen: {
        clientes_activos: number;
        eventos_activos: number;
        proveedores_activos: number;
        garantias: number;
        vencidos: number;
        proximos: number;
    };
    distribucion: {
        disponible: number;
        sin_liquido: number;
        en_clientes: number;
        en_eventos: number;
        debo_proveedores: number;
        danadas: number;
    };
    por_prestable: {
        id: number;
        nombre: string;
        tipo: string | null;
        disponible: number;
        sin_liquido: number;
        en_clientes: number;
        en_eventos: number;
        debo_proveedores: number;
        danadas: number;
    }[];
    vencidos: PrestamoFecha[];
    proximos: PrestamoFecha[];
    dias_alerta: number;
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Préstamos', href: '/prestamos' },
    { title: 'Dashboard', href: '/prestamos/dashboard' },
];

const n = (v: number) => Number(v).toLocaleString('es-BO');
const bs = (v: number) => `Bs ${Number(v).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fechaCorta = (f: string) => {
    const [y, m, d] = f.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('es-BO', { day: 'numeric', month: 'short' });
};

const TIPO_INFO: Record<TipoPrestamo, { label: string; icono: React.ElementType; chip: string }> = {
    cliente: { label: 'Cliente', icono: Users, chip: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' },
    evento: { label: 'Evento', icono: PartyPopper, chip: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
    proveedor: { label: 'Proveedor', icono: Factory, chip: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
};

// Segmentos de la barra de distribución (mismo orden en la leyenda)
const SEGMENTOS: { clave: keyof Props['distribucion']; label: string; color: string; ayuda: string }[] = [
    { clave: 'disponible', label: 'Disponible', color: 'bg-emerald-500', ayuda: 'En almacén, listo para prestar o vender' },
    { clave: 'en_clientes', label: 'En clientes', color: 'bg-blue-500', ayuda: 'Prestado a clientes, por recuperar' },
    { clave: 'en_eventos', label: 'En eventos', color: 'bg-violet-500', ayuda: 'Prestado a eventos, por recuperar' },
    { clave: 'sin_liquido', label: 'Sin líquido', color: 'bg-sky-300', ayuda: 'Envases vacíos en almacén' },
    { clave: 'debo_proveedores', label: 'Debo a proveedores', color: 'bg-amber-500', ayuda: 'Recibido de proveedores, por devolver' },
    { clave: 'danadas', label: 'Dañadas', color: 'bg-red-500', ayuda: 'Dañadas en devoluciones' },
];

// ─── Componentes ───────────────────────────────────────────────────────

function Kpi({
    titulo,
    valor,
    detalle,
    icono: Icono,
    tono,
    href,
    alerta,
}: {
    titulo: string;
    valor: string;
    detalle?: React.ReactNode;
    icono: React.ElementType;
    tono: string;
    href?: string;
    alerta?: boolean;
}) {
    const cuerpo = (
        <div
            className={`flex h-full items-start gap-3 rounded-xl border bg-white p-3.5 transition dark:bg-slate-900 ${
                alerta ? 'border-red-300 ring-1 ring-red-200 dark:border-red-500/40 dark:ring-red-500/20' : 'border-slate-200 dark:border-slate-800'
            } ${href ? 'hover:border-slate-300 hover:shadow-sm dark:hover:border-slate-700' : ''}`}
        >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tono}`}>
                <Icono className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
                <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">{titulo}</p>
                <p className="text-2xl leading-tight font-bold text-slate-900 tabular-nums dark:text-white">{valor}</p>
                {detalle && <div className="truncate text-xs text-slate-500 dark:text-slate-400">{detalle}</div>}
            </div>
        </div>
    );
    return href ? (
        <Link href={href} className="block">
            {cuerpo}
        </Link>
    ) : (
        cuerpo
    );
}

function FilaPrestamo({ p, vencido }: { p: PrestamoFecha; vencido: boolean }) {
    const info = TIPO_INFO[p.tipo];
    const Icono = info.icono;
    const dias = Math.abs(p.dias);
    const etiqueta = vencido ? `Hace ${dias} ${dias === 1 ? 'día' : 'días'}` : p.dias === 0 ? 'Hoy' : p.dias === 1 ? 'Mañana' : `En ${p.dias} días`;
    const tonoDias = vencido
        ? dias > 30
            ? 'bg-red-600 text-white'
            : 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'
        : p.dias <= 1
          ? 'bg-amber-500 text-white'
          : 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';

    return (
        <li>
            <Link
                href={p.url}
                className="group flex items-start gap-3 rounded-lg px-2 py-2.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
            >
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${info.chip}`} title={info.label}>
                    <Icono className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{p.nombre}</p>
                        <span className="shrink-0 text-[11px] text-slate-400">#{p.id}</span>
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {p.items.length > 0 ? p.items.map((i) => `${n(i.cantidad)} ${i.nombre}`).join(' · ') : 'Sin detalle'}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                            <CalendarDays className="h-3 w-3" /> {fechaCorta(p.fecha)}
                        </span>
                        {p.telefono && (
                            <span className="inline-flex items-center gap-1">
                                <Phone className="h-3 w-3" /> {p.telefono}
                            </span>
                        )}
                        {p.garantia > 0 && <span>Garantía {bs(p.garantia)}</span>}
                    </div>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${tonoDias}`}>{etiqueta}</span>
            </Link>
        </li>
    );
}

function ListaFechas({
    titulo,
    icono: Icono,
    tono,
    items,
    total,
    vacio,
    vencido,
}: {
    titulo: string;
    icono: React.ElementType;
    tono: string;
    items: PrestamoFecha[];
    total: number;
    vacio: string;
    vencido: boolean;
}) {
    return (
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <header className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                    <Icono className={`h-4 w-4 ${tono}`} />
                    {titulo}
                </h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                    {total}
                </span>
            </header>
            <div className="flex-1 p-2">
                {items.length === 0 ? (
                    <div className="flex flex-col items-center gap-1.5 py-8 text-sm text-slate-500">
                        <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                        {vacio}
                    </div>
                ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                        {items.map((p) => (
                            <FilaPrestamo key={`${p.tipo}-${p.id}`} p={p} vencido={vencido} />
                        ))}
                    </ul>
                )}
            </div>
            {total > items.length && (
                <Link
                    href="/prestamos/alertas"
                    className="flex items-center justify-center gap-1 border-t border-slate-100 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:border-slate-800 dark:text-blue-400 dark:hover:bg-blue-500/10"
                >
                    Ver los {total} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
            )}
        </section>
    );
}

// ─── Página ────────────────────────────────────────────────────────────

export default function DashboardPrestamos({ resumen, distribucion, por_prestable, vencidos, proximos, dias_alerta }: Props) {
    const [cargando, setCargando] = useState(false);

    const actualizar = () => {
        setCargando(true);
        router.reload({ onFinish: () => setCargando(false) });
    };

    const totalUnidades = SEGMENTOS.reduce((s, seg) => s + (distribucion[seg.clave] ?? 0), 0);
    const fuera = distribucion.en_clientes + distribucion.en_eventos;
    const pctFuera = totalUnidades > 0 ? Math.round((fuera * 100) / totalUnidades) : 0;

    const ACCESOS = [
        { href: '/prestamos/clientes', label: 'Clientes', icono: Users, tono: 'text-blue-600 dark:text-blue-400' },
        { href: '/prestamos/eventos', label: 'Eventos', icono: PartyPopper, tono: 'text-violet-600 dark:text-violet-400' },
        { href: '/prestamos/proveedores', label: 'Proveedores', icono: ShoppingCart, tono: 'text-amber-600 dark:text-amber-400' },
        { href: '/prestamos/stock', label: 'Stock', icono: Boxes, tono: 'text-emerald-600 dark:text-emerald-400' },
        { href: '/prestamos/calendario', label: 'Calendario', icono: CalendarDays, tono: 'text-sky-600 dark:text-sky-400' },
        { href: '/prestamos/prestables', label: 'Prestables', icono: PackageSearch, tono: 'text-slate-600 dark:text-slate-300' },
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Dashboard de préstamos" />

            <div className="mx-auto w-full max-w-7xl space-y-4 p-4">
                {/* Encabezado */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
                            <HandCoins className="h-5 w-5" />
                        </span>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Préstamos</h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Envases y canastillas con clientes, eventos y proveedores</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={actualizar} disabled={cargando}>
                            <RefreshCw className={`mr-1 h-4 w-4 ${cargando ? 'animate-spin' : ''}`} /> Actualizar
                        </Button>
                        <Button size="sm" asChild className="bg-blue-600 hover:bg-blue-700">
                            <Link href="/prestamos/clientes/crear">
                                <Plus className="mr-1 h-4 w-4" /> Nuevo préstamo
                            </Link>
                        </Button>
                    </div>
                </div>

                {/* Accesos rápidos */}
                <nav className="flex flex-wrap gap-1.5">
                    {ACCESOS.map((a) => (
                        <Link
                            key={a.href}
                            href={a.href}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <a.icono className={`h-4 w-4 ${a.tono}`} />
                            {a.label}
                        </Link>
                    ))}
                </nav>

                {/* KPIs */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Kpi
                        titulo="Fuera del almacén"
                        valor={n(fuera)}
                        detalle={`${resumen.clientes_activos} préstamos a clientes${resumen.eventos_activos ? ` · ${resumen.eventos_activos} eventos` : ''}`}
                        icono={Users}
                        tono="bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"
                        href="/prestamos/clientes"
                    />
                    <Kpi
                        titulo="Vencidos"
                        valor={n(resumen.vencidos)}
                        detalle={resumen.vencidos > 0 ? 'Por cobrar devolución' : 'Todo al día'}
                        icono={AlertTriangle}
                        tono={
                            resumen.vencidos > 0
                                ? 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300'
                                : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300'
                        }
                        href="/prestamos/alertas"
                        alerta={resumen.vencidos > 0}
                    />
                    <Kpi
                        titulo={`Vencen en ${dias_alerta} días`}
                        valor={n(resumen.proximos)}
                        detalle="Para avisar al cliente"
                        icono={CalendarClock}
                        tono="bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300"
                        href="/prestamos/calendario"
                    />
                    <Kpi
                        titulo="Debo a proveedores"
                        valor={n(distribucion.debo_proveedores)}
                        detalle={
                            resumen.garantias > 0
                                ? `Garantías en custodia ${bs(resumen.garantias)}`
                                : `${resumen.proveedores_activos} préstamos de proveedores`
                        }
                        icono={Truck}
                        tono="bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"
                        href="/prestamos/proveedores"
                    />
                </div>

                {/* Bento: distribución + listas */}
                <div className="grid gap-4 lg:grid-cols-5">
                    {/* Distribución */}
                    <section className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-3 flex items-baseline justify-between gap-2">
                            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                                <Boxes className="h-4 w-4 text-emerald-500" /> Dónde están los envases
                            </h2>
                            <span className="text-xs text-slate-500">
                                {n(totalUnidades)} unidades · <b className="text-blue-600 dark:text-blue-400">{pctFuera}%</b> fuera
                            </span>
                        </div>

                        {totalUnidades === 0 ? (
                            <p className="py-6 text-center text-sm text-slate-500">Sin stock de prestables registrado.</p>
                        ) : (
                            <>
                                {/* Barra apilada */}
                                <div className="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                    {SEGMENTOS.map((s) => {
                                        const v = distribucion[s.clave] ?? 0;
                                        if (v <= 0) return null;
                                        return (
                                            <div
                                                key={s.clave}
                                                className={`${s.color} h-full`}
                                                style={{ width: `${Math.max(0.8, (v * 100) / totalUnidades)}%` }}
                                                title={`${s.label}: ${n(v)}`}
                                            />
                                        );
                                    })}
                                </div>
                                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
                                    {SEGMENTOS.map((s) => {
                                        const v = distribucion[s.clave] ?? 0;
                                        return (
                                            <div
                                                key={s.clave}
                                                className={`flex items-center gap-2 text-xs ${v === 0 ? 'opacity-50' : ''}`}
                                                title={s.ayuda}
                                            >
                                                <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${s.color}`} />
                                                <span className="truncate text-slate-600 dark:text-slate-300">{s.label}</span>
                                                <span className="ml-auto font-semibold text-slate-800 tabular-nums dark:text-slate-100">{n(v)}</span>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Por prestable */}
                                {por_prestable.length > 0 && (
                                    <div className="mt-4 overflow-x-auto">
                                        <table className="w-full min-w-[480px] text-sm">
                                            <thead>
                                                <tr className="border-b border-slate-100 text-left text-[11px] tracking-wide text-slate-500 uppercase dark:border-slate-800">
                                                    <th className="py-1.5 font-medium">Prestable</th>
                                                    <th className="py-1.5 text-right font-medium">Disponible</th>
                                                    <th className="py-1.5 text-right font-medium">En clientes</th>
                                                    <th className="py-1.5 text-right font-medium">En eventos</th>
                                                    <th className="py-1.5 text-right font-medium">Debo</th>
                                                    <th className="w-28 py-1.5 pl-3 font-medium">Fuera</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800">
                                                {por_prestable.map((p) => {
                                                    const total = p.disponible + p.en_clientes + p.en_eventos;
                                                    const pct = total > 0 ? Math.round(((p.en_clientes + p.en_eventos) * 100) / total) : 0;
                                                    return (
                                                        <tr key={p.id}>
                                                            <td className="py-1.5">
                                                                <Link
                                                                    href={`/prestamos/prestables/${p.id}`}
                                                                    className="font-medium text-slate-800 hover:text-blue-600 hover:underline dark:text-slate-100"
                                                                >
                                                                    {p.nombre}
                                                                </Link>
                                                            </td>
                                                            <td className="py-1.5 text-right text-emerald-600 dark:text-emerald-400">
                                                                {n(p.disponible)}
                                                            </td>
                                                            <td className="py-1.5 text-right text-blue-600 dark:text-blue-400">
                                                                {p.en_clientes ? n(p.en_clientes) : '—'}
                                                            </td>
                                                            <td className="py-1.5 text-right text-violet-600 dark:text-violet-400">
                                                                {p.en_eventos ? n(p.en_eventos) : '—'}
                                                            </td>
                                                            <td className="py-1.5 text-right text-amber-600 dark:text-amber-400">
                                                                {p.debo_proveedores ? n(p.debo_proveedores) : '—'}
                                                            </td>
                                                            <td className="py-1.5 pl-3">
                                                                <div className="flex items-center gap-1.5">
                                                                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                                        <div
                                                                            className="h-full rounded-full bg-blue-500"
                                                                            style={{ width: `${pct}%` }}
                                                                        />
                                                                    </div>
                                                                    <span className="w-8 text-right text-[11px] text-slate-500">{pct}%</span>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </>
                        )}
                    </section>

                    {/* Listas de seguimiento */}
                    <div className="grid gap-4 lg:col-span-2">
                        <ListaFechas
                            titulo="Devoluciones vencidas"
                            icono={AlertTriangle}
                            tono="text-red-500"
                            items={vencidos}
                            total={resumen.vencidos}
                            vacio="No hay devoluciones vencidas"
                            vencido
                        />
                        <ListaFechas
                            titulo={`Vencen en los próximos ${dias_alerta} días`}
                            icono={CalendarClock}
                            tono="text-amber-500"
                            items={proximos}
                            total={resumen.proximos}
                            vacio="Nada por vencer esta semana"
                            vencido={false}
                        />
                    </div>
                </div>

                {resumen.garantias > 0 && (
                    <p className="flex items-center gap-1.5 text-xs text-slate-500">
                        <Wallet className="h-3.5 w-3.5" /> Garantías cobradas en préstamos pendientes: <b>{bs(resumen.garantias)}</b> (se devuelven al
                        recuperar los envases)
                    </p>
                )}
            </div>
        </AppLayout>
    );
}
