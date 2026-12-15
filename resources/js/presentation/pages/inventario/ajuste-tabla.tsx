import AppLayout from '@/layouts/app-layout';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { PageProps as InertiaPageProps } from '@inertiajs/core';
import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { AlertTriangle, ArrowLeft, Loader2, PackagePlus, Save, Search, SlidersHorizontal, Trash2, Warehouse } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { toast } from 'react-hot-toast';

interface TipoAjuste {
    id: number;
    clave: string;
    label: string;
    tipo_operacion: 'entrada' | 'salida' | 'ambos';
    descripcion?: string | null;
}

/** Resultado de /api/inventario/productos-almacen/{almacen} (una fila por lote) */
interface Resultado {
    id: number | null;
    stock_producto_id: number | null;
    producto_id: number;
    nombre: string;
    sku: string | null;
    lote: string | null;
    cantidad_actual: number | string;
    cantidad_disponible: number | string;
    cantidad_reservada?: number | string;
    existe_en_almacen: boolean;
}

type Operacion = 'entrada' | 'salida';

interface Fila {
    key: string;
    stock_producto_id: number;
    nombre: string;
    sku: string | null;
    lote: string | null;
    actual: number;
    reservada: number;
    operacion: Operacion;
    /** Cantidad a sumar (entrada) o restar (salida) */
    valor: string;
}

interface PageProps extends InertiaPageProps {
    almacenes: { id: number; nombre: string }[];
    tipos_ajuste_inventario?: TipoAjuste[];
    almacen_empresa_id?: number | null;
}

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CAMPO =
    'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-sky-500/20';
const MOTIVOS_RAPIDOS = ['Conteo físico', 'Corrección de error de registro', 'Producto encontrado', 'Faltante en almacén'];

const n = (v: number | string | null | undefined) => {
    const x = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
    return Number.isFinite(x) ? x : 0;
};
const cant = (v: number) => v.toLocaleString('es-BO', { maximumFractionDigits: 2 });
const redondear = (v: number) => Math.round(v * 100) / 100;

/** Stock final, movimiento con signo y error de validación de una fila */
function calcular(f: Fila) {
    const vacio = f.valor.trim() === '';
    const v = n(f.valor);
    const nuevo = f.operacion === 'entrada' ? f.actual + v : f.actual - v;
    const delta = redondear(nuevo - f.actual);
    let error: string | null = null;
    if (vacio) error = 'Ingresa la cantidad';
    else if (v < 0) error = 'No puede ser negativo';
    else if (v === 0) error = 'Debe ser mayor a 0';
    else if (nuevo < 0) error = `Solo hay ${cant(f.actual)} en stock`;
    else if (nuevo < f.reservada) error = `${cant(f.reservada)} están reservadas: el stock no puede quedar por debajo`;
    return { nuevo: redondear(nuevo), delta, error, vacio };
}

