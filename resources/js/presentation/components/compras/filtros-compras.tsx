import { cn } from '@/lib/utils';
import SearchSelect from '@/presentation/components/ui/search-select';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { DatosParaFiltrosCompras, FiltrosCompras } from '@/domain/entities/compras';
import comprasService from '@/infrastructure/services/compras.service';

interface Props {
    filtros?: FiltrosCompras;
    datosParaFiltros?: DatosParaFiltrosCompras;
    className?: string;
}

type ClaveFiltro = Exclude<keyof FiltrosCompras, 'sort_by' | 'sort_dir' | 'page'>;
type Rango = 'hoy' | 'semana' | 'mes' | 'mes_anterior' | 'todo';

const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const INPUT =
    'h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20';
const BTN =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-300';

// Fecha yyyy-mm-dd en hora local (toISOString usaría UTC y cambiaría el día)
const fechaLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// yyyy-mm-dd → dd/mm/yyyy sin desfase de zona horaria
const mostrarFecha = (valor: string) => {
    const [y, m, d] = valor.split('-');
    return y && m && d ? `${d}/${m}/${y}` : valor;
};
// Valor de un SearchSelect (puede venir null al limpiarlo)
const valorSelect = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(v));

// Desde/hasta de cada acceso rápido
const fechasDe = (rango: Rango): { desde: string; hasta: string } => {
    const hoy = new Date();
    switch (rango) {
        case 'hoy':
            return { desde: fechaLocal(hoy), hasta: fechaLocal(hoy) };
        case 'semana': {
            const lunes = new Date(hoy);
            lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7)); // semana de lunes a domingo
            return { desde: fechaLocal(lunes), hasta: fechaLocal(hoy) };
        }
        case 'mes':
            return {
                desde: fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 1)),
                hasta: fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)),
            };
        case 'mes_anterior':
            return {
                desde: fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)),
                hasta: fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 0)),
            };
        default:
            return { desde: '', hasta: '' };
    }
};

const RANGOS: Array<{ k: Rango; t: string }> = [
    { k: 'hoy', t: 'Hoy' },
    { k: 'semana', t: 'Semana' },
    { k: 'mes', t: 'Este mes' },
    { k: 'mes_anterior', t: 'Mes ant.' },
    { k: 'todo', t: 'Todo' },
];

// Control segmentado (estado y período)
function Segmentado<T extends string>({
    opciones,
    activo,
    onChange,
}: {
    opciones: Array<{ k: T; t: string }>;
    activo: T | null;
    onChange: (k: T) => void;
}) {
    return (
        <div className="inline-flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
            {opciones.map((o) => (
                <button
                    key={o.k}
                    type="button"
                    onClick={() => onChange(o.k)}
                    aria-pressed={activo === o.k}
                    className={cn(
                        'h-full rounded px-2.5 text-xs font-medium whitespace-nowrap transition',
                        activo === o.k
                            ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 dark:from-blue-500 dark:to-indigo-500'
                            : 'text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300',
                    )}
                >
                    {o.t}
                </button>
            ))}
        </div>
    );
}

function Campo({ etiqueta, htmlFor, children }: { etiqueta: string; htmlFor?: string; children: React.ReactNode }) {
    return (
        <div className="min-w-0">
            <label htmlFor={htmlFor} className={cn(EYEBROW, 'mb-1 block')}>
                {etiqueta}
            </label>
            {children}
        </div>
    );
}

