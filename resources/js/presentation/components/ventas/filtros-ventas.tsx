import type { DatosParaFiltrosVentas, FiltrosVentas } from '@/domain/entities/ventas';
import ventasService from '@/infrastructure/services/ventas.service';
import { format, startOfMonth, subDays } from 'date-fns';
import { Check, CreditCard, HandCoins, Search, SlidersHorizontal, Store, Truck, UserRound, Wallet, X } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import DynamicSearchSelect from '../form-sections/DynamicSearchSelect';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';

interface FiltrosVentasProps {
    filtros: FiltrosVentas;
    datosParaFiltros?: DatosParaFiltrosVentas;
    onFiltrosChange?: (filtros: FiltrosVentas) => void;
    /** Caja abierta del usuario (null si no tiene) */
    miCaja?: { apertura_id: number; nombre: string | null; desde: string } | null;
}

interface Usuario {
    id: number;
    name: string;
}

interface ClienteResumen {
    id: number;
    nombre?: string;
    name?: string;
}

const LABEL = 'mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300';
const INPUT =
    'h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/20';
const SEGMENTO = 'h-7 rounded px-2.5 text-xs font-medium transition';
const SEGMENTO_ON = 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 dark:from-blue-500 dark:to-indigo-500';
const ICONO_BTN = 'inline-flex h-7 w-7 items-center justify-center rounded transition';
const SEGMENTO_OFF = 'text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300';

/** Fecha local YYYY-MM-DD (evita el corrimiento de toISOString, que usa UTC). */
const diaLocal = (d: Date) => format(d, 'yyyy-MM-dd');

/** "2026-12-06" → "06/12" sin pasar por Date (no hay corrimiento de zona horaria). */
const fmtCorta = (iso?: string | null) => {
    if (!iso) return '';
    const [y, m, d] = iso.slice(0, 10).split('-');
    return d && m ? `${d}/${m}${y !== String(new Date().getFullYear()) ? `/${y.slice(2)}` : ''}` : iso;
};

