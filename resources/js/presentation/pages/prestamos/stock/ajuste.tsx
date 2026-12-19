import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import { useMemo, useRef, useState } from 'react';
import { useToastNotifications } from '@/application/hooks/use-toast-notifications';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { AlertTriangle, ArrowLeft, ChevronDown, ChevronRight, CornerDownRight, Link2, Loader2, Package, Save, SlidersHorizontal, Warehouse } from 'lucide-react';

// ── Estilos (mismo lenguaje visual que inventario/ajuste-tabla) ─────────────

const NUM = 'font-mono tabular-nums tracking-tight';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const EYEBROW = 'text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const TH = 'px-3 py-2 text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400';
const CAMPO =
    'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:ring-sky-500/20';

// ── Columnas de prestable_stock ─────────────────────────────────────────────

const CAMPOS = [
    'cantidad_disponible',
    'cantidad_sin_liquido',
    'cantidad_cliente_deudor',
    'cantidad_cliente_devuelto',
    'cantidad_cliente_dañada',
    'cantidad_evento_deudor',
    'cantidad_evento_devuelto',
    'cantidad_evento_dañada',
    'cantidad_proveedor_acreedor',
    'cantidad_proveedor_devuelto',
    'cantidad_proveedor_dañada',
] as const;

type Campo = (typeof CAMPOS)[number];
type Valores = Record<Campo, number>;
type Tipo = 'clientes' | 'eventos' | 'proveedores';
type GrupoId = 'almacen' | Tipo;
/** entrada/salida: suma o resta la cantidad · fijar: la cantidad es el valor final (conteo físico) */
type Operacion = 'entrada' | 'salida' | 'fijar';
type Destino = 'canastilla' | 'embase';

interface Mov {
    operacion: Operacion;
    /** Cantidad que entra o sale, o valor final si es «fijar»; vacío = sin cambio */
    valor: string;
}
type Movs = Record<Campo, Mov>;

interface FieldDef {
    key: Campo;
    label: string;
    hint?: string;
    dot: string;
}

interface Grupo {
    id: GrupoId;
    label: string;
    fields: FieldDef[];
}

const GRUPOS: Record<GrupoId, Grupo> = {
    almacen: {
        id: 'almacen',
        label: 'En almacén',
        fields: [
            { key: 'cantidad_disponible', label: 'Disponible', hint: 'con líquido', dot: 'bg-emerald-500' },
            { key: 'cantidad_sin_liquido', label: 'Sin líquido', hint: 'vacíos', dot: 'bg-slate-400' },
        ],
    },
    clientes: {
        id: 'clientes',
        label: 'Clientes',
        fields: [
            { key: 'cantidad_cliente_deudor', label: 'Prestado', hint: 'me deben', dot: 'bg-blue-500' },
            { key: 'cantidad_cliente_devuelto', label: 'Devuelto', hint: 'histórico', dot: 'bg-teal-500' },
            { key: 'cantidad_cliente_dañada', label: 'Dañada', dot: 'bg-red-500' },
        ],
    },
    eventos: {
        id: 'eventos',
        label: 'Eventos',
        fields: [
            { key: 'cantidad_evento_deudor', label: 'Prestado', hint: 'me deben', dot: 'bg-purple-500' },
            { key: 'cantidad_evento_devuelto', label: 'Devuelto', hint: 'histórico', dot: 'bg-teal-500' },
            { key: 'cantidad_evento_dañada', label: 'Dañada', dot: 'bg-red-500' },
        ],
    },
    proveedores: {
        id: 'proveedores',
        label: 'Proveedores',
        fields: [
            { key: 'cantidad_proveedor_acreedor', label: 'Por devolver', hint: 'les debo', dot: 'bg-orange-500' },
            { key: 'cantidad_proveedor_devuelto', label: 'Devuelto', hint: 'histórico', dot: 'bg-teal-500' },
            { key: 'cantidad_proveedor_dañada', label: 'Dañada', dot: 'bg-red-500' },
        ],
    },
};

const FIELD_BY_KEY = Object.fromEntries(
    Object.values(GRUPOS).flatMap((g) => g.fields.map((f) => [f.key, { ...f, grupo: g.label }])),
) as Record<Campo, FieldDef & { grupo: string }>;

const toValores = (src: unknown): Valores =>
    Object.fromEntries(CAMPOS.map((c) => [c, Number((src as Record<string, unknown> | null | undefined)?.[c]) || 0])) as Valores;

const movsVacios = (): Movs => Object.fromEntries(CAMPOS.map((c) => [c, { operacion: 'entrada', valor: '' }])) as Movs;