export default function FiltrosCompras({ filtros, datosParaFiltros, className }: Props) {
    // Los filtros vigentes son los de la URL (props): cada cambio se aplica sobre ellos y recarga el listado
    const filtrosUrl: FiltrosCompras = filtros || {};
    // El orden y las filas por página se eligen en la tabla: se conservan al filtrar
    const conservar = { sort_by: filtrosUrl.sort_by, sort_dir: filtrosUrl.sort_dir, per_page: filtrosUrl.per_page };
    const datos: DatosParaFiltrosCompras = datosParaFiltros || { proveedores: [], estados: [], monedas: [], tipos_pago: [], usuarios: [] };

    const [abierto, setAbierto] = useState(false);
    const [busqueda, setBusqueda] = useState<string>(String(filtrosUrl.q || filtrosUrl.id || ''));
    const [montoMin, setMontoMin] = useState<string>(String(filtrosUrl.monto_min ?? ''));
    const [montoMax, setMontoMax] = useState<string>(String(filtrosUrl.monto_max ?? ''));
    const [fechaDesde, setFechaDesde] = useState<string>(filtrosUrl.fecha_desde || '');
    const [fechaHasta, setFechaHasta] = useState<string>(filtrosUrl.fecha_hasta || '');

    // Si cambian los filtros de la URL (por ejemplo al quitar un chip), los campos se actualizan
    useEffect(() => setBusqueda(String(filtrosUrl.q || filtrosUrl.id || '')), [filtrosUrl.q, filtrosUrl.id]);
    useEffect(() => {
        setMontoMin(String(filtrosUrl.monto_min ?? ''));
        setMontoMax(String(filtrosUrl.monto_max ?? ''));
    }, [filtrosUrl.monto_min, filtrosUrl.monto_max]);
    useEffect(() => {
        setFechaDesde(filtrosUrl.fecha_desde || '');
        setFechaHasta(filtrosUrl.fecha_hasta || '');
    }, [filtrosUrl.fecha_desde, filtrosUrl.fecha_hasta]);

    // ── Validaciones ──────────────────────────────────────────────
    const rangoFechasInvalido = Boolean(fechaDesde && fechaHasta && fechaDesde > fechaHasta);
    const rangoMontoInvalido = montoMin !== '' && montoMax !== '' && Number(montoMin) > Number(montoMax);
    const montoNegativo = (montoMin !== '' && Number(montoMin) < 0) || (montoMax !== '' && Number(montoMax) < 0);

    // ── Aplicar ──────────────────────────────────────────────────
    // Combina los filtros vigentes con los cambios, quita los vacíos y recarga (vuelve a la página 1)
    const aplicar = (cambios: Partial<Record<ClaveFiltro, string | number>>) => {
        const actuales: Partial<Record<ClaveFiltro, string | number | undefined>> = {
            q: filtrosUrl.q,
            id: filtrosUrl.id,
            proveedor_id: filtrosUrl.proveedor_id,
            estado_documento_id: filtrosUrl.estado_documento_id,
            moneda_id: filtrosUrl.moneda_id,
            tipo_pago_id: filtrosUrl.tipo_pago_id,
            usuario_id: filtrosUrl.usuario_id,
            monto_min: filtrosUrl.monto_min,
            monto_max: filtrosUrl.monto_max,
            con_factura: filtrosUrl.con_factura,
            fecha_desde: filtrosUrl.fecha_desde,
            fecha_hasta: filtrosUrl.fecha_hasta,
        };
        const combinados = { ...actuales, ...cambios, ...conservar };
        comprasService.search(
            Object.fromEntries(Object.entries(combinados).filter(([, v]) => v !== '' && v !== null && v !== undefined)) as FiltrosCompras,
        );
    };

    const limpiarTodo = () => {
        setBusqueda('');
        setMontoMin('');
        setMontoMax('');
        setFechaDesde('');
        setFechaHasta('');
        comprasService.search(Object.fromEntries(Object.entries(conservar).filter(([, v]) => v)) as FiltrosCompras);
    };

    // Búsqueda: un número solo = ID de compra; texto = número, factura o proveedor
    const buscar = (e?: React.FormEvent) => {
        e?.preventDefault();
        const texto = busqueda.trim();
        if (!texto) aplicar({ q: '', id: '' });
        else if (/^\d+$/.test(texto)) aplicar({ id: Number(texto), q: '' });
        else aplicar({ q: texto, id: '' });
    };

    const aplicarMonto = () => {
        if (rangoMontoInvalido || montoNegativo) return;
        if (montoMin === String(filtrosUrl.monto_min ?? '') && montoMax === String(filtrosUrl.monto_max ?? '')) return;
        aplicar({ monto_min: montoMin, monto_max: montoMax });
    };

    const cambiarFecha = (clave: 'fecha_desde' | 'fecha_hasta', valor: string) => {
        const desde = clave === 'fecha_desde' ? valor : fechaDesde;
        const hasta = clave === 'fecha_hasta' ? valor : fechaHasta;
        if (clave === 'fecha_desde') setFechaDesde(valor);
        else setFechaHasta(valor);
        if (desde && hasta && desde > hasta) return; // se muestra el aviso; no se aplica
        aplicar({ [clave]: valor });
    };

    const elegirRango = (rango: Rango) => {
        const { desde, hasta } = fechasDe(rango);
        setFechaDesde(desde);
        setFechaHasta(hasta);
        aplicar({ fecha_desde: desde, fecha_hasta: hasta });
    };

    // Período activo: el acceso rápido cuyas fechas coinciden con las de la URL (si no coincide ninguno, es un rango a medida)
    const rangoActivo: Rango | null =
        !filtrosUrl.fecha_desde && !filtrosUrl.fecha_hasta
            ? 'todo'
            : (RANGOS.find((r) => {
                  const f = fechasDe(r.k);
                  return r.k !== 'todo' && f.desde === filtrosUrl.fecha_desde && f.hasta === filtrosUrl.fecha_hasta;
              })?.k ?? null);

    // ── Estado (segmentado): ids buscados por código ─────────────
    const idEstado = (codigo: string) => datos.estados.find((e) => e.codigo === codigo)?.id;
    const idAprobado = idEstado('APROBADO');
    const idAnulado = idEstado('ANULADO');
    const estadoActivo: 'todas' | 'aprobadas' | 'anuladas' | null = !filtrosUrl.estado_documento_id
        ? 'todas'
        : String(filtrosUrl.estado_documento_id) === String(idAprobado)
          ? 'aprobadas'
          : String(filtrosUrl.estado_documento_id) === String(idAnulado)
            ? 'anuladas'
            : null;
    const elegirEstado = (k: 'todas' | 'aprobadas' | 'anuladas') =>
        aplicar({ estado_documento_id: k === 'todas' ? '' : String((k === 'aprobadas' ? idAprobado : idAnulado) ?? '') });

    // ── Chips de filtros activos ─────────────────────────────────
    const nombreDe = <T extends { id: unknown }>(lista: T[], id: unknown, campo: (x: T) => string) => {
        const encontrado = lista.find((x) => String(x.id) === String(id));
        return encontrado ? campo(encontrado) : 'Desconocido';
    };
    const chips: Array<{ clave: string; texto: string; quitar: () => void }> = [];
    if (filtrosUrl.id) chips.push({ clave: 'id', texto: `ID ${filtrosUrl.id}`, quitar: () => aplicar({ id: '' }) });
    if (filtrosUrl.q) chips.push({ clave: 'q', texto: `“${filtrosUrl.q}”`, quitar: () => aplicar({ q: '' }) });
    if (filtrosUrl.proveedor_id)
        chips.push({
            clave: 'proveedor_id',
            texto: `Proveedor: ${nombreDe(datos.proveedores, filtrosUrl.proveedor_id, (p) => p.nombre)}`,
            quitar: () => aplicar({ proveedor_id: '' }),
        });
    if (filtrosUrl.estado_documento_id)
        chips.push({
            clave: 'estado',
            texto: `Estado: ${nombreDe(datos.estados, filtrosUrl.estado_documento_id, (e) => e.nombre)}`,
            quitar: () => aplicar({ estado_documento_id: '' }),
        });
    if (filtrosUrl.tipo_pago_id)
        chips.push({
            clave: 'tipo_pago_id',
            texto: `Pago: ${nombreDe(datos.tipos_pago, filtrosUrl.tipo_pago_id, (t) => t.nombre)}`,
            quitar: () => aplicar({ tipo_pago_id: '' }),
        });
    if (filtrosUrl.moneda_id)
        chips.push({
            clave: 'moneda_id',
            texto: `Moneda: ${nombreDe(datos.monedas, filtrosUrl.moneda_id, (m) => m.codigo)}`,
            quitar: () => aplicar({ moneda_id: '' }),
        });
    if (filtrosUrl.usuario_id)
        chips.push({
            clave: 'usuario_id',
            texto: `Creada por: ${nombreDe(datos.usuarios ?? [], filtrosUrl.usuario_id, (u) => u.name)}`,
            quitar: () => aplicar({ usuario_id: '' }),
        });
    if (filtrosUrl.monto_min !== undefined && filtrosUrl.monto_min !== '')
        chips.push({ clave: 'monto_min', texto: `Monto ≥ ${filtrosUrl.monto_min}`, quitar: () => aplicar({ monto_min: '' }) });
    if (filtrosUrl.monto_max !== undefined && filtrosUrl.monto_max !== '')
        chips.push({ clave: 'monto_max', texto: `Monto ≤ ${filtrosUrl.monto_max}`, quitar: () => aplicar({ monto_max: '' }) });
    if (filtrosUrl.con_factura)
        chips.push({
            clave: 'con_factura',
            texto: filtrosUrl.con_factura === 'si' ? 'Con factura' : 'Sin factura',
            quitar: () => aplicar({ con_factura: '' }),
        });
    if (filtrosUrl.fecha_desde || filtrosUrl.fecha_hasta)
        chips.push({
            clave: 'fechas',
            texto:
                filtrosUrl.fecha_desde && filtrosUrl.fecha_hasta
                    ? filtrosUrl.fecha_desde === filtrosUrl.fecha_hasta
                        ? mostrarFecha(filtrosUrl.fecha_desde)
                        : `${mostrarFecha(filtrosUrl.fecha_desde)} – ${mostrarFecha(filtrosUrl.fecha_hasta)}`
                    : filtrosUrl.fecha_desde
                      ? `Desde ${mostrarFecha(filtrosUrl.fecha_desde)}`
                      : `Hasta ${mostrarFecha(filtrosUrl.fecha_hasta as string)}`,
            quitar: () => elegirRango('todo'),
        });

    // Filtros del panel (estado y período ya se ven en la barra principal)
    const enPanel = [
        filtrosUrl.proveedor_id,
        filtrosUrl.tipo_pago_id,
        filtrosUrl.moneda_id,
        filtrosUrl.usuario_id,
        filtrosUrl.monto_min,
        filtrosUrl.monto_max,
        filtrosUrl.con_factura,
        rangoActivo === null ? filtrosUrl.fecha_desde || filtrosUrl.fecha_hasta : undefined,
    ].filter((v) => v !== undefined && v !== '' && v !== null).length;

    return (
        <div className={cn('rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900', className)}>
            {/* Barra principal */}
            <form onSubmit={buscar} className="flex flex-wrap items-center gap-2 p-3">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        placeholder="Buscar por ID, número, factura o proveedor"
                        title="Un número solo busca por ID de compra; un texto busca en número, factura y proveedor"
                        className={cn(INPUT, 'pl-9')}
                    />
                </div>

                <Segmentado
                    opciones={[
                        { k: 'todas', t: 'Todas' },
                        { k: 'aprobadas', t: 'Aprobadas' },
                        { k: 'anuladas', t: 'Anuladas' },
                    ]}
                    activo={estadoActivo}
                    onChange={elegirEstado}
                />

                <Segmentado opciones={RANGOS} activo={rangoActivo} onChange={elegirRango} />

                <button
                    type="button"
                    onClick={() => setAbierto((v) => !v)}
                    aria-expanded={abierto}
                    className={cn(
                        BTN,
                        abierto && 'border-blue-200 bg-blue-50/80 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
                    )}
                >
                    <SlidersHorizontal className="h-4 w-4" />
                    Filtros
                    {enPanel > 0 && (
                        <span className="rounded-full bg-blue-600 px-1.5 text-[11px] font-semibold text-white tabular-nums dark:bg-blue-500">
                            {enPanel}
                        </span>
                    )}
                </button>

                <button
                    type="submit"
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-3 text-sm font-medium text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400"
                >
                    <Search className="h-4 w-4" />
                    Buscar
                </button>
            </form>

            {/* Panel de filtros: cada campo se aplica al cambiarlo */}
            {abierto && (
                <div className="border-t border-blue-100 bg-blue-50/40 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Campo etiqueta="Proveedor" htmlFor="proveedor_id">
                            <SearchSelect
                                id="proveedor_id"
                                placeholder="Todos"
                                value={filtrosUrl.proveedor_id || ''}
                                options={datos.proveedores.map((p) => ({ value: p.id, label: p.nombre }))}
                                onChange={(v) => aplicar({ proveedor_id: valorSelect(v) })}
                                allowClear
                                emptyText="No hay proveedores"
                            />
                        </Campo>
                        <Campo etiqueta="Tipo de pago" htmlFor="tipo_pago_id">
                            <SearchSelect
                                id="tipo_pago_id"
                                placeholder="Todos"
                                value={filtrosUrl.tipo_pago_id || ''}
                                options={datos.tipos_pago.map((t) => ({ value: t.id, label: t.nombre }))}
                                onChange={(v) => aplicar({ tipo_pago_id: valorSelect(v) })}
                                allowClear
                                emptyText="No hay tipos de pago"
                            />
                        </Campo>
                        <Campo etiqueta="Creada por" htmlFor="usuario_id">
                            <SearchSelect
                                id="usuario_id"
                                placeholder="Todos"
                                value={filtrosUrl.usuario_id || ''}
                                options={(datos.usuarios ?? []).map((u) => ({ value: u.id, label: u.name }))}
                                onChange={(v) => aplicar({ usuario_id: valorSelect(v) })}
                                allowClear
                                emptyText="No hay usuarios"
                            />
                        </Campo>
                        <Campo etiqueta="Factura" htmlFor="con_factura">
                            <select
                                id="con_factura"
                                value={filtrosUrl.con_factura || ''}
                                onChange={(e) => aplicar({ con_factura: e.target.value })}
                                className={INPUT}
                            >
                                <option value="">Todas</option>
                                <option value="si">Con número de factura</option>
                                <option value="no">Sin número de factura</option>
                            </select>
                        </Campo>
                        <Campo etiqueta="Monto mínimo" htmlFor="monto_min">
                            <input
                                id="monto_min"
                                type="number"
                                min={0}
                                step="any"
                                placeholder="0"
                                value={montoMin}
                                onChange={(e) => setMontoMin(e.target.value)}
                                onBlur={aplicarMonto}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        aplicarMonto();
                                    }
                                }}
                                className={cn(INPUT, 'tabular-nums')}
                            />
                        </Campo>
                        <Campo etiqueta="Monto máximo" htmlFor="monto_max">
                            <input
                                id="monto_max"
                                type="number"
                                min={0}
                                step="any"
                                placeholder="Sin límite"
                                value={montoMax}
                                onChange={(e) => setMontoMax(e.target.value)}
                                onBlur={aplicarMonto}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        aplicarMonto();
                                    }
                                }}
                                className={cn(INPUT, 'tabular-nums')}
                            />
                        </Campo>
                        <Campo etiqueta="Fecha desde" htmlFor="fecha_desde">
                            <input
                                id="fecha_desde"
                                type="date"
                                value={fechaDesde}
                                max={fechaHasta || undefined}
                                onChange={(e) => cambiarFecha('fecha_desde', e.target.value)}
                                className={INPUT}
                            />
                        </Campo>
                        <Campo etiqueta="Fecha hasta" htmlFor="fecha_hasta">
                            <input
                                id="fecha_hasta"
                                type="date"
                                value={fechaHasta}
                                min={fechaDesde || undefined}
                                onChange={(e) => cambiarFecha('fecha_hasta', e.target.value)}
                                className={INPUT}
                            />
                        </Campo>
                    </div>

                    {(rangoMontoInvalido || montoNegativo || rangoFechasInvalido) && (
                        <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
                            {montoNegativo
                                ? 'Los montos no pueden ser negativos.'
                                : rangoMontoInvalido
                                  ? 'El monto mínimo no puede ser mayor que el máximo.'
                                  : 'La fecha "desde" no puede ser posterior a la fecha "hasta".'}
                        </p>
                    )}

                    <div className="mt-3 flex justify-end gap-2">
                        <button type="button" onClick={limpiarTodo} className={BTN}>
                            <RotateCcw className="h-4 w-4" />
                            Restablecer
                        </button>
                        <button type="button" onClick={() => setAbierto(false)} className={BTN}>
                            <X className="h-4 w-4" />
                            Cerrar
                        </button>
                    </div>
                </div>
            )}

            {/* Filtros activos: quitar uno aplica al instante */}
            {chips.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 px-3 py-2 dark:border-slate-800">
                    {chips.map((c) => (
                        <span
                            key={c.clave}
                            className="inline-flex items-center gap-1 rounded-md bg-blue-50 py-0.5 pr-0.5 pl-2 text-xs text-blue-700 ring-1 ring-blue-200 ring-inset dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/20"
                        >
                            {c.texto}
                            <button
                                type="button"
                                onClick={c.quitar}
                                className="rounded p-0.5 text-blue-500/70 hover:bg-blue-100 hover:text-blue-800 dark:text-blue-300/70 dark:hover:bg-blue-500/20 dark:hover:text-blue-200"
                                aria-label={`Quitar filtro ${c.texto}`}
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </span>
                    ))}
                    <button
                        type="button"
                        onClick={limpiarTodo}
                        className="ml-1 text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                    >
                        Limpiar todo
                    </button>
                </div>
            )}
        </div>
    );
}