export default function FiltrosVentasComponent({ filtros: filtrosIniciales, datosParaFiltros, onFiltrosChange, miCaja = null }: FiltrosVentasProps) {
    const [filtros, setFiltros] = useState<FiltrosVentas>(filtrosIniciales);
    const [busqueda, setBusqueda] = useState<string>(String(filtrosIniciales.search ?? filtrosIniciales.numero ?? filtrosIniciales.id ?? ''));

    // Usuario creador: búsqueda remota
    const [usuariosBusqueda, setUsuariosBusqueda] = useState<Usuario[]>([]);
    const [usuarioSearching, setUsuarioSearching] = useState(false);
    const [usuarioSearch, setUsuarioSearch] = useState('');
    const [usuarioSeleccionado, setUsuarioSeleccionado] = useState<Usuario | null>(null);

    // Cliente que llega por URL (p. ej. desde la ficha del cliente): solo para mostrar su nombre en el chip
    const [clienteUrl, setClienteUrl] = useState<ClienteResumen | null>(null);

    const datos = {
        estados_documento: datosParaFiltros?.estados_documento || [],
        monedas: datosParaFiltros?.monedas || [],
        tipos_pago: datosParaFiltros?.tipos_pago || [],
        preventistas: datosParaFiltros?.preventistas || [],
    };

    const idEstado = (codigo: string, porDefecto: number) =>
        Number(datos.estados_documento.find((e) => e.codigo?.toUpperCase() === codigo)?.id ?? porDefecto);
    const ID_APROBADO = idEstado('APROBADO', 3);
    const ID_ANULADO = idEstado('ANULADO', 5);
    const tipoCredito = datos.tipos_pago.find((t) => (t.codigo || t.nombre || '').toUpperCase().replace('É', 'E') === 'CREDITO');
    const sinCredito = Boolean(tipoCredito && Number(filtros.excluir_tipo_pago_id) === Number(tipoCredito.id));

    /** Valor del selector de pago: "" (todos), "<id>" (solo ese tipo) o "-<id>" (todos menos ese tipo). */
    const valorPago = filtros.excluir_tipo_pago_id ? `-${filtros.excluir_tipo_pago_id}` : filtros.tipo_pago_id ? String(filtros.tipo_pago_id) : '';
    const cambiosPago = (valor: string): Partial<FiltrosVentas> =>
        valor.startsWith('-')
            ? { tipo_pago_id: null, excluir_tipo_pago_id: Number(valor.slice(1)) }
            : { tipo_pago_id: valor ? Number(valor) : null, excluir_tipo_pago_id: null };

    const tieneAvanzados = Boolean(
        filtros.id_desde ||
            filtros.id_hasta ||
            filtros.usuario_id ||
            filtros.tipo_pago_id ||
            filtros.excluir_tipo_pago_id ||
            filtros.preventista_id ||
            filtros.monto_min ||
            filtros.monto_max,
    );
    const [mostrarAvanzados, setMostrarAvanzados] = useState(tieneAvanzados);

    useEffect(() => {
        if (!filtrosIniciales.cliente_id || clienteUrl) return;
        fetch(`/api/ventas/clientes/${Number(filtrosIniciales.cliente_id)}`)
            .then((r) => r.json())
            .then((data) => data?.success && data.data && setClienteUrl(data.data))
            .catch(() => undefined);
    }, [filtrosIniciales.cliente_id, clienteUrl]);

    useEffect(() => {
        if (!filtrosIniciales.usuario_id || usuarioSeleccionado) return;
        fetch(`/api/ventas/usuarios/${Number(filtrosIniciales.usuario_id)}`)
            .then((r) => r.json())
            .then((data) => data?.success && data.data && setUsuarioSeleccionado(data.data))
            .catch(() => undefined);
    }, [filtrosIniciales.usuario_id, usuarioSeleccionado]);

    const handleSearchUsuarios = async (query: string) => {
        setUsuarioSearch(query);
        if (query.length < 2) {
            setUsuariosBusqueda([]);
            return;
        }
        setUsuarioSearching(true);
        try {
            const response = await fetch(`/api/ventas/search/usuarios?q=${encodeURIComponent(query)}&limit=20`);
            const data = await response.json();
            if (data.success) setUsuariosBusqueda(data.data);
        } catch (error) {
            console.error('Error buscando usuarios:', error);
        } finally {
            setUsuarioSearching(false);
        }
    };

    const set = (campo: keyof FiltrosVentas, valor: string | number | null | undefined) => setFiltros((f) => ({ ...f, [campo]: valor }));

    /**
     * Sin fechas el backend muestra solo HOY. Si el usuario dejó ambas fechas vacías a propósito,
     * se envía `todas_fechas` para que cargue todas las ventas.
     */
    const marcarFechas = (f: FiltrosVentas): FiltrosVentas => ({ ...f, todas_fechas: !f.fecha_desde && !f.fecha_hasta ? 1 : undefined });

    /** Envía los filtros al backend. La búsqueda principal viaja como `search` (folio, número o cliente). */
    const aplicar = (cambios: Partial<FiltrosVentas> = {}) => {
        const texto = busqueda.trim();
        const finales = marcarFechas({ ...filtros, id: undefined, numero: undefined, search: texto || undefined, ...cambios });
        setFiltros(finales);
        onFiltrosChange?.(finales);
    };

    const limpiar = () => {
        setBusqueda('');
        setUsuarioSeleccionado(null);
        setUsuarioSearch('');
        setClienteUrl(null);
        ventasService.clearFilters();
    };

    // ── Atajos ───────────────────────────────────────────────
    const estadoActual = Number(filtros.estado_documento_id) || null;
    const hoy = diaLocal(new Date());
    const rangos = [
        { clave: 'hoy', etiqueta: 'Hoy', desde: hoy, hasta: hoy },
        { clave: 'ayer', etiqueta: 'Ayer', desde: diaLocal(subDays(new Date(), 1)), hasta: diaLocal(subDays(new Date(), 1)) },
        { clave: '7d', etiqueta: '7 días', desde: diaLocal(subDays(new Date(), 6)), hasta: hoy },
        { clave: 'mes', etiqueta: 'Este mes', desde: diaLocal(startOfMonth(new Date())), hasta: hoy },
        { clave: 'todo', etiqueta: 'Todo', desde: undefined, hasta: undefined },
    ];
    const rangoActivo =
        !filtros.fecha_desde && !filtros.fecha_hasta
            ? 'todo'
            : rangos.find((r) => r.desde && r.desde === filtros.fecha_desde && r.hasta === filtros.fecha_hasta)?.clave;

    // ── Chips de filtros activos ─────────────────────────────
    const chips: Array<{ clave: string; etiqueta: string; quitar: Partial<FiltrosVentas> }> = [];
    if (filtrosIniciales.search || filtrosIniciales.numero || filtrosIniciales.id) {
        chips.push({
            clave: 'search',
            etiqueta: `“${filtrosIniciales.search ?? filtrosIniciales.numero ?? `#${filtrosIniciales.id}`}”`,
            quitar: { search: undefined, id: undefined, numero: undefined },
        });
    }
    if (filtrosIniciales.cliente_id) {
        chips.push({
            clave: 'cliente',
            etiqueta: `Cliente: ${clienteUrl?.nombre ?? clienteUrl?.name ?? `#${filtrosIniciales.cliente_id}`}`,
            quitar: { cliente_id: null },
        });
    }
    if (filtrosIniciales.fecha_desde || filtrosIniciales.fecha_hasta) {
        const d = filtrosIniciales.fecha_desde;
        const h = filtrosIniciales.fecha_hasta;
        chips.push({
            clave: 'fecha',
            etiqueta: d === h ? `Fecha: ${fmtCorta(d)}` : `Fecha: ${fmtCorta(d) || '…'} – ${fmtCorta(h) || '…'}`,
            quitar: { fecha_desde: undefined, fecha_hasta: undefined },
        });
    }
    if (filtrosIniciales.id_desde || filtrosIniciales.id_hasta) {
        chips.push({
            clave: 'folios',
            etiqueta: `Folios ${filtrosIniciales.id_desde ?? '…'}–${filtrosIniciales.id_hasta ?? '…'}`,
            quitar: { id_desde: null, id_hasta: null },
        });
    }
    if (filtrosIniciales.estado_documento_id) {
        const e = datos.estados_documento.find((x) => Number(x.id) === Number(filtrosIniciales.estado_documento_id));
        chips.push({
            clave: 'estado',
            etiqueta: `Estado: ${e?.nombre ?? filtrosIniciales.estado_documento_id}`,
            quitar: { estado_documento_id: undefined },
        });
    }
    if (filtrosIniciales.tipo_pago_id) {
        const t = datos.tipos_pago.find((x) => Number(x.id) === Number(filtrosIniciales.tipo_pago_id));
        chips.push({ clave: 'pago', etiqueta: `Pago: ${t?.nombre ?? filtrosIniciales.tipo_pago_id}`, quitar: { tipo_pago_id: null } });
    }
    if (filtrosIniciales.excluir_tipo_pago_id) {
        const t = datos.tipos_pago.find((x) => Number(x.id) === Number(filtrosIniciales.excluir_tipo_pago_id));
        chips.push({
            clave: 'pago-excluir',
            etiqueta: `Pago: todos menos ${t?.nombre ?? filtrosIniciales.excluir_tipo_pago_id}`,
            quitar: { excluir_tipo_pago_id: null },
        });
    }
    if (filtrosIniciales.por_cobrar) {
        chips.push({
            clave: 'por-cobrar',
            etiqueta: filtrosIniciales.por_cobrar === 'todas' ? 'Con cuenta por cobrar' : 'Por cobrar',
            quitar: { por_cobrar: null },
        });
    }
    if (filtrosIniciales.usuario_id) {
        chips.push({
            clave: 'usuario',
            etiqueta: `Creada por: ${usuarioSeleccionado?.name ?? `#${filtrosIniciales.usuario_id}`}`,
            quitar: { usuario_id: null },
        });
    }
    if (filtrosIniciales.preventista_id) {
        const p = datos.preventistas.find((x) => Number(x.id) === Number(filtrosIniciales.preventista_id));
        chips.push({
            clave: 'preventista',
            etiqueta: `Preventista: ${p?.name ?? filtrosIniciales.preventista_id}`,
            quitar: { preventista_id: null },
        });
    }
    if (filtrosIniciales.tipo_venta) {
        chips.push({
            clave: 'tipo-venta',
            etiqueta: `Entrega: ${filtrosIniciales.tipo_venta === 'delivery' ? 'Delivery' : 'Presencial'}`,
            quitar: { tipo_venta: null },
        });
    }
    if (filtrosIniciales.mis_ventas === 'caja') {
        chips.push({
            clave: 'mis-ventas',
            etiqueta: miCaja ? `Mi caja: ${miCaja.nombre ?? ''} · desde ${miCaja.desde}` : 'Mi caja (sin caja abierta)',
            quitar: { mis_ventas: null },
        });
    } else if (filtrosIniciales.mis_ventas === 'usuario') {
        chips.push({ clave: 'mis-ventas', etiqueta: 'Mis ventas', quitar: { mis_ventas: null } });
    }
    if (filtrosIniciales.monto_min || filtrosIniciales.monto_max) {
        chips.push({
            clave: 'monto',
            etiqueta: `Monto ${filtrosIniciales.monto_min ?? '0'}–${filtrosIniciales.monto_max ?? '∞'}`,
            quitar: { monto_min: undefined, monto_max: undefined },
        });
    }

    const quitarChip = (clave: string, quitar: Partial<FiltrosVentas>) => {
        if (clave === 'search') setBusqueda('');
        if (clave === 'usuario') setUsuarioSeleccionado(null);
        if (clave === 'cliente') setClienteUrl(null);
        const finales = marcarFechas({ ...filtros, ...quitar });
        if (clave !== 'search') finales.search = busqueda.trim() || undefined;
        setFiltros(finales);
        onFiltrosChange?.(finales);
    };

    const cantidadAvanzados = [
        filtros.id_desde || filtros.id_hasta,
        filtros.usuario_id,
        filtros.tipo_pago_id || filtros.excluir_tipo_pago_id,
        filtros.preventista_id,
    ].filter(Boolean).length;
    const soloHoyPorDefecto = rangoActivo === 'hoy' && chips.length === 1;

    return (
        <div className="relative z-10 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {/* Barra principal */}
            <div className="flex flex-wrap items-center gap-2 p-2">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                        type="search"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                aplicar();
                            }
                        }}
                        placeholder="Folio, número, cliente, NIT o teléfono…"
                        className={`${INPUT} pl-8`}
                        aria-label="Buscar ventas"
                    />
                </div>

                <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-950" role="radiogroup" aria-label="Estado">
                    {[
                        { id: null, etiqueta: 'Todas' },
                        { id: ID_APROBADO, etiqueta: 'Aprobadas' },
                        { id: ID_ANULADO, etiqueta: 'Anuladas' },
                    ].map((op) => (
                        <button
                            key={op.etiqueta}
                            type="button"
                            role="radio"
                            aria-checked={estadoActual === op.id}
                            onClick={() => aplicar({ estado_documento_id: op.id ?? undefined })}
                            className={`${SEGMENTO} ${estadoActual === op.id ? SEGMENTO_ON : SEGMENTO_OFF}`}
                        >
                            {op.etiqueta}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-950" role="radiogroup" aria-label="Periodo">
                    {rangos.map((r) => (
                        <button
                            key={r.clave}
                            type="button"
                            role="radio"
                            aria-checked={rangoActivo === r.clave}
                            onClick={() => aplicar({ fecha_desde: r.desde, fecha_hasta: r.hasta })}
                            className={`${SEGMENTO} ${rangoActivo === r.clave ? SEGMENTO_ON : SEGMENTO_OFF}`}
                        >
                            {r.etiqueta}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-950" role="group" aria-label="Tipo de entrega">
                    {(
                        [
                            { valor: 'presencial', etiqueta: 'Presencial', nota: 'el cliente se lleva el pedido en tienda', Icono: Store },
                            { valor: 'delivery', etiqueta: 'Delivery', nota: 'se envía al cliente', Icono: Truck },
                        ] as const
                    ).map(({ valor, etiqueta, nota, Icono }) => {
                        const activo = filtros.tipo_venta === valor;
                        return (
                            <Ayuda key={valor} texto={activo ? 'Clic para quitar este filtro' : `Solo ${etiqueta.toLowerCase()}: ${nota}`}>
                                <button
                                    type="button"
                                    aria-pressed={activo}
                                    onClick={() => aplicar({ tipo_venta: activo ? null : valor })}
                                    className={`${SEGMENTO} inline-flex items-center gap-1.5 ${activo ? SEGMENTO_ON : SEGMENTO_OFF}`}
                                >
                                    <Icono className="h-3.5 w-3.5" />
                                    {etiqueta}
                                </button>
                            </Ayuda>
                        );
                    })}
                </div>

                <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-950" role="group" aria-label="Atajos">
                    {tipoCredito && (
                        <Ayuda
                            texto={
                                sinCredito
                                    ? `Mostrando todo excepto ${tipoCredito.nombre.toLowerCase()} · clic para quitar`
                                    : `Ocultar las ventas a ${tipoCredito.nombre.toLowerCase()}`
                            }
                        >
                            <button
                                type="button"
                                aria-pressed={sinCredito}
                                aria-label={`Sin ${tipoCredito.nombre.toLowerCase()}`}
                                onClick={() =>
                                    aplicar(
                                        sinCredito
                                            ? { excluir_tipo_pago_id: null }
                                            : { tipo_pago_id: null, excluir_tipo_pago_id: Number(tipoCredito.id), por_cobrar: null },
                                    )
                                }
                                className={`${ICONO_BTN} ${sinCredito ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500' : `${SEGMENTO_OFF} [&>svg]:text-blue-500`}`}
                            >
                                <CreditCard className="h-4 w-4" />
                            </button>
                        </Ayuda>
                    )}
                    <DropdownMenu>
                        <Ayuda texto="Cuentas por cobrar: con saldo pendiente o todas, de cualquier fecha">
                            <DropdownMenuTrigger asChild>
                                <button
                                    type="button"
                                    aria-label="Cuentas por cobrar"
                                    className={`${ICONO_BTN} ${
                                        filtros.por_cobrar
                                            ? 'bg-amber-500 text-white shadow-sm dark:text-slate-950'
                                            : `${SEGMENTO_OFF} [&>svg]:text-amber-500`
                                    }`}
                                >
                                    <HandCoins className="h-4 w-4" />
                                </button>
                            </DropdownMenuTrigger>
                        </Ayuda>
                        <DropdownMenuContent align="end" className="w-64">
                            {(
                                [
                                    { valor: 'pendiente', etiqueta: 'Con saldo pendiente', nota: 'Lo que todavía falta cobrar' },
                                    { valor: 'todas', etiqueta: 'Todas las que tienen cuenta', nota: 'Incluye pagadas y anuladas' },
                                ] as const
                            ).map((op) => (
                                <DropdownMenuItem
                                    key={op.valor}
                                    onSelect={() =>
                                        aplicar({
                                            por_cobrar: op.valor,
                                            excluir_tipo_pago_id: null,
                                            // Al activarlo se ven todas las fechas: la deuda puede ser de cualquier día
                                            ...(filtros.por_cobrar ? {} : { fecha_desde: undefined, fecha_hasta: undefined }),
                                        })
                                    }
                                    className="flex items-start gap-2 text-xs"
                                >
                                    <Check className={`mt-0.5 h-3.5 w-3.5 text-amber-500 ${filtros.por_cobrar === op.valor ? '' : 'invisible'}`} />
                                    <span>
                                        <span className="block font-medium">{op.etiqueta}</span>
                                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">{op.nota}</span>
                                    </span>
                                </DropdownMenuItem>
                            ))}
                            {filtros.por_cobrar && (
                                <DropdownMenuItem onSelect={() => aplicar({ por_cobrar: null })} className="gap-2 text-xs">
                                    <X className="h-3.5 w-3.5" /> Quitar este filtro
                                </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                    <Ayuda
                        texto={
                            miCaja
                                ? filtros.mis_ventas === 'caja'
                                    ? 'Mostrando las ventas de tu caja abierta · clic para quitar'
                                    : `Mi caja: ventas registradas en tu caja abierta (${miCaja.nombre ?? 'caja'}, desde ${miCaja.desde})`
                                : 'Mi caja: no tienes una caja abierta'
                        }
                    >
                        <span className="inline-flex">
                            <button
                                type="button"
                                aria-pressed={filtros.mis_ventas === 'caja'}
                                aria-label="Mi caja"
                                disabled={!miCaja && filtros.mis_ventas !== 'caja'}
                                onClick={() =>
                                    aplicar(
                                        filtros.mis_ventas === 'caja'
                                            ? { mis_ventas: null }
                                            : { mis_ventas: 'caja', fecha_desde: undefined, fecha_hasta: undefined }, // toda la caja, sin importar el día
                                    )
                                }
                                className={`${ICONO_BTN} disabled:cursor-not-allowed disabled:opacity-40 ${
                                    filtros.mis_ventas === 'caja'
                                        ? 'bg-emerald-600 text-white shadow-sm dark:bg-emerald-500 dark:text-slate-950'
                                        : `${SEGMENTO_OFF} [&>svg]:text-emerald-500`
                                }`}
                            >
                                <Wallet className="h-4 w-4" />
                            </button>
                        </span>
                    </Ayuda>
                    <Ayuda
                        texto={
                            filtros.mis_ventas === 'usuario'
                                ? 'Mostrando solo tus ventas · clic para quitar'
                                : 'Mis ventas: solo las ventas que hiciste tú (respeta el periodo elegido)'
                        }
                    >
                        <button
                            type="button"
                            aria-pressed={filtros.mis_ventas === 'usuario'}
                            aria-label="Mis ventas"
                            onClick={() => aplicar({ mis_ventas: filtros.mis_ventas === 'usuario' ? null : 'usuario' })}
                            className={`${ICONO_BTN} ${
                                filtros.mis_ventas === 'usuario'
                                    ? 'bg-violet-600 text-white shadow-sm dark:bg-violet-500'
                                    : `${SEGMENTO_OFF} [&>svg]:text-violet-500`
                            }`}
                        >
                            <UserRound className="h-4 w-4" />
                        </button>
                    </Ayuda>
                </div>

                <div className="ml-auto flex items-center gap-1.5">
                    <Ayuda
                        texto={
                            mostrarAvanzados
                                ? 'Ocultar filtros avanzados'
                                : 'Más filtros: fechas exactas, folios, tipo de pago, usuario, preventista, monto'
                        }
                    >
                        <button
                            type="button"
                            onClick={() => setMostrarAvanzados((v) => !v)}
                            aria-expanded={mostrarAvanzados}
                            aria-label="Filtros avanzados"
                            className={`relative inline-flex h-8 w-8 items-center justify-center rounded-md border transition ${
                                mostrarAvanzados
                                    ? 'border-blue-200 bg-blue-50/80 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`}
                        >
                            <SlidersHorizontal className="h-4 w-4" />
                            {cantidadAvanzados > 0 && (
                                <span className="absolute -top-1.5 -right-1.5 rounded-full bg-blue-600 px-1.5 text-[10px] leading-4 text-white tabular-nums dark:bg-blue-500">
                                    {cantidadAvanzados}
                                </span>
                            )}
                        </button>
                    </Ayuda>
                    <Ayuda texto="Buscar con los filtros actuales (Enter)">
                        <button
                            type="button"
                            onClick={() => aplicar()}
                            aria-label="Buscar"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400"
                        >
                            <Search className="h-4 w-4" />
                        </button>
                    </Ayuda>
                </div>
            </div>

            {/* Panel de filtros avanzados */}
            {mostrarAvanzados && (
                <div className="grid grid-cols-2 gap-3 border-t border-blue-100 bg-blue-50/40 p-3 md:grid-cols-4 xl:grid-cols-7 dark:border-slate-800 dark:bg-slate-950/40">
                    <div>
                        <label className={LABEL} htmlFor="fv-desde">
                            Fecha desde
                        </label>
                        <input
                            id="fv-desde"
                            type="date"
                            className={INPUT}
                            value={filtros.fecha_desde || ''}
                            onChange={(e) => set('fecha_desde', e.target.value || undefined)}
                        />
                    </div>
                    <div>
                        <label className={LABEL} htmlFor="fv-hasta">
                            Fecha hasta
                        </label>
                        <input
                            id="fv-hasta"
                            type="date"
                            className={INPUT}
                            value={filtros.fecha_hasta || ''}
                            onChange={(e) => set('fecha_hasta', e.target.value || undefined)}
                        />
                    </div>
                    <div>
                        <label className={LABEL} htmlFor="fv-id-desde">
                            Folio desde
                        </label>
                        <input
                            id="fv-id-desde"
                            type="number"
                            min={1}
                            className={`${INPUT} tabular-nums`}
                            value={filtros.id_desde || ''}
                            onChange={(e) => set('id_desde', e.target.value ? Number(e.target.value) : null)}
                            onKeyDown={(e) => e.key === 'Enter' && aplicar()}
                        />
                    </div>
                    <div>
                        <label className={LABEL} htmlFor="fv-id-hasta">
                            Folio hasta
                        </label>
                        <input
                            id="fv-id-hasta"
                            type="number"
                            min={1}
                            className={`${INPUT} tabular-nums`}
                            value={filtros.id_hasta || ''}
                            onChange={(e) => set('id_hasta', e.target.value ? Number(e.target.value) : null)}
                            onKeyDown={(e) => e.key === 'Enter' && aplicar()}
                        />
                    </div>
                    <div>
                        <label className={LABEL} htmlFor="fv-pago">
                            Tipo de pago
                        </label>
                        <select
                            id="fv-pago"
                            className={INPUT}
                            value={valorPago}
                            onChange={(e) => setFiltros((f) => ({ ...f, ...cambiosPago(e.target.value) }))}
                        >
                            <option value="">Todos</option>
                            {tipoCredito && <option value={`-${tipoCredito.id}`}>Todos menos {tipoCredito.nombre}</option>}
                            <optgroup label="Solo">
                                {datos.tipos_pago.map((t) => (
                                    <option key={t.id} value={t.id}>
                                        {t.nombre}
                                    </option>
                                ))}
                            </optgroup>
                        </select>
                    </div>
                    <div>
                        <label className={LABEL} htmlFor="fv-preventista">
                            Preventista
                        </label>
                        <select
                            id="fv-preventista"
                            className={INPUT}
                            value={filtros.preventista_id || ''}
                            onChange={(e) => set('preventista_id', e.target.value ? Number(e.target.value) : null)}
                        >
                            <option value="">Todos</option>
                            {datos.preventistas.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <DynamicSearchSelect<Usuario>
                            label="Creada por"
                            placeholder="Buscar usuario…"
                            selectedItem={usuarioSeleccionado}
                            items={usuariosBusqueda}
                            isLoading={usuarioSearching}
                            searchValue={usuarioSearch}
                            onSearch={handleSearchUsuarios}
                            onSelect={(usuario) => {
                                setUsuarioSeleccionado(usuario);
                                set('usuario_id', usuario.id);
                            }}
                            onClear={() => {
                                setUsuarioSeleccionado(null);
                                setUsuarioSearch('');
                                set('usuario_id', null);
                            }}
                            renderItem={(usuario) => usuario.name}
                            getItemId={(usuario) => usuario.id}
                            getDisplayValue={(usuario) => usuario.name}
                        />
                    </div>
                    <div className="col-span-full flex items-center justify-end gap-1.5">
                        <span className="mr-auto text-[11px] text-slate-500 dark:text-slate-400">
                            Los cambios del panel se aplican al pulsar Buscar.
                        </span>
                        <button
                            type="button"
                            onClick={limpiar}
                            className="inline-flex h-8 items-center rounded-md px-2.5 text-xs font-medium text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300"
                        >
                            Restablecer
                        </button>
                        <button
                            type="button"
                            onClick={() => aplicar()}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-3 text-xs font-medium text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400"
                        >
                            Aplicar filtros
                        </button>
                    </div>
                </div>
            )}

            {/* Filtros activos */}
            {chips.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-b-xl border-t border-slate-200 px-3 py-2 dark:border-slate-800">
                    <span className="text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">Filtros</span>
                    {chips.map((c) => (
                        <span
                            key={c.clave}
                            className="inline-flex h-6 items-center gap-1 rounded-md border border-blue-200 bg-blue-50 py-0.5 pr-1 pl-2 text-xs text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300"
                        >
                            {c.etiqueta}
                            <button
                                type="button"
                                onClick={() => quitarChip(c.clave, c.quitar)}
                                className="rounded p-0.5 text-blue-500/70 transition hover:bg-blue-100 hover:text-blue-800 dark:text-blue-300/70 dark:hover:bg-blue-500/20 dark:hover:text-blue-200"
                                aria-label={`Quitar filtro ${c.etiqueta}`}
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </span>
                    ))}
                    {soloHoyPorDefecto ? (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">Sin otros filtros se muestran las ventas de hoy.</span>
                    ) : (
                        <button
                            type="button"
                            onClick={limpiar}
                            className="ml-1 text-xs font-medium text-blue-600 underline-offset-2 hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                        >
                            Limpiar todo
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

/** Tooltip explicativo para botones de solo icono */
function Ayuda({ texto, children }: { texto: string; children: ReactElement }) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>{children}</TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs text-xs">
                {texto}
            </TooltipContent>
        </Tooltip>
    );
}