export default function NuevoAjuste() {
    const { props } = usePage<PageProps>();
    const { almacenes = [], tipos_ajuste_inventario: tipos = [], almacen_empresa_id } = props;

    // Los ajustes se registran en el almacén de la empresa: se usa ese por defecto
    const almacenInicial =
        almacenes.find((a) => a.id === almacen_empresa_id) ?? almacenes.find((a) => a.nombre?.toLowerCase().includes('principal')) ?? almacenes[0];
    const [almacenId, setAlmacenId] = useState<string>(almacenInicial ? String(almacenInicial.id) : '');
    const [observacion, setObservacion] = useState('');
    const [tipoId, setTipoId] = useState<string>('');
    const [filas, setFilas] = useState<Fila[]>([]);
    const [intentoGuardar, setIntentoGuardar] = useState(false);
    const [confirmar, setConfirmar] = useState(false);
    const [guardando, setGuardando] = useState(false);
    const [ajusteGuardado, setAjusteGuardado] = useState<{ id: number; productos: number } | null>(null);

    // Búsqueda
    const [termino, setTermino] = useState('');
    const [resultados, setResultados] = useState<Resultado[]>([]);
    const [buscando, setBuscando] = useState(false);
    const [abierto, setAbierto] = useState(false);
    const [activo, setActivo] = useState(0);
    const [agregando, setAgregando] = useState(false);
    const buscadorRef = useRef<HTMLInputElement>(null);
    const cajaRef = useRef<HTMLDivElement>(null);
    const valorRefs = useRef<Record<string, HTMLInputElement | null>>({});
    const peticion = useRef(0);

    const almacenNombre = almacenes.find((a) => String(a.id) === almacenId)?.nombre ?? '';

    // Búsqueda con retardo (300 ms)
    useEffect(() => {
        const q = termino.trim();
        if (!almacenId || q.length < 2) {
            setResultados([]);
            setBuscando(false);
            return;
        }
        const id = ++peticion.current;
        setBuscando(true);
        const t = setTimeout(async () => {
            try {
                const { data } = await axios.get(`/api/inventario/productos-almacen/${almacenId}`, { params: { q, limit: 12 } });
                if (id !== peticion.current) return;
                setResultados(Array.isArray(data?.data) ? data.data : []);
                setActivo(0);
                setAbierto(true);
            } catch {
                if (id === peticion.current) setResultados([]);
            } finally {
                if (id === peticion.current) setBuscando(false);
            }
        }, 300);
        return () => clearTimeout(t);
    }, [termino, almacenId]);

    // Cerrar resultados al hacer clic fuera
    useEffect(() => {
        const fuera = (e: MouseEvent) => {
            if (cajaRef.current && !cajaRef.current.contains(e.target as Node)) setAbierto(false);
        };
        document.addEventListener('mousedown', fuera);
        return () => document.removeEventListener('mousedown', fuera);
    }, []);

    const enfocarValor = (key: string) => setTimeout(() => valorRefs.current[key]?.focus(), 50);

    const agregar = async (r: Resultado) => {
        let stockId = r.stock_producto_id ?? r.id;
        const existente = filas.find((f) => f.stock_producto_id === stockId);
        if (stockId && existente) {
            toast(`${r.nombre}${r.lote ? ` (lote ${r.lote})` : ''} ya está en la lista`, { icon: 'ℹ️' });
            setAbierto(false);
            setTermino('');
            enfocarValor(existente.key);
            return;
        }
        try {
            setAgregando(true);
            // Producto sin registro de stock en este almacén: se crea en 0 para poder ajustarlo
            if (!r.existe_en_almacen || !stockId) {
                const { data } = await axios.post('/api/inventario/crear-stock-producto', {
                    producto_id: r.producto_id,
                    almacen_id: Number(almacenId),
                });
                if (!data?.success) throw new Error(data?.message);
                stockId = data.data.stock_producto_id ?? data.data.id;
            }
            const key = `f${stockId}`;
            setFilas((prev) => [
                ...prev,
                {
                    key,
                    stock_producto_id: Number(stockId),
                    nombre: r.nombre,
                    sku: r.sku,
                    lote: r.lote,
                    actual: n(r.cantidad_actual),
                    reservada: n(r.cantidad_reservada),
                    operacion: 'entrada',
                    valor: '',
                },
            ]);
            setTermino('');
            setResultados([]);
            setAbierto(false);
            enfocarValor(key);
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err) ? err.response?.data?.message : err instanceof Error ? err.message : null;
            toast.error(msg || 'No se pudo agregar el producto');
        } finally {
            setAgregando(false);
        }
    };

    const teclaBuscador = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setAbierto(true);
            setActivo((i) => Math.min(i + 1, resultados.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActivo((i) => Math.max(i - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (resultados[activo]) agregar(resultados[activo]);
        } else if (e.key === 'Escape') {
            setAbierto(false);
        }
    };

    const actualizar = (key: string, cambios: Partial<Fila>) => setFilas((prev) => prev.map((f) => (f.key === key ? { ...f, ...cambios } : f)));
    const quitar = (key: string) => setFilas((prev) => prev.filter((f) => f.key !== key));

    const cambiarAlmacen = (id: string) => {
        if (id === almacenId) return;
        if (filas.length && !window.confirm('Cambiar de almacén quitará los productos de la lista. ¿Continuar?')) return;
        setFilas([]);
        setTermino('');
        setResultados([]);
        setAlmacenId(id);
    };

    const calculos = useMemo(() => filas.map((f) => ({ fila: f, ...calcular(f) })), [filas]);
    const resumen = useMemo(() => {
        const entradas = calculos.reduce((s, c) => (!c.error && c.delta > 0 ? s + c.delta : s), 0);
        const salidas = calculos.reduce((s, c) => (!c.error && c.delta < 0 ? s - c.delta : s), 0);
        return { entradas: redondear(entradas), salidas: redondear(salidas), errores: calculos.filter((c) => c.error).length };
    }, [calculos]);

    const abrirConfirmacion = () => {
        setIntentoGuardar(true);
        if (!filas.length) {
            toast.error('Agrega al menos un producto');
            buscadorRef.current?.focus();
            return;
        }
        const conError = calculos.find((c) => c.error);
        if (conError) {
            toast.error(`${conError.fila.nombre}: ${conError.error}`);
            enfocarValor(conError.fila.key);
            return;
        }
        setConfirmar(true);
    };

    const guardar = async () => {
        setGuardando(true);
        try {
            const obs = observacion.trim() || 'Ajuste de inventario';
            const { data } = await axios.post('/api/inventario/ajuste', {
                almacen_id: Number(almacenId),
                ajustes: calculos.map((c) => ({
                    stock_producto_id: c.fila.stock_producto_id,
                    // El servidor recalcula el stock final con el stock real al guardar
                    nueva_cantidad: c.nuevo,
                    cantidad: n(c.fila.valor),
                    observacion: obs,
                    tipo_ajuste: c.fila.operacion,
                    tipo_ajuste_inventario_id: tipoId ? Number(tipoId) : null,
                })),
            });
            if (data?.success === false) throw new Error(data.message);
            toast.success('Ajuste registrado');
            setConfirmar(false);
            const id = Number(data?.data?.ajuste_inventario_id);
            if (id) setAjusteGuardado({ id, productos: filas.length });
            else router.visit('/inventario/ajuste');
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err) ? err.response?.data?.message : err instanceof Error ? err.message : null;
            toast.error(msg || 'No se pudo registrar el ajuste');
        } finally {
            setGuardando(false);
        }
    };

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Inventario', href: '/inventario' },
                { title: 'Ajustes', href: '/inventario/ajuste' },
                { title: 'Nuevo ajuste', href: '/inventario/ajuste-tabla' },
            ]}
        >
            <Head title="Nuevo ajuste de inventario" />
            <div className="flex flex-col gap-3 p-3 md:p-4">
                {/* Encabezado + datos generales */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                                <SlidersHorizontal className="h-4.5 w-4.5" />
                            </span>
                            <div>
                                <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                                    Nuevo ajuste de inventario
                                </h1>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Corrige el stock cuando el conteo físico no coincide con el sistema
                                </p>
                            </div>
                        </div>
                        <Link
                            href="/inventario/ajuste"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.04]"
                        >
                            <ArrowLeft className="h-4 w-4" /> Volver a ajustes
                        </Link>
                    </div>

                    <div className="grid gap-4 px-4 py-3 md:grid-cols-[minmax(0,220px)_minmax(0,1fr)_minmax(0,240px)]">
                        <div>
                            <label className={EYEBROW}>Almacén</label>
                            {almacenes.length > 1 ? (
                                <select value={almacenId} onChange={(e) => cambiarAlmacen(e.target.value)} className={`${CAMPO} mt-1 w-full`}>
                                    {almacenes.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.nombre}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <div className="mt-1 flex h-9 items-center gap-2 rounded-lg bg-slate-50 px-2.5 text-sm font-medium text-slate-700 dark:bg-white/[0.04] dark:text-slate-200">
                                    <Warehouse className="h-4 w-4 text-slate-400" /> {almacenNombre || 'Sin almacén'}
                                </div>
                            )}
                        </div>
                        <div>
                            <label htmlFor="obs" className={EYEBROW}>
                                Motivo del ajuste <span className="tracking-normal normal-case">(sale en el documento)</span>
                            </label>
                            <input
                                id="obs"
                                value={observacion}
                                onChange={(e) => setObservacion(e.target.value)}
                                maxLength={500}
                                placeholder="Ej.: conteo físico del 14/12, faltantes en estante 3"
                                className={`${CAMPO} mt-1 w-full`}
                            />
                            <div className="mt-1.5 flex flex-wrap gap-1">
                                {MOTIVOS_RAPIDOS.map((m) => (
                                    <button
                                        key={m}
                                        type="button"
                                        onClick={() => setObservacion(m)}
                                        className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-500 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 dark:border-white/[0.1] dark:text-slate-400 dark:hover:bg-sky-500/10 dark:hover:text-sky-300"
                                    >
                                        {m}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label htmlFor="tipo-ajuste" className={EYEBROW}>
                                Tipo de ajuste
                            </label>
                            <select id="tipo-ajuste" value={tipoId} onChange={(e) => setTipoId(e.target.value)} className={`${CAMPO} mt-1 w-full`}>
                                <option value="">Sin tipo</option>
                                {tipos.map((t) => (
                                    <option key={t.id} value={t.id}>
                                        {t.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </section>

                {/* Productos */}
                <section className={`${CARD}`}>
                    <div className="border-b border-slate-200 px-3 py-2.5 dark:border-white/[0.07]">
                        <div ref={cajaRef} className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                ref={buscadorRef}
                                value={termino}
                                onChange={(e) => setTermino(e.target.value)}
                                onFocus={() => resultados.length && setAbierto(true)}
                                onKeyDown={teclaBuscador}
                                disabled={!almacenId || agregando}
                                autoFocus
                                placeholder={almacenId ? 'Agregar producto: escribe nombre, SKU o código de barras…' : 'Selecciona un almacén'}
                                className={`${CAMPO} h-10 w-full pr-9 pl-9`}
                                aria-label="Buscar producto"
                            />
                            {(buscando || agregando) && (
                                <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-sky-500" />
                            )}

                            {abierto && termino.trim().length >= 2 && !buscando && (
                                <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-white/[0.1] dark:bg-[#151b24]">
                                    {resultados.length ? (
                                        resultados.map((r, i) => {
                                            const yaEsta = filas.some((f) => f.stock_producto_id === (r.stock_producto_id ?? r.id));
                                            return (
                                                <button
                                                    key={`${r.producto_id}-${r.id ?? 'nuevo'}`}
                                                    type="button"
                                                    onMouseEnter={() => setActivo(i)}
                                                    onClick={() => agregar(r)}
                                                    className={`flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 text-left last:border-0 dark:border-white/[0.05] ${
                                                        i === activo ? 'bg-sky-50 dark:bg-sky-500/10' : ''
                                                    }`}
                                                >
                                                    <div className="min-w-0">
                                                        <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                                            {r.nombre}
                                                        </div>
                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                            {[r.sku, r.lote ? `Lote ${r.lote}` : null].filter(Boolean).join(' · ') || 'Sin SKU'}
                                                            {yaEsta && (
                                                                <span className="ml-1.5 text-sky-600 dark:text-sky-400">· ya en la lista</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    {r.existe_en_almacen ? (
                                                        <div className="shrink-0 text-right">
                                                            <div className={`text-sm font-semibold text-slate-800 dark:text-slate-100 ${NUM}`}>
                                                                {cant(n(r.cantidad_actual))}
                                                            </div>
                                                            <div className="text-[10px] text-slate-400">en stock</div>
                                                        </div>
                                                    ) : (
                                                        <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                                                            Sin stock en este almacén
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })
                                    ) : (
                                        <div className="px-3 py-4 text-center text-sm text-slate-500 dark:text-slate-400">
                                            No se encontraron productos para «{termino.trim()}»
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {filas.length ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 dark:border-white/[0.07] dark:bg-white/[0.02]">
                                    <tr>
                                        <th className={`${TH} text-left`}>Producto</th>
                                        <th className={`${TH} text-left`}>Operación</th>
                                        <th className={`${TH} text-right`}>Cantidad</th>
                                        <th className={`${TH} text-right`}>Stock actual » nuevo</th>
                                        <th className={`${TH} w-10`} />
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                    {calculos.map(({ fila: f, nuevo, delta, error, vacio }) => {
                                        const mostrarError = error && (!vacio || intentoGuardar);
                                        return (
                                            <tr key={f.key} className="align-top">
                                                <td className="px-3 py-2.5">
                                                    <div className="font-medium text-slate-900 dark:text-slate-100">{f.nombre}</div>
                                                    <div className="text-[11px] text-slate-400">
                                                        {[f.sku, f.lote ? `Lote ${f.lote}` : null].filter(Boolean).join(' · ') || 'Sin SKU'}
                                                        {f.reservada > 0 && <> · {cant(f.reservada)} reservadas</>}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-white/[0.1]">
                                                        {(
                                                            [
                                                                { v: 'entrada', l: 'Entrada', on: 'bg-emerald-600 text-white' },
                                                                { v: 'salida', l: 'Salida', on: 'bg-rose-600 text-white' },
                                                            ] as const
                                                        ).map((o) => (
                                                            <button
                                                                key={o.v}
                                                                type="button"
                                                                onClick={() => {
                                                                    actualizar(f.key, { operacion: o.v, valor: '' });
                                                                    enfocarValor(f.key);
                                                                }}
                                                                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                                                                    f.operacion === o.v
                                                                        ? o.on
                                                                        : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[0.06]'
                                                                }`}
                                                            >
                                                                {o.l}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 text-right">
                                                    <input
                                                        ref={(el) => {
                                                            valorRefs.current[f.key] = el;
                                                        }}
                                                        type="number"
                                                        inputMode="decimal"
                                                        min="0"
                                                        step="any"
                                                        value={f.valor}
                                                        onChange={(e) => actualizar(f.key, { valor: e.target.value })}
                                                        onFocus={(e) => e.target.select()}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') {
                                                                e.preventDefault();
                                                                buscadorRef.current?.focus();
                                                            }
                                                        }}
                                                        placeholder="0"
                                                        aria-label="Cantidad"
                                                        className={`${CAMPO} w-28 text-right ${NUM} ${
                                                            mostrarError
                                                                ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100 dark:border-rose-500/50'
                                                                : ''
                                                        }`}
                                                    />
                                                    <div className="mt-0.5 text-[10px] text-slate-400">
                                                        {f.operacion === 'entrada' ? 'unidades que entran' : 'unidades que salen'}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                                    <div className={NUM}>
                                                        <span className="text-slate-500 dark:text-slate-400">{cant(f.actual)}</span>
                                                        <span className="mx-1 text-slate-300 dark:text-slate-600">»</span>
                                                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                                                            {vacio || error ? '—' : cant(nuevo)}
                                                        </span>
                                                    </div>
                                                    {mostrarError ? (
                                                        <div className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-rose-600 dark:text-rose-400">
                                                            <AlertTriangle className="h-3 w-3" /> {error}
                                                        </div>
                                                    ) : (
                                                        !vacio &&
                                                        !error && (
                                                            <div
                                                                className={`mt-0.5 text-[11px] font-semibold ${NUM} ${
                                                                    delta > 0
                                                                        ? 'text-emerald-600 dark:text-emerald-400'
                                                                        : 'text-rose-600 dark:text-rose-400'
                                                                }`}
                                                            >
                                                                {delta > 0 ? `+${cant(delta)} entra` : `−${cant(-delta)} sale`}
                                                            </div>
                                                        )
                                                    )}
                                                </td>
                                                <td className="px-2 py-2.5 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() => quitar(f.key)}
                                                        title="Quitar de la lista"
                                                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-sky-500 dark:bg-sky-500/10">
                                <PackagePlus className="h-6 w-6" />
                            </span>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Agrega los productos a ajustar</p>
                            <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
                                Búscalos arriba y elige <strong>Entrada</strong> para sumar stock o <strong>Salida</strong> para restarlo.
                            </p>
                        </div>
                    )}
                </section>
            </div>

            {/* Barra fija de resumen */}
            <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur md:px-4 dark:border-white/[0.07] dark:bg-[#0d1117]/95">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                        <div className="flex items-baseline gap-1.5">
                            <dt className={EYEBROW}>Productos</dt>
                            <dd className={`font-semibold text-slate-900 dark:text-slate-100 ${NUM}`}>{filas.length}</dd>
                        </div>
                        <div className="flex items-baseline gap-1.5">
                            <dt className={EYEBROW}>Entran</dt>
                            <dd className={`font-semibold text-emerald-600 dark:text-emerald-400 ${NUM}`}>+{cant(resumen.entradas)}</dd>
                        </div>
                        <div className="flex items-baseline gap-1.5">
                            <dt className={EYEBROW}>Salen</dt>
                            <dd className={`font-semibold text-rose-600 dark:text-rose-400 ${NUM}`}>−{cant(resumen.salidas)}</dd>
                        </div>
                        {resumen.errores > 0 && intentoGuardar && (
                            <div className="flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                                <AlertTriangle className="h-3.5 w-3.5" /> {resumen.errores} fila{resumen.errores === 1 ? '' : 's'} por corregir
                            </div>
                        )}
                    </dl>
                    <div className="flex items-center gap-2">
                        <Link
                            href="/inventario/ajuste"
                            className="inline-flex h-9 items-center rounded-lg px-3 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.05]"
                        >
                            Cancelar
                        </Link>
                        <button
                            type="button"
                            onClick={abrirConfirmacion}
                            disabled={!filas.length || guardando}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Save className="h-4 w-4" /> Guardar ajuste
                        </button>
                    </div>
                </div>
            </div>

            {/* Confirmación */}
            <Dialog open={confirmar} onOpenChange={(o) => !guardando && setConfirmar(o)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>¿Registrar el ajuste?</DialogTitle>
                        <DialogDescription>
                            Se modificará el stock de {filas.length} producto{filas.length === 1 ? '' : 's'} en {almacenNombre}. Si te equivocas,
                            luego puedes anular el ajuste desde la lista.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/[0.08]">
                        <table className="w-full text-sm">
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {calculos.map(({ fila: f, nuevo, delta }) => (
                                    <tr key={f.key}>
                                        <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">
                                            {f.nombre}
                                            {f.lote && <span className="text-[11px] text-slate-400"> · Lote {f.lote}</span>}
                                        </td>
                                        <td className={`px-3 py-1.5 text-right whitespace-nowrap ${NUM}`}>
                                            <span
                                                className={delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}
                                            >
                                                {delta > 0 ? '+' : '−'}
                                                {cant(Math.abs(delta))}
                                            </span>
                                            <span className="ml-2 text-[11px] text-slate-400">
                                                {cant(f.actual)} » {cant(nuevo)}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-600 dark:text-slate-300">Motivo:</span> {observacion.trim() || 'Ajuste de inventario'}
                    </p>
                    <DialogFooter>
                        <button
                            type="button"
                            onClick={() => setConfirmar(false)}
                            disabled={guardando}
                            className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.04]"
                        >
                            Revisar
                        </button>
                        <button
                            type="button"
                            onClick={guardar}
                            disabled={guardando}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-600 px-4 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
                        >
                            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                            {guardando ? 'Guardando…' : 'Confirmar y guardar'}
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {ajusteGuardado && (
                <OutputSelectionModal
                    isOpen
                    onClose={() => {
                        setAjusteGuardado(null);
                        router.visit('/inventario/ajuste');
                    }}
                    documentoId={ajusteGuardado.id}
                    tipoDocumento="ajuste"
                    documentoInfo={{
                        numero: `${ajusteGuardado.productos} producto${ajusteGuardado.productos === 1 ? '' : 's'}`,
                        fecha: new Date().toLocaleDateString('es-BO'),
                    }}
                />
            )}
        </AppLayout>
    );
}