/** Movimiento necesario para llegar de `actual` a `objetivo` */
const movHacia = (actual: number, objetivo: number): Mov =>
    objetivo === actual ? { operacion: 'entrada', valor: '' } : { operacion: objetivo > actual ? 'entrada' : 'salida', valor: String(Math.abs(objetivo - actual)) };

/** Fija la columna en un valor exacto */
const fijarEn = (valor: number): Mov => ({ operacion: 'fijar', valor: String(valor) });

interface Calc {
    nuevo: number;
    delta: number;
    error: string | null;
}

function calcular(actual: number, mov: Mov): Calc {
    const vacio = mov.valor.trim() === '';
    const v = vacio ? 0 : Number(mov.valor);
    let error: string | null = null;
    if (!vacio && (!Number.isFinite(v) || !Number.isInteger(v))) error = 'Debe ser un número entero';
    else if (v < 0) error = 'No puede ser negativo';
    const delta = error || vacio ? 0 : mov.operacion === 'fijar' ? v - actual : mov.operacion === 'entrada' ? v : -v;
    const nuevo = actual + delta;
    if (!error && nuevo < 0) error = `Solo hay ${actual}`;
    return { nuevo, delta, error };
}

// ── Props ───────────────────────────────────────────────────────────────────

interface StockItem extends Partial<Valores> {
    id: number;
    prestable_id: number;
    prestable_nombre: string;
    prestable_codigo: string;
    prestable_tipo: string;
    prestable_capacidad?: number | null;
    almacen_nombre: string;
    almacen_tipo: string;
    /** Calculado desde el stock de productos: disponible debe ser igual a este valor */
    cantidad_con_liquido?: number;
}

interface EmbaseData extends Partial<Valores> {
    id: number;
    prestable_id: number;
    prestable_nombre: string;
    prestable_codigo: string;
    cantidad_con_liquido?: number;
}

interface AjustePageProps {
    prestable_id: number;
    almacen_id: number;
    tipo: Tipo;
    item: StockItem;
    embaseRelacionado?: EmbaseData | null;
    motivosOptions: string[];
}

