import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { AlertTriangle, ArrowLeft, Loader2, PackageX, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';

interface PageProps extends InertiaPageProps {
    almacenes: { id: number; nombre: string }[];
    tipos: { clave: string; label: string; descripcion?: string | null }[];
    motivos_frecuentes?: string[];
}

interface LoteStock {
    id: number;
    lote: string | null;
    fecha_vencimiento: string | null;
    cantidad_disponible: number;
}

interface ResultadoBusqueda {
    producto_id: number;
    nombre: string;
    sku: string;
    unidad: string;
    disponible: number;
    costo: number;
    lotes: LoteStock[];
}

interface Linea {
    producto_id: number;
    nombre: string;
    sku: string;
    unidad: string;
    disponible: number;
    lotes: LoteStock[];
    stock_producto_id: string; // '' = automático (el más antiguo primero)
    cantidad: string;
    costo: string;
}

interface StockApi {
    producto_id: number;
    producto_nombre: string;
    producto_sku?: string;
    producto_codigo_barra?: string;
    unidad_medida_nombre?: string;
    cantidad_disponible?: number;
    cantidad?: number;
    precio_costo?: number;
    precio_venta?: number | string;
    detalles_lotes?: { id: number; lote: string | null; fecha_vencimiento: string | null; cantidad_disponible?: number; cantidad?: number }[];
}

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CAMPO =
    'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-white/10';
const CAMPO_ERROR = 'border-rose-400 dark:border-rose-500/60';

const bs = (n: number) => `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cant = (n: number) => Number(n || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });
const num = (v: string) => {
    const n = parseFloat(v.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
};

export default function RegistrarMerma() {
    const { almacenes = [], tipos = [], motivos_frecuentes: motivosFrecuentes = [] } = usePage<PageProps>().props;

    const [almacenId, setAlmacenId] = useState(almacenes.length === 1 ? String(almacenes[0].id) : '');
    const [tipo, setTipo] = useState('');
    const [motivo, setMotivo] = useState('');
    const [observaciones, setObservaciones] = useState('');
    const [lineas, setLineas] = useState<Linea[]>([]);

    const [termino, setTermino] = useState('');
    const [resultados, setResultados] = useState<ResultadoBusqueda[]>([]);
    const [buscando, setBuscando] = useState(false);
    const [abierto, setAbierto] = useState(false);
    const busquedaRef = useRef<HTMLInputElement>(null);
    const cantidadRefs = useRef<Record<number, HTMLInputElement | null>>({});

    const [intentado, setIntentado] = useState(false);
    const [guardando, setGuardando] = useState(false);
    const [errorGeneral, setErrorGeneral] = useState('');
    const [guardada, setGuardada] = useState<{ id: number; numero: string } | null>(null);

    // Búsqueda con espera (300 ms) en el almacén elegido
    useEffect(() => {
        const t = termino.trim();
        if (!almacenId || t.length < 2) {
            setResultados([]);
            return;
        }
        const ctrl = new AbortController();
        const id = setTimeout(async () => {
            setBuscando(true);
            try {
                const { data } = await axios.get('/api/inventario/stock-filtrado', {
                    params: { busqueda: t, almacen_id: almacenId, rango_stock: 'todos', ordenamiento: 'producto' },
                    signal: ctrl.signal,
                });
                const filas: StockApi[] = Array.isArray(data?.data) ? data.data : [];
                setResultados(
                    filas.slice(0, 12).map((s) => ({
                        producto_id: s.producto_id,
                        nombre: s.producto_nombre,
                        sku: s.producto_sku || s.producto_codigo_barra || '',
                        unidad: s.unidad_medida_nombre || 'Unidades',
                        disponible: Number(s.cantidad_disponible ?? s.cantidad ?? 0),
                        costo: Number(s.precio_costo ?? 0),
                        lotes: (s.detalles_lotes ?? [])
                            .map((l) => ({
                                id: l.id,
                                lote: l.lote,
                                fecha_vencimiento: l.fecha_vencimiento,
                                cantidad_disponible: Number(l.cantidad_disponible ?? l.cantidad ?? 0),
                            }))
                            .filter((l) => l.cantidad_disponible > 0),
                    })),
                );
                setAbierto(true);
            } catch (e) {
                if (!axios.isCancel(e)) setResultados([]);
            } finally {
                setBuscando(false);
            }
        }, 300);
        return () => {
            clearTimeout(id);
            ctrl.abort();
        };
    }, [termino, almacenId]);

    const agregar = (r: ResultadoBusqueda) => {
        if (r.disponible <= 0) return;
        if (lineas.some((l) => l.producto_id === r.producto_id)) {
            toast('Ese producto ya está en la lista');
            setTimeout(() => cantidadRefs.current[r.producto_id]?.focus(), 0);
        } else {
            setLineas((prev) => [
                ...prev,
                {
                    producto_id: r.producto_id,
                    nombre: r.nombre,
                    sku: r.sku,
                    unidad: r.unidad,
                    disponible: r.disponible,
                    lotes: r.lotes,
                    stock_producto_id: '',
                    cantidad: '1',
                    costo: r.costo ? String(r.costo) : '',
                },
            ]);
            setTimeout(() => cantidadRefs.current[r.producto_id]?.select(), 0);
        }
        setTermino('');
        setResultados([]);
        setAbierto(false);
    };

    const actualizar = (id: number, cambios: Partial<Linea>) =>
        setLineas((prev) => prev.map((l) => (l.producto_id === id ? { ...l, ...cambios } : l)));
    const quitar = (id: number) => setLineas((prev) => prev.filter((l) => l.producto_id !== id));

    const disponibleDe = (l: Linea) => {
        if (!l.stock_producto_id) return l.disponible;
        return l.lotes.find((x) => String(x.id) === l.stock_producto_id)?.cantidad_disponible ?? l.disponible;
    };
    const errorCantidad = (l: Linea) => {
        const c = num(l.cantidad);
        if (c <= 0) return intentado ? 'Ingresa la cantidad' : '';
        if (c > disponibleDe(l)) return `Solo hay ${cant(disponibleDe(l))} disponibles`;
        return '';
    };

    const totales = useMemo(
        () => ({
            unidades: lineas.reduce((s, l) => s + num(l.cantidad), 0),
            costo: lineas.reduce((s, l) => s + num(l.cantidad) * num(l.costo), 0),
        }),
        [lineas],
    );

    const faltantes = [
        !almacenId && 'el almacén',
        !tipo && 'el tipo',
        !motivo.trim() && 'el motivo',
        lineas.length === 0 && 'al menos un producto',
    ].filter(Boolean) as string[];
    const valido = faltantes.length === 0 && lineas.every((l) => !errorCantidad(l) && num(l.cantidad) > 0);

    const cambiarAlmacen = (v: string) => {
        if (lineas.length && !window.confirm('Al cambiar de almacén se quitan los productos agregados. ¿Continuar?')) return;
        setAlmacenId(v);
        setLineas([]);
        setTermino('');
    };

    const registrar = async (ev: FormEvent) => {
        ev.preventDefault();
        setIntentado(true);
        setErrorGeneral('');
        if (!valido || guardando) {
            toast.error(faltantes.length ? `Falta ${faltantes.join(', ')}` : 'Revisa las cantidades marcadas');
            return;
        }
        setGuardando(true);
        try {
            const { data } = await axios.post('/inventario/mermas/registrar', {
                almacen_id: Number(almacenId),
                tipo_merma: tipo,
                motivo: motivo.trim(),
                observaciones: observaciones.trim() || null,
                productos: lineas.map((l) => ({
                    producto_id: l.producto_id,
                    stock_producto_id: l.stock_producto_id ? Number(l.stock_producto_id) : null,
                    cantidad: num(l.cantidad),
                    costo_unitario: num(l.costo),
                })),
            });
            if (data?.success && data.data) {
                toast.success(`Merma ${data.data.numero_merma} registrada`);
                setGuardada({ id: data.data.merma_inventario_id, numero: data.data.numero_merma });
            } else {
                setErrorGeneral(data?.message || 'No se pudo registrar la merma');
            }
        } catch (err: unknown) {
            const resp = axios.isAxiosError(err) ? err.response : undefined;
            const errores = resp?.data?.errors as Record<string, string[]> | undefined;
            const msg = (errores && Object.values(errores)[0]?.[0]) || resp?.data?.message || 'Error al registrar la merma';
            setErrorGeneral(msg);
            toast.error(msg);
        } finally {
            setGuardando(false);
        }
    };

    const tipoSel = tipos.find((t) => t.clave === tipo);

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Inventario', href: '/inventario' },
                { title: 'Mermas', href: '/inventario/mermas' },
                { title: 'Registrar', href: '/inventario/mermas/registrar' },
            ]}
        >
            <Head title="Registrar merma" />

            <form
                onSubmit={registrar}
                // Enter en un campo no registra (descuenta stock): solo el botón
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') e.preventDefault();
                }}
                className="mx-auto w-full max-w-6xl space-y-3 p-3 sm:p-4"
            >
                {/* Cabecera */}
                <div className={`${CARD} flex flex-wrap items-center gap-3 p-4`}>
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400">
                        <PackageX className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Registrar merma</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Productos dañados, vencidos o perdidos que salen del stock</p>
                    </div>
                    <Link
                        href="/inventario/mermas"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.04]"
                    >
                        <ArrowLeft className="h-4 w-4" /> Volver
                    </Link>
                </div>

                {errorGeneral && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/[0.07] dark:text-rose-300">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{errorGeneral}</span>
                    </div>
                )}

                <div className="grid gap-3 lg:grid-cols-[1fr_300px]">
                    <div className="space-y-3">
                        {/* Datos */}
                        <div className={`${CARD} grid gap-3 p-4 sm:grid-cols-2`}>
                            <div>
                                <label htmlFor="almacen" className={EYEBROW}>
                                    Almacén
                                </label>
                                <select
                                    id="almacen"
                                    value={almacenId}
                                    onChange={(e) => cambiarAlmacen(e.target.value)}
                                    className={`${CAMPO} mt-1.5 ${intentado && !almacenId ? CAMPO_ERROR : ''}`}
                                >
                                    <option value="">Elige el almacén…</option>
                                    {almacenes.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.nombre}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="tipo" className={EYEBROW}>
                                    Tipo de merma
                                </label>
                                <select
                                    id="tipo"
                                    value={tipo}
                                    onChange={(e) => setTipo(e.target.value)}
                                    className={`${CAMPO} mt-1.5 ${intentado && !tipo ? CAMPO_ERROR : ''}`}
                                >
                                    <option value="">Elige el tipo…</option>
                                    {tipos.map((t) => (
                                        <option key={t.clave} value={t.clave}>
                                            {t.label}
                                        </option>
                                    ))}
                                </select>
                                {tipoSel?.descripcion && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{tipoSel.descripcion}</p>}
                            </div>
                            <div className="sm:col-span-2">
                                <label htmlFor="motivo" className={EYEBROW}>
                                    Motivo
                                </label>
                                <input
                                    id="motivo"
                                    value={motivo}
                                    onChange={(e) => setMotivo(e.target.value)}
                                    maxLength={500}
                                    placeholder="Ej.: botellas pinchadas al descargar"
                                    className={`${CAMPO} mt-1.5 ${intentado && !motivo.trim() ? CAMPO_ERROR : ''}`}
                                />
                                {motivosFrecuentes.length > 0 && (
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                        <span className="text-[11px] text-slate-400">Frecuentes:</span>
                                        {motivosFrecuentes.map((m) => (
                                            <button
                                                key={m}
                                                type="button"
                                                onClick={() => setMotivo(m)}
                                                className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600 hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 dark:border-white/[0.1] dark:text-slate-300 dark:hover:border-orange-500/40 dark:hover:bg-orange-500/10 dark:hover:text-orange-300"
                                            >
                                                {m}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="sm:col-span-2">
                                <label htmlFor="obs" className={EYEBROW}>
                                    Observaciones <span className="tracking-normal normal-case">(opcional)</span>
                                </label>
                                <textarea
                                    id="obs"
                                    value={observaciones}
                                    onChange={(e) => setObservaciones(e.target.value)}
                                    rows={2}
                                    maxLength={1000}
                                    className={`${CAMPO} mt-1.5 h-auto py-2`}
                                />
                            </div>
                        </div>

                        {/* Productos */}
                        <div className={`${CARD} overflow-visible`}>
                            <div className="border-b border-slate-100 p-4 dark:border-white/[0.06]">
                                <span className={EYEBROW}>
                                    Productos · {lineas.length} {lineas.length === 1 ? 'producto' : 'productos'}
                                </span>
                                <div className="relative mt-1.5">
                                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                    <input
                                        ref={busquedaRef}
                                        value={termino}
                                        onChange={(e) => setTermino(e.target.value)}
                                        onFocus={() => resultados.length && setAbierto(true)}
                                        onBlur={() => setTimeout(() => setAbierto(false), 150)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                const primero = resultados.find((r) => r.disponible > 0);
                                                if (primero) agregar(primero);
                                            }
                                            if (e.key === 'Escape') setAbierto(false);
                                        }}
                                        disabled={!almacenId}
                                        placeholder={almacenId ? 'Buscar producto por nombre, SKU o código de barras…' : 'Primero elige el almacén'}
                                        className={`${CAMPO} pl-8 disabled:opacity-60`}
                                    />
                                    {buscando && (
                                        <Loader2 className="absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
                                    )}

                                    {abierto && termino.trim().length >= 2 && !buscando && (
                                        <div className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-white/[0.1] dark:bg-[#141a22]">
                                            {resultados.length === 0 ? (
                                                <p className="px-3 py-3 text-sm text-slate-500">Sin resultados para “{termino.trim()}”.</p>
                                            ) : (
                                                resultados.map((r) => {
                                                    const sinStock = r.disponible <= 0;
                                                    return (
                                                        <button
                                                            key={r.producto_id}
                                                            type="button"
                                                            disabled={sinStock}
                                                            onMouseDown={(e) => e.preventDefault()}
                                                            onClick={() => agregar(r)}
                                                            className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 text-left last:border-0 hover:bg-orange-50/60 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent dark:border-white/[0.05] dark:hover:bg-orange-500/[0.07]"
                                                        >
                                                            <span className="min-w-0">
                                                                <span className="block truncate text-sm text-slate-800 dark:text-slate-100">
                                                                    {r.nombre}
                                                                </span>
                                                                <span className="text-[11px] text-slate-400">
                                                                    {r.sku || 'sin SKU'} · costo {bs(r.costo)}
                                                                </span>
                                                            </span>
                                                            <span
                                                                className={`${NUM} shrink-0 text-xs ${sinStock ? 'text-rose-500' : 'text-slate-600 dark:text-slate-300'}`}
                                                            >
                                                                {sinStock ? 'sin stock' : `${cant(r.disponible)} ${r.unidad}`}
                                                            </span>
                                                        </button>
                                                    );
                                                })
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {lineas.length === 0 ? (
                                <div
                                    className={`px-4 py-10 text-center text-sm ${intentado ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}
                                >
                                    {almacenId ? 'Busca y agrega los productos que se dan de baja.' : 'Elige el almacén para buscar productos.'}
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                    {lineas.map((l) => {
                                        const err = errorCantidad(l);
                                        const subtotal = num(l.cantidad) * num(l.costo);
                                        return (
                                            <div
                                                key={l.producto_id}
                                                className="grid grid-cols-2 gap-2 px-4 py-2.5 sm:grid-cols-[1fr_150px_100px_110px_100px_36px] sm:items-start"
                                            >
                                                <div className="col-span-2 min-w-0 sm:col-span-1">
                                                    <div className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{l.nombre}</div>
                                                    <div className="text-[11px] text-slate-400">
                                                        {l.sku || 'sin SKU'} · disponible{' '}
                                                        <span className={NUM}>
                                                            {cant(disponibleDe(l))} {l.unidad}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div>
                                                    {l.lotes.length > 1 ? (
                                                        <select
                                                            aria-label="Lote"
                                                            value={l.stock_producto_id}
                                                            onChange={(e) => actualizar(l.producto_id, { stock_producto_id: e.target.value })}
                                                            className={CAMPO}
                                                        >
                                                            <option value="">Automático (más antiguo)</option>
                                                            {l.lotes.map((x) => (
                                                                <option key={x.id} value={x.id}>
                                                                    {x.lote || `Stock #${x.id}`} · {cant(x.cantidad_disponible)}
                                                                    {x.fecha_vencimiento
                                                                        ? ` · vence ${new Date(x.fecha_vencimiento).toLocaleDateString('es-BO')}`
                                                                        : ''}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    ) : (
                                                        <div className="flex h-9 items-center text-xs text-slate-400">Lote automático</div>
                                                    )}
                                                </div>
                                                <div>
                                                    <input
                                                        ref={(el) => {
                                                            cantidadRefs.current[l.producto_id] = el;
                                                        }}
                                                        aria-label="Cantidad"
                                                        inputMode="decimal"
                                                        value={l.cantidad}
                                                        onChange={(e) => actualizar(l.producto_id, { cantidad: e.target.value })}
                                                        onFocus={(e) => e.target.select()}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') {
                                                                e.preventDefault();
                                                                busquedaRef.current?.focus();
                                                            }
                                                        }}
                                                        className={`${CAMPO} ${NUM} text-right ${err ? CAMPO_ERROR : ''}`}
                                                    />
                                                </div>
                                                <div>
                                                    <div className="relative">
                                                        <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-[11px] text-slate-400">
                                                            Bs
                                                        </span>
                                                        <input
                                                            aria-label="Costo unitario"
                                                            title="Costo unitario (precio de costo)"
                                                            inputMode="decimal"
                                                            value={l.costo}
                                                            onChange={(e) => actualizar(l.producto_id, { costo: e.target.value })}
                                                            onFocus={(e) => e.target.select()}
                                                            placeholder="0.00"
                                                            className={`${CAMPO} ${NUM} pl-7 text-right`}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="flex h-9 items-center justify-between sm:justify-end">
                                                    <span className="text-xs text-slate-500 sm:hidden">Subtotal</span>
                                                    <span
                                                        className={`${NUM} text-sm font-semibold ${subtotal > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-slate-400'}`}
                                                    >
                                                        {bs(subtotal)}
                                                    </span>
                                                </div>
                                                <div className="flex h-9 items-center justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => quitar(l.producto_id)}
                                                        title="Quitar"
                                                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </div>
                                                {err && (
                                                    <p className="col-span-2 -mt-1 text-xs text-rose-600 sm:col-span-6 dark:text-rose-400">{err}</p>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Resumen */}
                    <aside className={`${CARD} h-fit p-4 lg:sticky lg:top-4`}>
                        <p className={EYEBROW}>Costo de la merma</p>
                        <p className={`${NUM} mt-1 text-3xl font-semibold text-orange-600 dark:text-orange-400`}>{bs(totales.costo)}</p>
                        <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm dark:border-white/[0.06]">
                            <div className="flex justify-between">
                                <dt className="text-slate-600 dark:text-slate-300">Productos</dt>
                                <dd className={`${NUM} font-medium text-slate-900 dark:text-slate-100`}>{lineas.length}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-600 dark:text-slate-300">Unidades</dt>
                                <dd className={`${NUM} font-medium text-rose-600 dark:text-rose-400`}>{cant(totales.unidades)}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-600 dark:text-slate-300">Tipo</dt>
                                <dd className="font-medium text-slate-900 dark:text-slate-100">{tipoSel?.label ?? '—'}</dd>
                            </div>
                        </dl>

                        <button
                            type="submit"
                            disabled={guardando || !!guardada}
                            className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-orange-600 text-sm font-medium text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackageX className="h-4 w-4" />}
                            {guardando ? 'Registrando…' : 'Registrar merma'}
                        </button>
                        <button
                            type="button"
                            onClick={() => router.visit('/inventario/mermas')}
                            className="mt-2 h-9 w-full rounded-lg text-sm text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/[0.04]"
                        >
                            Cancelar
                        </button>
                        <p className="mt-2 flex gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            Al registrar, las cantidades se descuentan del stock de inmediato.
                        </p>
                        {intentado && faltantes.length > 0 && (
                            <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">Falta {faltantes.join(', ')}.</p>
                        )}
                    </aside>
                </div>
            </form>

            {guardada && (
                <OutputSelectionModal
                    isOpen
                    onClose={() => router.visit(`/inventario/mermas/${guardada.id}`)}
                    documentoId={guardada.id}
                    tipoDocumento="merma"
                    documentoInfo={{ numero: guardada.numero, fecha: new Date().toLocaleDateString('es-BO'), monto: totales.costo }}
                />
            )}
        </AppLayout>
    );
}
