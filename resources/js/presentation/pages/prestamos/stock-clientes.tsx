/**
 * Page: prestamos/stock-clientes
 *
 * Dónde están las canastillas y los embases: en almacén (con / sin líquido), prestados a
 * clientes y eventos, debidos al proveedor y dañados. Cada canastilla se muestra con su embase.
 */

import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { BarChart3, Boxes, Download, Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';

interface StockItem {
    id: number;
    prestable_id: number;
    prestable_nombre: string;
    prestable_codigo: string;
    prestable_tipo: string;
    prestable_relacionado_id?: number | null;
    embase_asociado_id?: number | null;
    almacen_nombre: string;
    cantidad_disponible: number;
    cantidad_sin_liquido: number;
    cantidad_cliente_deudor: number;
    cantidad_cliente_devuelto: number;
    cantidad_cliente_dañada: number;
    cantidad_cliente_total: number;
    cantidad_evento_deudor: number;
    cantidad_evento_dañada: number;
    cantidad_proveedor_acreedor: number;
    cantidad_proveedor_dañada: number;
    cantidad_con_liquido: number;
    cantidad_total: number;
    almacenes_prestables_id: number;
}

interface ResumenTipo {
    disponible: number;
    deudor: number;
    dañada: number;
    total: number;
}

interface StockPageProps {
    items: StockItem[];
    resumen: {
        clientes: { total: ResumenTipo; canastillas: ResumenTipo; embases: ResumenTipo };
        eventos: { total: ResumenTipo; canastillas: ResumenTipo; embases: ResumenTipo };
    };
    resumenFuera: { canastillas: { prestado: number; dañada: number; total: number }; embases: { prestado: number; dañada: number; total: number } };
    almacenes: Array<{ id: number; nombre: string }>;
}

interface SyncResult {
    canastilla: { prestable_id: number; prestable_nombre: string; tipo: string; cantidad_total_stock: number; registros_actualizados: number };
    embase: {
        prestable_id: number;
        prestable_nombre: string;
        tipo: string;
        cantidad_total_stock: number;
        registros_actualizados: number;
        capacidad_canastilla: number;
        formula: string;
    } | null;
    mensaje: string;
}

/** Un grupo = una canastilla con sus embases en el mismo almacén, o un embase suelto */
interface Grupo {
    clave: string;
    principal: StockItem;
    embases: StockItem[];
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Préstamos', href: '/prestamos/stock/clientes' },
    { title: 'Stock de préstamos', href: '/prestamos/stock/clientes' },
];

// ── Estilo ───────────────────────────────────────────────────────────────────
const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const LABEL = 'mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400';
const CAMPO =
    'h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400';
const BTN_SEC =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const BTN_PRI =
    'inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-[13px] font-medium text-white transition hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600';
const ICON_BTN =
    'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-300';
const SEP = 'border-l border-slate-200 dark:border-slate-700/70';

const n = (v: number) => Number(v || 0).toLocaleString('es-BO');

/**
 * Envases propios de un registro: en almacén (llenos + vacíos) + en clientes y eventos (prestados y dañados).
 * Lo del proveedor no cuenta: "le debemos" es solo referencia y sus dañados ya se le entregaron.
 */
const sumaFila = (i: StockItem) =>
    i.cantidad_sin_liquido +
    i.cantidad_disponible +
    i.cantidad_cliente_deudor +
    i.cantidad_cliente_dañada +
    i.cantidad_evento_deudor +
    i.cantidad_evento_dañada;

const danados = (i: StockItem) => i.cantidad_cliente_dañada + i.cantidad_evento_dañada + i.cantidad_proveedor_dañada;

const esEmbase = (i: StockItem) => i.prestable_tipo === 'EMBASES' || i.prestable_tipo === 'EMBASE';

/** Agrupa cada canastilla con sus embases del mismo almacén. Un embase cuya canastilla no está, queda suelto. */
function agrupar(items: StockItem[]): Grupo[] {
    const usados = new Set<StockItem>();
    const grupos: Grupo[] = [];
    items
        .filter((i) => !esEmbase(i))
        .forEach((c) => {
            const embases = items.filter(
                (e) =>
                    esEmbase(e) &&
                    !usados.has(e) &&
                    e.almacen_nombre === c.almacen_nombre &&
                    (e.prestable_relacionado_id === c.prestable_id || c.embase_asociado_id === e.prestable_id),
            );
            embases.forEach((e) => usados.add(e));
            grupos.push({ clave: `${c.prestable_id}_${c.almacen_nombre}`, principal: c, embases });
        });
    items
        .filter((e) => esEmbase(e) && !usados.has(e))
        .forEach((e) => grupos.push({ clave: `${e.prestable_id}_${e.almacen_nombre}`, principal: e, embases: [] }));
    return grupos;
}

const csvCelda = (v: string | number) => {
    const s = String(v ?? '');
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

type Orden = 'nombre' | 'disponible' | 'prestamo';

export default function StockClientesPage({ items, almacenes }: StockPageProps) {
    const [busqueda, setBusqueda] = useState('');
    const [almacen, setAlmacen] = useState('');
    const [tipo, setTipo] = useState<'' | 'CANASTILLA' | 'EMBASES'>('');
    const [orden, setOrden] = useState<Orden>('nombre');
    const [soloDanados, setSoloDanados] = useState(false);

    const [stockTotalLoading, setStockTotalLoading] = useState<number | null>(null);
    const [stockTotalError, setStockTotalError] = useState<string | null>(null);
    const [stockTotalResult, setStockTotalResult] = useState<{ prestable_id: number; prestable_nombre: string; cantidad_total_stock: number } | null>(
        null,
    );
    const [syncLoading, setSyncLoading] = useState(false);
    const [confirmandoSync, setConfirmandoSync] = useState(false);
    const [syncError, setSyncError] = useState<string | null>(null);
    const [syncResult, setSyncResult] = useState<SyncResult | null>(null);

    const grupos = useMemo(() => agrupar(items), [items]);

    // Filtros sobre grupos completos: si coincide la canastilla o su embase, se ve el grupo entero
    const gruposFiltrados = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        const coincide = (i: StockItem) => !q || i.prestable_nombre.toLowerCase().includes(q) || (i.prestable_codigo || '').toLowerCase().includes(q);
        const prestamo = (g: Grupo) => g.principal.cantidad_cliente_deudor + g.principal.cantidad_evento_deudor;

        return grupos
            .filter((g) => {
                if (almacen && g.principal.almacen_nombre !== almacen) return false;
                const filas = [g.principal, ...g.embases];
                if (tipo === 'EMBASES' && !filas.some(esEmbase)) return false;
                if (tipo === 'CANASTILLA' && esEmbase(g.principal)) return false;
                if (soloDanados && !filas.some((f) => danados(f) > 0)) return false;
                return filas.some(coincide);
            })
            .map((g) => (tipo === 'EMBASES' && !esEmbase(g.principal) ? { ...g, soloEmbases: true } : g))
            .sort((a, b) => {
                if (orden === 'disponible') return b.principal.cantidad_disponible - a.principal.cantidad_disponible;
                if (orden === 'prestamo') return prestamo(b) - prestamo(a);
                return (
                    a.principal.almacen_nombre.localeCompare(b.principal.almacen_nombre) ||
                    a.principal.prestable_nombre.localeCompare(b.principal.prestable_nombre)
                );
            }) as Array<Grupo & { soloEmbases?: boolean }>;
    }, [grupos, busqueda, almacen, tipo, orden, soloDanados]);

    const filasVisibles = useMemo(() => gruposFiltrados.flatMap((g) => (g.soloEmbases ? g.embases : [g.principal, ...g.embases])), [gruposFiltrados]);

    // Indicadores de lo visible
    const totales = filasVisibles.reduce(
        (acc, i) => ({
            disponible: acc.disponible + i.cantidad_disponible,
            clientes: acc.clientes + i.cantidad_cliente_deudor,
            eventos: acc.eventos + i.cantidad_evento_deudor,
            proveedor: acc.proveedor + i.cantidad_proveedor_acreedor,
            danados: acc.danados + danados(i),
        }),
        { disponible: 0, clientes: 0, eventos: 0, proveedor: 0, danados: 0 },
    );

    // Totales por tipo de todo el stock (sin filtros), con la misma suma que las filas
    const porTipo = (['CANASTILLA', 'EMBASES'] as const).map((t) => {
        const filas = items.filter((i) => (t === 'EMBASES' ? esEmbase(i) : !esEmbase(i)));
        return {
            tipo: t,
            disponible: filas.reduce((s, i) => s + i.cantidad_disponible, 0),
            sinLiquido: filas.reduce((s, i) => s + i.cantidad_sin_liquido, 0),
            clientes: filas.reduce((s, i) => s + i.cantidad_cliente_deudor, 0),
            eventos: filas.reduce((s, i) => s + i.cantidad_evento_deudor, 0),
            proveedor: filas.reduce((s, i) => s + i.cantidad_proveedor_acreedor, 0),
            danados: filas.reduce((s, i) => s + danados(i), 0),
            total: filas.reduce((s, i) => s + sumaFila(i), 0),
        };
    });

    const hayFiltros = !!busqueda || !!almacen || !!tipo || soloDanados;
    const limpiar = () => {
        setBusqueda('');
        setAlmacen('');
        setTipo('');
        setSoloDanados(false);
    };

    const exportarCsv = () => {
        const cabecera = [
            'Código',
            'Nombre',
            'Tipo',
            'Almacén',
            'Disponible',
            'Con líquido',
            'Sin líquido',
            'Prestado clientes',
            'Dañado clientes',
            'Devuelto clientes',
            'Prestado eventos',
            'Dañado eventos',
            'Debido a proveedor',
            'Dañado proveedor',
            'Total',
        ];
        const filas = filasVisibles.map((i) => [
            i.prestable_codigo,
            i.prestable_nombre,
            esEmbase(i) ? 'Embase' : 'Canastilla',
            i.almacen_nombre,
            i.cantidad_disponible,
            i.cantidad_con_liquido,
            i.cantidad_sin_liquido,
            i.cantidad_cliente_deudor,
            i.cantidad_cliente_dañada,
            i.cantidad_cliente_devuelto,
            i.cantidad_evento_deudor,
            i.cantidad_evento_dañada,
            i.cantidad_proveedor_acreedor,
            i.cantidad_proveedor_dañada,
            sumaFila(i),
        ]);
        // BOM para que Excel lea bien los acentos
        const csv = '﻿' + [cabecera, ...filas].map((f) => f.map(csvCelda).join(',')).join('\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `stock-prestamos-${new Date().toLocaleDateString('en-CA')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const obtenerStockTotal = async (prestableId: number) => {
        setStockTotalLoading(prestableId);
        setStockTotalError(null);
        try {
            const { data } = await axios.get(`/api/prestables/${prestableId}/cantidad-stock-total`);
            if (data.success) setStockTotalResult(data.data);
            else setStockTotalError(data.message || 'No se pudo obtener el stock total');
        } catch (error: any) {
            setStockTotalError(error?.response?.data?.message || 'No se pudo obtener el stock total');
        } finally {
            setStockTotalLoading(null);
        }
    };

    const sincronizar = async (prestableId: number) => {
        setSyncLoading(true);
        setSyncError(null);
        try {
            const { data } = await axios.post(`/api/prestables/${prestableId}/sincronizar-stock-disponible`);
            if (data.success) {
                setSyncResult(data.data);
                setConfirmandoSync(false);
            } else {
                setSyncError(data.message || 'No se pudo sincronizar el stock disponible');
            }
        } catch (error: any) {
            setSyncError(error?.response?.data?.message || 'Error al sincronizar el stock disponible');
            setConfirmandoSync(false);
        } finally {
            setSyncLoading(false);
        }
    };

    const disponibleActual = (prestableId: number) =>
        items.filter((i) => i.prestable_id === prestableId).reduce((s, i) => s + (i.cantidad_disponible || 0), 0);
    const registrosDe = (prestableId: number) => items.filter((i) => i.prestable_id === prestableId).length;

    const cerrarModal = () => {
        const huboSync = !!syncResult;
        setStockTotalResult(null);
        setSyncResult(null);
        setConfirmandoSync(false);
        setSyncError(null);
        if (huboSync) router.reload();
    };

    const kpis = [
        { label: 'Disponible en almacén', valor: totales.disponible, borde: 'border-t-emerald-500', texto: 'text-emerald-700 dark:text-emerald-300' },
        { label: 'Prestado a clientes', valor: totales.clientes, borde: 'border-t-rose-500', texto: 'text-rose-700 dark:text-rose-300' },
        { label: 'Prestado a eventos', valor: totales.eventos, borde: 'border-t-violet-500', texto: 'text-violet-700 dark:text-violet-300' },
        { label: 'Debemos al proveedor', valor: totales.proveedor, borde: 'border-t-amber-500', texto: 'text-amber-700 dark:text-amber-300' },
        {
            label: 'Dañados',
            valor: totales.danados,
            borde: 'border-t-red-500',
            texto: 'text-red-600 dark:text-red-400',
            sub: 'clientes + eventos + proveedor',
        },
    ];

    const Fila = ({ item, hijo }: { item: StockItem; hijo: boolean }) => {
        const emb = esEmbase(item);
        const cero = 'text-slate-300 dark:text-slate-600';
        const val = (v: number, clase: string) => <span className={v ? clase : cero}>{n(v)}</span>;
        const dan = (v: number) => <span className={v ? 'font-semibold text-red-600 dark:text-red-400' : cero}>{n(v)}</span>;
        return (
            <tr className={`transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03] ${hijo ? 'bg-slate-50/60 dark:bg-white/[0.015]' : ''}`}>
                <td className="px-3 py-2">
                    <div
                        className={`flex items-center gap-1.5 font-medium ${hijo ? 'pl-4 text-slate-700 dark:text-slate-300' : 'text-slate-900 dark:text-slate-100'}`}
                    >
                        {hijo && <span className="text-slate-400">↳</span>}
                        {item.prestable_nombre}
                    </div>
                    {item.prestable_codigo && (
                        <div className={`font-mono text-[10px] text-slate-500 ${hijo ? 'pl-8' : ''}`}>{item.prestable_codigo}</div>
                    )}
                </td>
                <td className="px-3 py-2">
                    <span
                        className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                            emb
                                ? 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900'
                                : 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900'
                        }`}
                    >
                        <span className={`h-1.5 w-1.5 rounded-full ${emb ? 'bg-blue-500' : 'bg-amber-500'}`} />
                        {emb ? 'Embase' : 'Canastilla'}
                    </span>
                </td>
                <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{item.almacen_nombre}</td>
                <td className={`${SEP} px-3 py-2 text-right`}>{val(item.cantidad_con_liquido, 'text-emerald-700 dark:text-emerald-300')}</td>
                <td className="px-3 py-2 text-right">{val(item.cantidad_sin_liquido, 'text-orange-700 dark:text-orange-300')}</td>
                <td className="px-3 py-2 text-right font-semibold">{val(item.cantidad_disponible, 'text-slate-900 dark:text-slate-100')}</td>
                <td className={`${SEP} px-3 py-2 text-right`}>{val(item.cantidad_cliente_deudor, 'text-rose-700 dark:text-rose-300')}</td>
                <td className="px-3 py-2 text-right">{dan(item.cantidad_cliente_dañada)}</td>
                <td className={`${SEP} px-3 py-2 text-right`}>{val(item.cantidad_evento_deudor, 'text-violet-700 dark:text-violet-300')}</td>
                <td className="px-3 py-2 text-right">{dan(item.cantidad_evento_dañada)}</td>
                <td className={`${SEP} px-3 py-2 text-right`}>{val(item.cantidad_proveedor_acreedor, 'text-amber-700 dark:text-amber-300')}</td>
                <td className="px-3 py-2 text-right">{dan(item.cantidad_proveedor_dañada)}</td>
                <td className={`${SEP} px-3 py-2 text-right font-bold text-indigo-700 dark:text-indigo-300`}>{n(sumaFila(item))}</td>
                <td className={`${SEP} px-2 py-1.5`}>
                    <div className="flex items-center justify-center gap-0.5">
                        <button
                            type="button"
                            onClick={() => obtenerStockTotal(item.prestable_id)}
                            disabled={stockTotalLoading === item.prestable_id}
                            className={ICON_BTN}
                            title="Comparar con el stock de los productos asociados"
                        >
                            {stockTotalLoading === item.prestable_id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <BarChart3 className="h-4 w-4" />
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => router.visit(`/prestamos/stock/clientes/ajuste/${item.prestable_id}/${item.almacenes_prestables_id}`)}
                            className={ICON_BTN}
                            title="Ajustar stock"
                        >
                            <SlidersHorizontal className="h-4 w-4" />
                        </button>
                    </div>
                </td>
            </tr>
        );
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Stock de préstamos" />

            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                {/* Encabezado */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white dark:bg-blue-500">
                            <Boxes className="h-5 w-5" />
                        </div>
                        <div>
                            <p className={EYEBROW}>Préstamos</p>
                            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Stock de canastillas y embases</h1>
                            <p className="text-[13px] text-slate-500 dark:text-slate-400">
                                Cuántos hay en almacén, prestados a clientes y eventos, debidos al proveedor y dañados.
                            </p>
                        </div>
                    </div>
                    <button type="button" onClick={exportarCsv} className={BTN_SEC} disabled={filasVisibles.length === 0}>
                        <Download className="h-4 w-4" /> Exportar CSV
                    </button>
                </div>

                {stockTotalError && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-[13px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                        {stockTotalError}
                        <button type="button" onClick={() => setStockTotalError(null)} aria-label="Cerrar">
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                )}

                {/* Indicadores de lo visible */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-5 dark:border-slate-800 dark:bg-slate-800">
                    {kpis.map((k) => (
                        <div key={k.label} className={`border-t-2 bg-white p-4 dark:bg-slate-900 ${k.valor ? k.borde : 'border-t-transparent'}`}>
                            <p className={EYEBROW}>{k.label}</p>
                            <p className={`mt-1 text-2xl font-semibold tabular-nums ${k.valor ? k.texto : 'text-slate-300 dark:text-slate-600'}`}>
                                {n(k.valor)}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {k.sub ?? (hayFiltros ? 'según los filtros' : 'todo el stock')}
                            </p>
                        </div>
                    ))}
                </div>

                {/* Totales por tipo (todo el stock) */}
                <div className={`${CARD} overflow-hidden`}>
                    <table className="w-full text-xs tabular-nums">
                        <thead className="bg-blue-50/80 text-[11px] tracking-wider text-slate-500 uppercase dark:bg-[#0e1620] dark:text-slate-400">
                            <tr>
                                <th className="px-3 py-2 text-left font-medium">Totales por tipo</th>
                                <th className="px-3 py-2 text-right font-medium">Disponible</th>
                                <th className="px-3 py-2 text-right font-medium">Sin líquido</th>
                                <th className="px-3 py-2 text-right font-medium">Clientes</th>
                                <th className="px-3 py-2 text-right font-medium">Eventos</th>
                                <th className="px-3 py-2 text-right font-medium">Proveedor</th>
                                <th className="px-3 py-2 text-right font-medium">Dañados</th>
                                <th className="px-3 py-2 text-right font-medium">Total</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {porTipo.map((t) => (
                                <tr key={t.tipo}>
                                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                                        <span
                                            className={`mr-2 inline-block h-2 w-2 rounded-full ${t.tipo === 'EMBASES' ? 'bg-blue-500' : 'bg-amber-500'}`}
                                        />
                                        {t.tipo === 'EMBASES' ? 'Embases' : 'Canastillas'}
                                    </td>
                                    <td className="px-3 py-2 text-right text-emerald-700 dark:text-emerald-300">{n(t.disponible)}</td>
                                    <td className="px-3 py-2 text-right text-orange-700 dark:text-orange-300">{n(t.sinLiquido)}</td>
                                    <td className="px-3 py-2 text-right text-rose-700 dark:text-rose-300">{n(t.clientes)}</td>
                                    <td className="px-3 py-2 text-right text-violet-700 dark:text-violet-300">{n(t.eventos)}</td>
                                    <td className="px-3 py-2 text-right text-amber-700 dark:text-amber-300">{n(t.proveedor)}</td>
                                    <td
                                        className={`px-3 py-2 text-right ${t.danados ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-400'}`}
                                    >
                                        {n(t.danados)}
                                    </td>
                                    <td className="px-3 py-2 text-right font-bold text-indigo-700 dark:text-indigo-300">{n(t.total)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Filtros + tabla */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="grid grid-cols-1 items-end gap-3 border-b border-slate-200 bg-blue-50/40 p-3 sm:grid-cols-2 lg:grid-cols-[1fr_11rem_auto_11rem_auto] dark:border-slate-800 dark:bg-white/[0.02]">
                        <div>
                            <label className={LABEL}>Buscar</label>
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    value={busqueda}
                                    onChange={(e) => setBusqueda(e.target.value)}
                                    placeholder="Nombre o código"
                                    className={`${CAMPO} pl-8`}
                                />
                            </div>
                        </div>
                        <div>
                            <label className={LABEL}>Almacén</label>
                            <select value={almacen} onChange={(e) => setAlmacen(e.target.value)} className={CAMPO}>
                                <option value="">Todos</option>
                                {almacenes.map((a) => (
                                    <option key={a.id} value={a.nombre}>
                                        {a.nombre}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={LABEL}>Tipo</label>
                            <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                                {(
                                    [
                                        ['', 'Todos', 'bg-blue-600 dark:bg-blue-500'],
                                        ['CANASTILLA', 'Canastillas', 'bg-amber-500'],
                                        ['EMBASES', 'Embases', 'bg-blue-600 dark:bg-blue-500'],
                                    ] as const
                                ).map(([v, label, activo]) => (
                                    <button
                                        key={v || 'todos'}
                                        type="button"
                                        onClick={() => setTipo(v)}
                                        className={`h-8 rounded px-2.5 text-[13px] font-medium transition-colors ${
                                            tipo === v
                                                ? `${activo} text-white shadow-sm`
                                                : 'text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300'
                                        }`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label className={LABEL}>Ordenar por</label>
                            <select value={orden} onChange={(e) => setOrden(e.target.value as Orden)} className={CAMPO}>
                                <option value="nombre">Nombre</option>
                                <option value="disponible">Más disponible</option>
                                <option value="prestamo">Más prestado</option>
                            </select>
                        </div>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setSoloDanados((v) => !v)}
                                className={
                                    soloDanados
                                        ? 'inline-flex h-9 items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-3 text-[13px] font-medium text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300'
                                        : BTN_SEC
                                }
                            >
                                Con dañados
                            </button>
                            {hayFiltros && (
                                <button type="button" onClick={limpiar} className={BTN_SEC} title="Limpiar filtros">
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="max-h-[70vh] overflow-auto">
                        <table className="w-full border-collapse text-xs tabular-nums">
                            <thead className="sticky top-0 z-10 bg-blue-50 dark:bg-[#0e1620]">
                                <tr className="text-[10px] font-semibold tracking-wider uppercase">
                                    <th colSpan={3} className="px-3 py-1.5 text-left text-slate-500 dark:text-slate-400">
                                        Artículo
                                    </th>
                                    <th colSpan={3} className={`${SEP} px-3 py-1.5 text-center text-emerald-700 dark:text-emerald-300`}>
                                        En almacén
                                    </th>
                                    <th colSpan={2} className={`${SEP} px-3 py-1.5 text-center text-rose-700 dark:text-rose-300`}>
                                        Clientes
                                    </th>
                                    <th colSpan={2} className={`${SEP} px-3 py-1.5 text-center text-violet-700 dark:text-violet-300`}>
                                        Eventos
                                    </th>
                                    <th colSpan={2} className={`${SEP} px-3 py-1.5 text-center text-amber-700 dark:text-amber-300`}>
                                        Proveedor
                                    </th>
                                    <th className={`${SEP} px-3 py-1.5 text-right text-indigo-700 dark:text-indigo-300`}>Total</th>
                                    <th className={SEP} />
                                </tr>
                                <tr className="border-y border-blue-100 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-400">
                                    <th className="px-3 py-2 text-left">Nombre</th>
                                    <th className="px-3 py-2 text-left">Tipo</th>
                                    <th className="px-3 py-2 text-left">Almacén</th>
                                    <th className={`${SEP} px-3 py-2 text-right`}>Con líq.</th>
                                    <th className="px-3 py-2 text-right">Sin líq.</th>
                                    <th className="px-3 py-2 text-right">Disp.</th>
                                    <th className={`${SEP} px-3 py-2 text-right`}>Prestado</th>
                                    <th className="px-3 py-2 text-right">Dañado</th>
                                    <th className={`${SEP} px-3 py-2 text-right`}>Prestado</th>
                                    <th className="px-3 py-2 text-right">Dañado</th>
                                    <th className={`${SEP} px-3 py-2 text-right`}>Le debemos</th>
                                    <th className="px-3 py-2 text-right">Dañado</th>
                                    <th className={`${SEP} px-3 py-2 text-right`}>Suma</th>
                                    <th className={`${SEP} px-3 py-2 text-center`}>
                                        <span className="sr-only">Acciones</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {gruposFiltrados.length === 0 ? (
                                    <tr>
                                        <td colSpan={14} className="px-4 py-12 text-center">
                                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                                No hay artículos con estos filtros
                                            </p>
                                            {hayFiltros && (
                                                <button
                                                    type="button"
                                                    onClick={limpiar}
                                                    className="mt-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                                                >
                                                    Limpiar filtros
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ) : (
                                    gruposFiltrados.map((g) => (
                                        <React.Fragment key={g.clave}>
                                            {!g.soloEmbases && <Fila item={g.principal} hijo={false} />}
                                            {g.embases.map((e) => (
                                                <Fila key={`${e.prestable_id}_${e.almacen_nombre}`} item={e} hijo={!g.soloEmbases} />
                                            ))}
                                            <tr className="h-1 bg-slate-100 dark:bg-slate-800/60">
                                                <td colSpan={14} className="p-0" />
                                            </tr>
                                        </React.Fragment>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="border-t border-slate-200 px-4 py-2 text-[12px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        Mostrando {filasVisibles.length} de {items.length} registros
                    </div>
                </section>
            </div>

            {/* Modal: comparar con el stock de productos y sincronizar */}
            {stockTotalResult && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
                    onClick={(e) => {
                        if (e.target === e.currentTarget && !syncLoading) cerrarModal();
                    }}
                >
                    <div className={`${CARD} w-full max-w-2xl overflow-hidden shadow-xl`}>
                        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                            <div className="min-w-0">
                                <p className={EYEBROW}>Stock total y sincronización</p>
                                <h2 className="mt-1 truncate text-lg font-semibold text-slate-900 dark:text-slate-100">
                                    {stockTotalResult.prestable_nombre}
                                </h2>
                            </div>
                            <button type="button" onClick={cerrarModal} disabled={syncLoading} className={ICON_BTN} aria-label="Cerrar">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="space-y-4 px-5 py-4">
                            {syncError && (
                                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-900/20 dark:text-red-300">
                                    {syncError}
                                </div>
                            )}

                            {syncResult ? (
                                <>
                                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-900/20 dark:text-emerald-300">
                                        {syncResult.mensaje}
                                    </div>
                                    <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                                        <table className="w-full text-xs tabular-nums">
                                            <thead className="bg-blue-50/80 text-[11px] tracking-wider text-slate-500 uppercase dark:bg-[#0e1620] dark:text-slate-400">
                                                <tr>
                                                    <th className="px-3 py-2 text-left font-medium">Artículo</th>
                                                    <th className="px-3 py-2 text-right font-medium">Disponible</th>
                                                    <th className="px-3 py-2 text-right font-medium">Registros</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {[{ ...syncResult.canastilla, formula: '' }, ...(syncResult.embase ? [syncResult.embase] : [])].map(
                                                    (r) => (
                                                        <tr key={r.prestable_id}>
                                                            <td className="px-3 py-2">
                                                                <span className="font-medium text-slate-900 dark:text-slate-100">
                                                                    {r.prestable_nombre}
                                                                </span>
                                                                {r.formula && (
                                                                    <div className="font-mono text-[10px] text-slate-500">Fórmula: {r.formula}</div>
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-2 text-right font-semibold text-emerald-700 dark:text-emerald-300">
                                                                {n(r.cantidad_total_stock)}
                                                            </td>
                                                            <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-400">
                                                                {r.registros_actualizados}
                                                            </td>
                                                        </tr>
                                                    ),
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            ) : (
                                (() => {
                                    const actual = disponibleActual(stockTotalResult.prestable_id);
                                    const fuente = stockTotalResult.cantidad_total_stock;
                                    const diferencia = fuente - actual;
                                    return (
                                        <>
                                            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
                                                <div className="border-t-2 border-t-indigo-500 bg-white p-4 dark:bg-slate-900">
                                                    <p className={EYEBROW}>En productos</p>
                                                    <p className="mt-1 text-2xl font-semibold text-indigo-700 tabular-nums dark:text-indigo-300">
                                                        {n(fuente)}
                                                    </p>
                                                    <p className="mt-1 text-[11px] text-slate-500">Stock de los productos asociados</p>
                                                </div>
                                                <div className="border-t-2 border-t-slate-400 bg-white p-4 dark:bg-slate-900">
                                                    <p className={EYEBROW}>Disponible actual</p>
                                                    <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                        {n(actual)}
                                                    </p>
                                                    <p className="mt-1 text-[11px] text-slate-500">
                                                        En {registrosDe(stockTotalResult.prestable_id)} registro(s)
                                                    </p>
                                                </div>
                                                <div
                                                    className={`border-t-2 bg-white p-4 dark:bg-slate-900 ${diferencia === 0 ? 'border-t-emerald-500' : 'border-t-amber-500'}`}
                                                >
                                                    <p className={EYEBROW}>Diferencia</p>
                                                    <p
                                                        className={`mt-1 text-2xl font-semibold tabular-nums ${diferencia === 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}
                                                    >
                                                        {diferencia > 0 ? '+' : ''}
                                                        {n(diferencia)}
                                                    </p>
                                                    <p className="mt-1 text-[11px] text-slate-500">
                                                        {diferencia === 0 ? 'Ya está sincronizado' : 'Se ajustará al stock de productos'}
                                                    </p>
                                                </div>
                                            </div>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                Al sincronizar se reemplaza la cantidad disponible en todos los almacenes de este artículo. Si es una
                                                canastilla, su embase asociado se recalcula con la capacidad.
                                            </p>
                                            {confirmandoSync && (
                                                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-900/20 dark:text-amber-300">
                                                    ¿Confirmas la sincronización? Se modificará el disponible de{' '}
                                                    {registrosDe(stockTotalResult.prestable_id)} registro(s).
                                                </div>
                                            )}
                                        </>
                                    );
                                })()
                            )}
                        </div>

                        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                            {syncResult ? (
                                <button type="button" onClick={cerrarModal} className={BTN_PRI}>
                                    Cerrar y actualizar tabla
                                </button>
                            ) : confirmandoSync ? (
                                <>
                                    <button type="button" onClick={() => setConfirmandoSync(false)} disabled={syncLoading} className={BTN_SEC}>
                                        Volver
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => sincronizar(stockTotalResult.prestable_id)}
                                        disabled={syncLoading}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-amber-600 px-3 text-[13px] font-medium text-white hover:bg-amber-700 disabled:opacity-50"
                                    >
                                        {syncLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                                        Confirmar y sincronizar
                                    </button>
                                </>
                            ) : (
                                <>
                                    <button type="button" onClick={cerrarModal} className={BTN_SEC}>
                                        Cancelar
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setConfirmandoSync(true)}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-[13px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                        Sincronizar stock
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