export default function AjustePage({ prestable_id, almacen_id, tipo, item, embaseRelacionado, motivosOptions }: AjustePageProps) {
    const { showNotification } = useToastNotifications();
    const [motivo, setMotivo] = useState('');
    const [comentarios, setComentarios] = useState('');
    const [actualizarEmbase, setActualizarEmbase] = useState(true);
    const [confirmar, setConfirmar] = useState(false);
    const [guardando, setGuardando] = useState(false);
    const valorRefs = useRef<Record<string, HTMLInputElement | null>>({});

    const esCanastilla = item.prestable_tipo === 'CANASTILLA';
    const mostrarEmbase = !!(embaseRelacionado && esCanastilla);
    const capacidad = Number(item.prestable_capacidad) || 0;
    const embaseAuto = mostrarEmbase && actualizarEmbase && capacidad > 0;
    const volverHref = `/prestamos/stock/${tipo}`;

    const antes = useMemo(() => toValores(item), [item]);
    const embaseAntes = useMemo(() => toValores(embaseRelacionado), [embaseRelacionado]);
    const conLiquido = Number(item.cantidad_con_liquido) || 0;
    const embaseConLiquido = Number(embaseRelacionado?.cantidad_con_liquido) || 0;

    const [movs, setMovs] = useState<Movs>(movsVacios);
    const [embaseMovs, setEmbaseMovs] = useState<Movs>(movsVacios);

    // Grupo del listado actual primero; los demás plegados salvo que tengan cambios
    const ordenGrupos: GrupoId[] = ['almacen', tipo, ...(['clientes', 'eventos', 'proveedores'] as Tipo[]).filter((t) => t !== tipo)];
    const [abiertos, setAbiertos] = useState<Record<GrupoId, boolean>>({
        almacen: true,
        clientes: tipo === 'clientes',
        eventos: tipo === 'eventos',
        proveedores: tipo === 'proveedores',
    });

    // ── Cálculos ──
    const calc = useMemo(
        () => Object.fromEntries(CAMPOS.map((c) => [c, calcular(antes[c], movs[c])])) as Record<Campo, Calc>,
        [antes, movs],
    );
    const embaseCalc = useMemo(() => {
        return Object.fromEntries(
            CAMPOS.map((c) => {
                if (!embaseAuto) return [c, calcular(embaseAntes[c], embaseMovs[c])];
                // Automático: Δ canastilla × capacidad
                const delta = calc[c].delta * capacidad;
                const nuevo = embaseAntes[c] + delta;
                return [c, { nuevo, delta, error: nuevo < 0 ? `Embase: solo hay ${embaseAntes[c]}` : null }];
            }),
        ) as Record<Campo, Calc>;
    }, [embaseAuto, embaseAntes, embaseMovs, calc, capacidad]);

    const valores = Object.fromEntries(CAMPOS.map((c) => [c, calc[c].nuevo])) as Valores;
    const embaseValores = Object.fromEntries(CAMPOS.map((c) => [c, embaseCalc[c].nuevo])) as Valores;

    const cambios = CAMPOS.filter((c) => calc[c].delta !== 0);
    const cambiosEmbase = mostrarEmbase ? CAMPOS.filter((c) => embaseCalc[c].delta !== 0) : [];
    const errores = [
        ...CAMPOS.filter((c) => calc[c].error).map((c) => ({ destino: 'canastilla' as Destino, campo: c, error: calc[c].error! })),
        ...(mostrarEmbase ? CAMPOS.filter((c) => embaseCalc[c].error).map((c) => ({ destino: 'embase' as Destino, campo: c, error: embaseCalc[c].error! })) : []),
    ];
    const totalCambios = cambios.length + cambiosEmbase.length;

    const sumaDeltas = (keys: Campo[], src: Record<Campo, Calc>, signo: 1 | -1) =>
        keys.reduce((s, c) => (src[c].delta * signo > 0 ? s + Math.abs(src[c].delta) : s), 0);
    const entran = sumaDeltas(cambios, calc, 1) + sumaDeltas(cambiosEmbase, embaseCalc, 1);
    const salen = sumaDeltas(cambios, calc, -1) + sumaDeltas(cambiosEmbase, embaseCalc, -1);

    const descuadre = valores.cantidad_disponible !== conLiquido;
    const embaseDescuadre = mostrarEmbase && embaseValores.cantidad_disponible !== embaseConLiquido;

    // ── Acciones ──
    const refKey = (d: Destino, c: Campo) => `${d}-${c}`;
    const setMov = (d: Destino, c: Campo, cambio: Partial<Mov>) =>
        (d === 'canastilla' ? setMovs : setEmbaseMovs)((prev) => ({ ...prev, [c]: { ...prev[c], ...cambio } }));
    const enfocar = (key: string) => setTimeout(() => valorRefs.current[key]?.focus(), 30);

    const igualarDisponible = () => {
        if (descuadre) setMov('canastilla', 'cantidad_disponible', fijarEn(conLiquido));
        if (embaseDescuadre && !embaseAuto) setMov('embase', 'cantidad_disponible', fijarEn(embaseConLiquido));
    };

    // Orden de navegación con Enter (solo filas visibles y editables)
    const ordenInputs: string[] = ordenGrupos.flatMap((g) =>
        GRUPOS[g].fields.flatMap((f) => [refKey('canastilla', f.key), ...(mostrarEmbase && !embaseAuto ? [refKey('embase', f.key)] : [])]),
    );
    const siguiente = (key: string) => {
        const visibles = ordenInputs.filter((k) => valorRefs.current[k]);
        const i = visibles.indexOf(key);
        if (i >= 0 && visibles[i + 1]) valorRefs.current[visibles[i + 1]]?.focus();
    };

    const abrirConfirmacion = () => {
        if (errores.length) {
            const e = errores[0];
            setAbiertos((prev) => ({ ...prev, [grupoDe(e.campo)]: true }));
            showNotification({ title: 'Revisa el ajuste', description: `${FIELD_BY_KEY[e.campo].label}: ${e.error}`, type: 'error' });
            enfocar(refKey(e.destino, e.campo));
            return;
        }
        if (!totalCambios) return;
        setConfirmar(true);
    };

    const guardar = async () => {
        setGuardando(true);
        try {
            // Solo las columnas modificadas: no se pisan cambios hechos por otras operaciones
            const body: Record<string, unknown> = {
                almacen_id,
                motivo: motivo.trim() || null,
                comentarios: comentarios.trim() || null,
                actualizar_embase: cambiosEmbase.length > 0,
                embase_prestable_id: cambiosEmbase.length > 0 ? embaseRelacionado?.prestable_id : null,
            };
            cambios.forEach((c) => (body[c] = valores[c]));
            cambiosEmbase.forEach((c) => (body[`embase_${c}`] = embaseValores[c]));

            const response = await fetch(`/api/prestables/${prestable_id}/stock/ajustar`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify(body),
            });
            const result = await response.json();
            if (!result.success) throw new Error(result.message || 'Error al ajustar el stock');

            showNotification({
                title: 'Ajuste registrado',
                description: cambiosEmbase.length > 0 ? 'Stock de canastilla y embase ajustado' : 'Stock ajustado',
                type: 'success',
            });
            setConfirmar(false);
            router.visit(volverHref);
        } catch (error) {
            showNotification({ title: 'No se pudo registrar el ajuste', description: error instanceof Error ? error.message : 'Error desconocido', type: 'error' });
        } finally {
            setGuardando(false);
        }
    };

    const tipoLabel = GRUPOS[tipo].label;
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Préstamos', href: '/prestamos' },
        { title: `Stock ${tipoLabel}`, href: volverHref },
        { title: 'Ajustar Stock', href: '#' },
    ];

    const enCampo = (v: Valores) => v.cantidad_cliente_deudor + v.cantidad_evento_deudor;

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Ajustar Stock - ${item.prestable_nombre}`} />

            <div className="flex flex-col gap-3 p-3 md:p-4">
                {/* ── Encabezado + datos generales ── */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
                        <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                                <SlidersHorizontal className="h-4.5 w-4.5" />
                            </span>
                            <div className="min-w-0">
                                <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">{item.prestable_nombre}</h1>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                    <Chip>
                                        <span className={NUM}>{item.prestable_codigo}</span>
                                    </Chip>
                                    <Chip tone={esCanastilla ? 'sky' : 'amber'}>
                                        <Package className="h-3 w-3" />
                                        {item.prestable_tipo}
                                        {esCanastilla && capacidad ? ` · ×${capacidad}` : ''}
                                    </Chip>
                                    <Chip>
                                        <Warehouse className="h-3 w-3" />
                                        {item.almacen_nombre}
                                    </Chip>
                                    <Chip tone={item.almacen_tipo === 'Proveedor' ? 'orange' : 'slate'}>{item.almacen_tipo}</Chip>
                                </div>
                            </div>
                        </div>
                        <Link
                            href={volverHref}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.04]"
                        >
                            <ArrowLeft className="h-4 w-4" /> Volver a stock {tipoLabel.toLowerCase()}
                        </Link>
                    </div>

                    <div className="grid gap-4 px-4 py-3 md:grid-cols-2">
                        <div>
                            <label htmlFor="motivo" className={EYEBROW}>
                                Motivo del ajuste <span className="tracking-normal normal-case">(opcional)</span>
                            </label>
                            <input
                                id="motivo"
                                value={motivo}
                                onChange={(e) => setMotivo(e.target.value)}
                                maxLength={255}
                                placeholder="Ej.: conteo físico del 18/12"
                                className={`${CAMPO} mt-1 w-full`}
                            />
                            <div className="mt-1.5 flex flex-wrap gap-1">
                                {motivosOptions.map((m) => (
                                    <button
                                        key={m}
                                        type="button"
                                        onClick={() => setMotivo(m)}
                                        className={`rounded-md border px-1.5 py-0.5 text-[11px] ${
                                            motivo === m
                                                ? 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300'
                                                : 'border-slate-200 text-slate-500 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 dark:border-white/[0.1] dark:text-slate-400 dark:hover:bg-sky-500/10 dark:hover:text-sky-300'
                                        }`}
                                    >
                                        {m}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label htmlFor="comentarios" className={EYEBROW}>
                                Comentarios <span className="tracking-normal normal-case">(opcional)</span>
                            </label>
                            <textarea
                                id="comentarios"
                                value={comentarios}
                                onChange={(e) => setComentarios(e.target.value)}
                                maxLength={500}
                                rows={2}
                                placeholder="Detalles adicionales…"
                                className={`${CAMPO} mt-1 h-auto w-full resize-none py-2`}
                            />
                        </div>
                    </div>
                </section>

                {/* ── KPIs ── */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Kpi
                        label="Disponible (llenos)"
                        dot="bg-emerald-500"
                        antes={antes.cantidad_disponible}
                        ahora={valores.cantidad_disponible}
                        extra={
                            <span className={descuadre ? 'font-semibold text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-400'}>
                                {descuadre ? '≠' : '='} con líquido {conLiquido}
                            </span>
                        }
                    />
                    <Kpi label="Sin líquido (vacíos)" dot="bg-slate-400" antes={antes.cantidad_sin_liquido} ahora={valores.cantidad_sin_liquido} />
                    <Kpi label="En campo (clientes + eventos)" dot="bg-blue-500" antes={enCampo(antes)} ahora={enCampo(valores)} />
                    <Kpi label="Debo a proveedores" dot="bg-orange-500" antes={antes.cantidad_proveedor_acreedor} ahora={valores.cantidad_proveedor_acreedor} />
                </div>

                {(descuadre || embaseDescuadre) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span className="font-semibold">Disponible debe ser igual a con líquido (stock de productos).</span>
                        {descuadre && (
                            <span className={NUM}>
                                {esCanastilla ? 'Canastilla' : 'Embase'}: {valores.cantidad_disponible} vs {conLiquido}
                            </span>
                        )}
                        {embaseDescuadre && (
                            <span className={NUM}>
                                Embase: {embaseValores.cantidad_disponible} vs {embaseConLiquido}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={igualarDisponible}
                            className="ml-auto rounded-md border border-amber-400 bg-white px-2 py-0.5 font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-500/20"
                        >
                            Igualar disponible
                        </button>
                    </div>
                )}

                {/* ── Tabla de ajuste ── */}
                <section className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 px-3 py-2.5 dark:border-white/[0.07]">
                        <span className={EYEBROW}>Columnas de stock</span>
                        {mostrarEmbase && embaseRelacionado && (
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                                    <Link2 className="h-3 w-3" />
                                    {embaseRelacionado.prestable_nombre}
                                </span>
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                    <input
                                        type="checkbox"
                                        checked={actualizarEmbase}
                                        onChange={(e) => setActualizarEmbase(e.target.checked)}
                                        className="h-4 w-4 cursor-pointer rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                                    />
                                    Calcular embase automáticamente
                                    {capacidad > 0 && <span className={`text-slate-400 ${NUM}`}>(Δ × {capacidad})</span>}
                                </label>
                            </div>
                        )}
                        <span className="ml-auto text-[11px] text-slate-400">Enter pasa a la siguiente fila</span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50 dark:border-white/[0.07] dark:bg-white/[0.02]">
                                <tr>
                                    <th className={`${TH} text-left`}>Campo</th>
                                    <th className={`${TH} text-left`}>Operación</th>
                                    <th className={`${TH} text-right`}>Cantidad / valor</th>
                                    <th className={`${TH} text-right`}>Stock actual » nuevo</th>
                                </tr>
                            </thead>
                            {ordenGrupos.map((gid) => {
                                const g = GRUPOS[gid];
                                const nCambios = g.fields.filter((f) => calc[f.key].delta !== 0 || (mostrarEmbase && embaseCalc[f.key].delta !== 0)).length;
                                const nErrores = errores.filter((e) => grupoDe(e.campo) === gid).length;
                                const plegable = gid !== 'almacen';
                                const abierto = abiertos[gid] || nCambios > 0 || nErrores > 0;
                                return (
                                    <tbody key={gid} className="divide-y divide-slate-100 border-b border-slate-200 last:border-b-0 dark:divide-white/[0.05] dark:border-white/[0.07]">
                                        <tr className="bg-slate-50/70 dark:bg-white/[0.015]">
                                            <td colSpan={4} className="px-3 py-1.5">
                                                <button
                                                    type="button"
                                                    disabled={!plegable || nCambios > 0 || nErrores > 0}
                                                    onClick={() => setAbiertos((prev) => ({ ...prev, [gid]: !prev[gid] }))}
                                                    className="flex w-full items-center gap-1.5 text-left disabled:cursor-default"
                                                >
                                                    {plegable && (abierto ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />)}
                                                    <span className={EYEBROW}>{g.label}</span>
                                                    {gid === tipo && (
                                                        <span className="rounded bg-slate-200 px-1 text-[10px] font-medium text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">listado actual</span>
                                                    )}
                                                    {!abierto && (
                                                        <span className={`ml-auto text-[11px] text-slate-400 ${NUM}`}>
                                                            {g.fields.map((f) => `${f.label} ${antes[f.key]}`).join(' · ')}
                                                        </span>
                                                    )}
                                                    {nCambios > 0 && (
                                                        <span className="ml-auto rounded bg-sky-100 px-1.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                                                            {nCambios} cambio{nCambios === 1 ? '' : 's'}
                                                        </span>
                                                    )}
                                                </button>
                                            </td>
                                        </tr>
                                        {abierto &&
                                            g.fields.map((f) => (
                                                <FilaGrupo
                                                    key={f.key}
                                                    f={f}
                                                    antes={antes[f.key]}
                                                    mov={movs[f.key]}
                                                    c={calc[f.key]}
                                                    onMov={(cambio) => setMov('canastilla', f.key, cambio)}
                                                    inputRef={(el) => {
                                                        valorRefs.current[refKey('canastilla', f.key)] = el;
                                                    }}
                                                    onEnter={() => siguiente(refKey('canastilla', f.key))}
                                                    referencia={
                                                        f.key === 'cantidad_disponible' ? (
                                                            <ReferenciaConLiquido
                                                                actual={valores.cantidad_disponible}
                                                                objetivo={conLiquido}
                                                                onIgualar={() => setMov('canastilla', 'cantidad_disponible', fijarEn(conLiquido))}
                                                            />
                                                        ) : null
                                                    }
                                                    embase={
                                                        mostrarEmbase && embaseRelacionado
                                                            ? {
                                                                  nombre: embaseRelacionado.prestable_nombre,
                                                                  antes: embaseAntes[f.key],
                                                                  mov: embaseAuto ? movHacia(embaseAntes[f.key], embaseCalc[f.key].nuevo) : embaseMovs[f.key],
                                                                  c: embaseCalc[f.key],
                                                                  auto: embaseAuto,
                                                                  onMov: (cambio: Partial<Mov>) => setMov('embase', f.key, cambio),
                                                                  inputRef: (el: HTMLInputElement | null) => {
                                                                      valorRefs.current[refKey('embase', f.key)] = el;
                                                                  },
                                                                  onEnter: () => siguiente(refKey('embase', f.key)),
                                                                  referencia:
                                                                      f.key === 'cantidad_disponible' ? (
                                                                          <ReferenciaConLiquido
                                                                              actual={embaseValores.cantidad_disponible}
                                                                              objetivo={embaseConLiquido}
                                                                              onIgualar={
                                                                                  embaseAuto
                                                                                      ? undefined
                                                                                      : () =>
                                                                                            setMov(
                                                                                                'embase',
                                                                                                'cantidad_disponible',
                                                                                                fijarEn(embaseConLiquido),
                                                                                            )
                                                                              }
                                                                          />
                                                                      ) : null,
                                                              }
                                                            : null
                                                    }
                                                />
                                            ))}
                                    </tbody>
                                );
                            })}
                        </table>
                    </div>
                </section>
            </div>

            {/* ── Barra fija de resumen ── */}
            <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur md:px-4 dark:border-white/[0.07] dark:bg-[#0d1117]/95">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                        <div className="flex items-baseline gap-1.5">
                            <dt className={EYEBROW}>Cambios</dt>
                            <dd className={`font-semibold text-slate-900 dark:text-slate-100 ${NUM}`}>{totalCambios}</dd>
                        </div>
                        <div className="flex items-baseline gap-1.5">
                            <dt className={EYEBROW}>Entran</dt>
                            <dd className={`font-semibold text-emerald-600 dark:text-emerald-400 ${NUM}`}>+{entran}</dd>
                        </div>
                        <div className="flex items-baseline gap-1.5">
                            <dt className={EYEBROW}>Salen</dt>
                            <dd className={`font-semibold text-rose-600 dark:text-rose-400 ${NUM}`}>−{salen}</dd>
                        </div>
                        {errores.length > 0 && (
                            <div className="flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                                <AlertTriangle className="h-3.5 w-3.5" /> {errores.length} fila{errores.length === 1 ? '' : 's'} por corregir
                            </div>
                        )}
                    </dl>
                    <div className="flex items-center gap-2">
                        <Link
                            href={volverHref}
                            className="inline-flex h-9 items-center rounded-lg px-3 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.05]"
                        >
                            Cancelar
                        </Link>
                        <button
                            type="button"
                            onClick={abrirConfirmacion}
                            disabled={(!totalCambios && !errores.length) || guardando}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Save className="h-4 w-4" /> Guardar ajuste
                        </button>
                    </div>
                </div>
            </div>

            {/* ── Confirmación ── */}
            <Dialog open={confirmar} onOpenChange={(o) => !guardando && setConfirmar(o)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>¿Registrar el ajuste?</DialogTitle>
                        <DialogDescription>
                            Se modificará{totalCambios === 1 ? '' : 'n'} {totalCambios} columna{totalCambios === 1 ? '' : 's'} de stock en {item.almacen_nombre}.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/[0.08]">
                        <table className="w-full text-sm">
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                {[
                                    ...cambios.map((c) => ({ origen: item.prestable_nombre, c, a: antes[c], r: calc[c] })),
                                    ...cambiosEmbase.map((c) => ({ origen: embaseRelacionado?.prestable_nombre ?? 'Embase', c, a: embaseAntes[c], r: embaseCalc[c] })),
                                ].map(({ origen, c, a, r }) => (
                                    <tr key={`${origen}-${c}`}>
                                        <td className="px-3 py-1.5">
                                            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <span className={`h-2 w-2 shrink-0 rounded-full ${FIELD_BY_KEY[c].dot}`} />
                                                {FIELD_BY_KEY[c].grupo} · {FIELD_BY_KEY[c].label}
                                            </div>
                                            <div className="pl-4 text-[11px] text-slate-400">{origen}</div>
                                        </td>
                                        <td className={`px-3 py-1.5 text-right whitespace-nowrap ${NUM}`}>
                                            <span className={r.delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                                                {r.delta > 0 ? '+' : '−'}
                                                {Math.abs(r.delta)}
                                            </span>
                                            <span className="ml-2 text-[11px] text-slate-400">
                                                {a} » {r.nuevo}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-600 dark:text-slate-300">Motivo:</span> {motivo.trim() || 'Sin especificar'}
                    </p>
                    {(descuadre || embaseDescuadre) && (
                        <p className="flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Disponible quedará distinto de con líquido.
                        </p>
                    )}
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
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                        >
                            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                            {guardando ? 'Guardando…' : 'Confirmar y guardar'}
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}

const grupoDe = (c: Campo): GrupoId => (Object.values(GRUPOS).find((g) => g.fields.some((f) => f.key === c)) as Grupo).id;

// ── Componentes ─────────────────────────────────────────────────────────────

const CHIP_TONES = {
    slate: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-300',
    sky: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300',
    amber: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
    orange: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300',
};

function Chip({ children, tone = 'slate' }: { children: React.ReactNode; tone?: keyof typeof CHIP_TONES }) {
    return <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${CHIP_TONES[tone]}`}>{children}</span>;
}

function Kpi({ label, dot, antes, ahora, extra }: { label: string; dot: string; antes: number; ahora: number; extra?: React.ReactNode }) {
    const d = ahora - antes;
    return (
        <div className={`${CARD} px-3 py-2.5`}>
            <div className={`flex items-center gap-1.5 ${EYEBROW}`}>
                <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
                <span className="truncate">{label}</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-2">
                <span className={`text-2xl font-semibold text-slate-900 dark:text-slate-100 ${NUM}`}>{ahora}</span>
                {d !== 0 && (
                    <>
                        <span className={`text-xs text-slate-400 line-through ${NUM}`}>{antes}</span>
                        <span className={`text-xs font-semibold ${NUM} ${d > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                            {d > 0 ? `+${d}` : `−${-d}`}
                        </span>
                    </>
                )}
            </div>
            {extra && <div className={`text-[11px] ${NUM}`}>{extra}</div>}
        </div>
    );
}

function ReferenciaConLiquido({ actual, objetivo, onIgualar }: { actual: number; objetivo: number; onIgualar?: () => void }) {
    if (actual === objetivo) return <span className={`text-[11px] text-emerald-700 dark:text-emerald-400 ${NUM}`}>= con líquido {objetivo}</span>;
    return (
        <span className="inline-flex items-center gap-1.5 text-[11px]">
            <span className={`font-semibold text-amber-700 dark:text-amber-300 ${NUM}`}>≠ con líquido {objetivo}</span>
            {onIgualar && (
                <button
                    type="button"
                    onClick={onIgualar}
                    className="rounded border border-amber-300 px-1 text-amber-800 hover:bg-amber-50 dark:border-amber-500/40 dark:text-amber-200 dark:hover:bg-amber-500/10"
                >
                    Igualar
                </button>
            )}
        </span>
    );
}

function OperacionToggle({ value, onChange, disabled }: { value: Operacion; onChange: (o: Operacion) => void; disabled?: boolean }) {
    return (
        <div className={`inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-white/[0.1] ${disabled ? 'opacity-60' : ''}`}>
            {(
                [
                    { v: 'entrada', l: 'Entrada', on: 'bg-emerald-600 text-white' },
                    { v: 'salida', l: 'Salida', on: 'bg-rose-600 text-white' },
                    { v: 'fijar', l: 'Fijar', on: 'bg-sky-600 text-white' },
                ] as const
            ).map((o) => (
                <button
                    key={o.v}
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(o.v)}
                    className={`rounded-md px-2 py-0.5 text-xs font-medium transition ${
                        value === o.v ? o.on : 'text-slate-500 hover:bg-slate-100 disabled:hover:bg-transparent dark:text-slate-400 dark:hover:bg-white/[0.06]'
                    }`}
                >
                    {o.l}
                </button>
            ))}
        </div>
    );
}

interface CeldasProps {
    antes: number;
    mov: Mov;
    c: Calc;
    onMov: (cambio: Partial<Mov>) => void;
    inputRef: (el: HTMLInputElement | null) => void;
    onEnter: () => void;
    auto?: boolean;
}

/** Celdas Operación · Cantidad · Actual » nuevo (compartidas por canastilla y embase) */
function CeldasAjuste({ antes, mov, c, onMov, inputRef, onEnter, auto }: CeldasProps) {
    const hayCambio = c.delta !== 0 && !c.error;
    // Al cambiar de operación se conserva el resultado cuando es posible
    const cambiarOperacion = (o: Operacion) => {
        if (o === mov.operacion) return;
        if (o === 'fijar') return onMov({ operacion: 'fijar', valor: hayCambio ? String(c.nuevo) : '' });
        if (mov.operacion === 'fijar' && hayCambio) {
            const m = movHacia(antes, c.nuevo);
            if (m.operacion === o) return onMov(m);
        }
        onMov({ operacion: o, valor: '' });
    };
    return (
        <>
            <td className="px-3 py-2">
                <OperacionToggle value={mov.operacion} disabled={auto} onChange={cambiarOperacion} />
            </td>
            <td className="px-3 py-2 text-right">
                <input
                    ref={inputRef}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    value={mov.valor}
                    readOnly={auto}
                    tabIndex={auto ? -1 : undefined}
                    onChange={(e) => onMov({ valor: e.target.value })}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            onEnter();
                        }
                    }}
                    placeholder={mov.operacion === 'fijar' ? String(antes) : '0'}
                    aria-label={mov.operacion === 'fijar' ? 'Valor final' : 'Cantidad'}
                    className={`${CAMPO} h-8 w-24 text-right ${NUM} ${auto ? 'cursor-default bg-slate-50 text-slate-500 dark:bg-white/[0.02]' : ''} ${
                        c.error ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100 dark:border-rose-500/50' : ''
                    } ${mov.operacion === 'fijar' && !auto ? 'border-sky-300 dark:border-sky-500/40' : ''}`}
                />
                {!auto && (
                    <div className="mt-0.5 text-[10px] text-slate-400">
                        {mov.operacion === 'fijar' ? 'valor final' : mov.operacion === 'entrada' ? 'unidades que entran' : 'unidades que salen'}
                    </div>
                )}
            </td>
            <td className="px-3 py-2 text-right whitespace-nowrap">
                <div className={NUM}>
                    <span className="text-slate-500 dark:text-slate-400">{antes}</span>
                    <span className="mx-1 text-slate-300 dark:text-slate-600">»</span>
                    <span className={`font-semibold ${c.delta ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400'}`}>{c.error ? '—' : c.nuevo}</span>
                </div>
                {c.error ? (
                    <div className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="h-3 w-3" /> {c.error}
                    </div>
                ) : (
                    c.delta !== 0 && (
                        <div className={`mt-0.5 text-[11px] font-semibold ${NUM} ${c.delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                            {c.delta > 0 ? `+${c.delta} entra` : `−${-c.delta} sale`}
                        </div>
                    )
                )}
            </td>
        </>
    );
}

function FilaGrupo({
    f,
    referencia,
    embase,
    ...celdas
}: CeldasProps & {
    f: FieldDef;
    referencia: React.ReactNode;
    embase: (CeldasProps & { nombre: string; referencia: React.ReactNode }) | null;
}) {
    const cambiada = celdas.c.delta !== 0;
    return (
        <>
            <tr className={`align-top ${cambiada ? 'bg-sky-50/50 dark:bg-sky-500/[0.05]' : 'hover:bg-slate-50/60 dark:hover:bg-white/[0.02]'}`}>
                <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${f.dot}`} />
                        <span className="font-medium text-slate-900 dark:text-slate-100">{f.label}</span>
                        {f.hint && <span className="text-[11px] text-slate-400">{f.hint}</span>}
                    </div>
                    {referencia && <div className="mt-0.5 pl-4">{referencia}</div>}
                </td>
                <CeldasAjuste {...celdas} />
            </tr>
            {embase && (
                <tr className={`align-top ${embase.c.delta !== 0 ? 'bg-amber-50/60 dark:bg-amber-500/[0.06]' : 'bg-amber-50/20 dark:bg-amber-500/[0.02]'}`}>
                    <td className="py-1.5 pr-3 pl-6">
                        <div className="flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-200">
                            <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                            <span className="truncate">{embase.nombre}</span>
                            {embase.auto && <span className="rounded bg-amber-100 px-1 text-[10px] dark:bg-amber-500/15">auto</span>}
                        </div>
                        {embase.referencia && <div className="mt-0.5 pl-5">{embase.referencia}</div>}
                    </td>
                    <CeldasAjuste {...embase} />
                </tr>
            )}
        </>
    );
}
