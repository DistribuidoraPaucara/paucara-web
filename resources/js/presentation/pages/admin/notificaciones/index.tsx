import AppLayout from '@/layouts/app-layout';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Head, Link } from '@inertiajs/react';
import axios from 'axios';
import { format, formatDistanceToNowStrict } from 'date-fns';
import { es } from 'date-fns/locale';
import {
    Archive,
    Bell,
    CalendarDays,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Circle,
    CreditCard,
    ExternalLink,
    FileText,
    Megaphone,
    Search,
    Send,
    Smartphone,
    Truck,
    Users,
    XCircle,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';

// ─── Tipos ─────────────────────────────────────────────────────────────

type Categoria = 'proformas' | 'entregas' | 'creditos' | 'avisos';

interface Resumen {
    emitidas: number;
    eventos: number;
    leidas: number;
    archivadas: number;
    pct_leidas: number;
    push: { enviados: number; fallidos: number };
    dispositivos: { activos: number; usuarios: number };
    por_tipo: { type: string; categoria: Categoria; emitidas: number; leidas: number }[];
}

interface Evento {
    clave: string;
    type: string;
    categoria: Categoria;
    titulo: string;
    mensaje: string;
    url: string | null;
    fecha: string;
    destinatarios: number;
    leidas: number;
}

interface Destinatario {
    user_id: number;
    nombre: string;
    roles: string[];
    estado: 'leida' | 'no_leida' | 'archivada';
    read_at: string | null;
}

interface Envio {
    id: number;
    fecha: string;
    tipo: string;
    titulo: string | null;
    usuario: string;
    dispositivo: string | null;
    estado: 'enviado' | 'fallido';
    error_codigo: string | null;
    error_detalle: string | null;
}

interface Dispositivo {
    id: number;
    usuario: string;
    roles: string[];
    plataforma: string | null;
    dispositivo: string | null;
    app_version: string | null;
    token: string;
    activo: boolean;
    ultimo_sync: string | null;
}

interface Meta {
    current_page: number;
    last_page: number;
    total: number;
}

const META_INICIAL: Meta = { current_page: 1, last_page: 1, total: 0 };
const BASE = '/admin/notificaciones/data';
const hoy = () => format(new Date(), 'yyyy-MM-dd');
const haceDias = (dias: number) => {
    const d = new Date();
    d.setDate(d.getDate() - dias);
    return format(d, 'yyyy-MM-dd');
};

// Color e ícono por categoría: se repiten en chips, filas y barras
const CATEGORIA_INFO: Record<Categoria, { label: string; icono: React.ElementType; chip: string; barra: string; punto: string }> = {
    proformas: {
        label: 'Proformas',
        icono: FileText,
        chip: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
        barra: 'bg-blue-500',
        punto: 'text-blue-500',
    },
    entregas: {
        label: 'Entregas',
        icono: Truck,
        chip: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
        barra: 'bg-amber-500',
        punto: 'text-amber-500',
    },
    creditos: {
        label: 'Créditos',
        icono: CreditCard,
        chip: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
        barra: 'bg-violet-500',
        punto: 'text-violet-500',
    },
    avisos: {
        label: 'Avisos',
        icono: Megaphone,
        chip: 'bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300',
        barra: 'bg-pink-500',
        punto: 'text-pink-500',
    },
};
const infoCategoria = (c: Categoria) => CATEGORIA_INFO[c] ?? CATEGORIA_INFO.avisos;

const ROLES = ['admin', 'manager', 'preventista', 'cajero', 'chofer', 'cliente'];

const RANGOS = [
    { label: 'Hoy', dias: 0 },
    { label: '7 días', dias: 6 },
    { label: '30 días', dias: 29 },
];

const fecha = (iso: string | null) => (iso ? format(new Date(iso), 'd MMM yyyy, HH:mm', { locale: es }) : '—');
const fechaCorta = (iso: string) => format(new Date(iso), 'd MMM · HH:mm', { locale: es });
const hace = (iso: string | null) => (iso ? `hace ${formatDistanceToNowStrict(new Date(iso), { locale: es })}` : '—');
const pct = (a: number, b: number) => (b > 0 ? Math.round((a * 100) / b) : 0);
const n = (v: number) => v.toLocaleString('es-BO');

const SELECT =
    'h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

// ─── Componentes pequeños ──────────────────────────────────────────────

function Kpi({
    titulo,
    valor,
    detalle,
    icono: Icono,
    tono,
    alerta,
}: {
    titulo: string;
    valor: string | number;
    detalle?: React.ReactNode;
    icono: React.ElementType;
    tono: string;
    alerta?: boolean;
}) {
    return (
        <div
            className={`flex items-start gap-3 rounded-xl border bg-white p-3.5 dark:bg-slate-900 ${alerta ? 'border-red-300 dark:border-red-500/40' : 'border-slate-200 dark:border-slate-800'}`}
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
}

function BarraLectura({ leidas, total }: { leidas: number; total: number }) {
    const p = pct(leidas, total);
    const color = p >= 70 ? 'bg-emerald-500' : p >= 30 ? 'bg-amber-500' : 'bg-red-400';
    return (
        <div className="flex items-center gap-2">
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div className={`h-full rounded-full ${color}`} style={{ width: `${p}%` }} />
            </div>
            <span className="w-16 text-xs text-slate-500 tabular-nums">
                {leidas}/{total} <span className="text-slate-400">· {p}%</span>
            </span>
        </div>
    );
}

function Paginacion({ meta, onCambiar }: { meta: Meta; onCambiar: (p: number) => void }) {
    if (meta.last_page <= 1) {
        return meta.total > 0 ? <p className="px-4 py-2.5 text-right text-xs text-slate-500">{n(meta.total)} registros</p> : null;
    }
    return (
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
            <span className="text-xs text-slate-500">
                Página {meta.current_page} de {meta.last_page} · {n(meta.total)} registros
            </span>
            <div className="flex gap-1">
                <Button
                    variant="outline"
                    size="sm"
                    className="h-7 w-7 p-0"
                    disabled={meta.current_page <= 1}
                    onClick={() => onCambiar(meta.current_page - 1)}
                >
                    <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    className="h-7 w-7 p-0"
                    disabled={meta.current_page >= meta.last_page}
                    onClick={() => onCambiar(meta.current_page + 1)}
                >
                    <ChevronRight className="h-4 w-4" />
                </Button>
            </div>
        </div>
    );
}

function Vacio({ cargando, texto }: { cargando: boolean; texto: string }) {
    return (
        <div className="flex flex-col items-center gap-2 py-12 text-sm text-slate-500">
            {cargando ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-blue-500" />
            ) : (
                <Bell className="h-6 w-6 text-slate-300 dark:text-slate-600" />
            )}
            {cargando ? 'Cargando…' : texto}
        </div>
    );
}

function Panel({ children, barra }: { children: React.ReactNode; barra: React.ReactNode }) {
    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">{barra}</div>
            {children}
        </div>
    );
}

const TH = 'px-4 py-2 text-[11px] font-medium tracking-wide text-slate-500 uppercase';

// ─── Pestaña: eventos ──────────────────────────────────────────────────

function FilaEvento({ evento, filtros }: { evento: Evento; filtros: Record<string, unknown> }) {
    const [abierto, setAbierto] = useState(false);
    const [destinatarios, setDestinatarios] = useState<Destinatario[] | null>(null);
    const [error, setError] = useState(false);
    const info = infoCategoria(evento.categoria);
    const Icono = info.icono;

    const alternar = async () => {
        const abrir = !abierto;
        setAbierto(abrir);
        if (abrir && destinatarios === null) {
            setError(false);
            try {
                const { data } = await axios.get(`${BASE}/eventos/destinatarios`, {
                    params: { clave: evento.clave, rol: filtros.rol, usuario_id: filtros.usuario_id },
                });
                setDestinatarios(data.data ?? []);
            } catch {
                setError(true);
            }
        }
    };

    const leidos = destinatarios?.filter((d) => d.estado === 'leida') ?? [];
    const pendientes = destinatarios?.filter((d) => d.estado !== 'leida') ?? [];

    return (
        <Fragment>
            <tr
                className={`cursor-pointer border-b border-slate-100 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50 ${abierto ? 'bg-slate-50 dark:bg-slate-800/40' : ''}`}
                onClick={alternar}
            >
                <td className="px-4 py-2.5 text-xs whitespace-nowrap text-slate-500 tabular-nums">{fechaCorta(evento.fecha)}</td>
                <td className="px-4 py-2.5">
                    <div className="flex items-start gap-2.5">
                        <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${info.chip}`}>
                            <Icono className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{evento.titulo}</p>
                            {evento.mensaje && <p className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{evento.mensaje}</p>}
                        </div>
                    </div>
                </td>
                <td className="px-4 py-2.5 text-right text-sm font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                    {evento.destinatarios}
                </td>
                <td className="px-4 py-2.5">
                    <BarraLectura leidas={evento.leidas} total={evento.destinatarios} />
                </td>
                <td className="px-4 py-2.5 text-right">
                    <div className="flex items-center justify-end gap-1">
                        {evento.url && (
                            <Link
                                href={evento.url}
                                onClick={(e) => e.stopPropagation()}
                                className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-500/10"
                                title="Abrir"
                            >
                                <ExternalLink className="h-4 w-4" />
                            </Link>
                        )}
                        <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}`} />
                    </div>
                </td>
            </tr>
            {abierto && (
                <tr className="border-b border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/30">
                    <td colSpan={5} className="px-4 py-3">
                        {error ? (
                            <p className="text-xs text-red-600">No se pudieron cargar los destinatarios.</p>
                        ) : destinatarios === null ? (
                            <p className="text-xs text-slate-500">Cargando destinatarios…</p>
                        ) : destinatarios.length === 0 ? (
                            <p className="text-xs text-slate-500">Sin destinatarios para este filtro.</p>
                        ) : (
                            <div className="grid gap-3 md:grid-cols-2">
                                {[
                                    { titulo: 'Leyeron', lista: leidos, tono: 'text-emerald-700 dark:text-emerald-400' },
                                    { titulo: 'Sin leer', lista: pendientes, tono: 'text-amber-700 dark:text-amber-400' },
                                ].map((g) => (
                                    <div key={g.titulo}>
                                        <p className={`mb-1.5 text-[11px] font-semibold tracking-wide uppercase ${g.tono}`}>
                                            {g.titulo} · {g.lista.length}
                                        </p>
                                        {g.lista.length === 0 ? (
                                            <p className="text-xs text-slate-400">—</p>
                                        ) : (
                                            <div className="flex flex-wrap gap-1.5">
                                                {g.lista.map((d) => (
                                                    <span
                                                        key={d.user_id}
                                                        title={d.roles.join(', ')}
                                                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                                                    >
                                                        {d.estado === 'leida' ? (
                                                            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                                                        ) : d.estado === 'archivada' ? (
                                                            <Archive className="h-3 w-3 text-slate-400" />
                                                        ) : (
                                                            <Circle className="h-3 w-3 text-amber-500" />
                                                        )}
                                                        <span className="font-medium text-slate-700 dark:text-slate-200">{d.nombre}</span>
                                                        {d.read_at && <span className="text-slate-400">{fechaCorta(d.read_at)}</span>}
                                                        {d.estado === 'archivada' && <span className="text-slate-400">archivada</span>}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </td>
                </tr>
            )}
        </Fragment>
    );
}

function PestanaEventos({ desde, hasta }: { desde: string; hasta: string }) {
    const [categoria, setCategoria] = useState<'' | Categoria>('');
    const [rol, setRol] = useState('');
    const [usuarioTexto, setUsuarioTexto] = useState('');
    const [usuarios, setUsuarios] = useState<{ id: number; name: string }[]>([]);
    const [pagina, setPagina] = useState(1);
    const [eventos, setEventos] = useState<Evento[]>([]);
    const [meta, setMeta] = useState<Meta>(META_INICIAL);
    const [cargando, setCargando] = useState(true);

    const usuarioId = useMemo(() => usuarios.find((u) => u.name === usuarioTexto)?.id, [usuarios, usuarioTexto]);
    const filtros = useMemo(
        () => ({ desde, hasta, categoria: categoria || undefined, rol: rol || undefined, usuario_id: usuarioId }),
        [desde, hasta, categoria, rol, usuarioId],
    );

    // Volver a la página 1 cuando cambian los filtros
    useEffect(() => setPagina(1), [filtros]);

    useEffect(() => {
        let cancelado = false;
        setCargando(true);
        axios
            .get(`${BASE}/eventos`, { params: { ...filtros, page: pagina, per_page: 25 } })
            .then(({ data }) => {
                if (cancelado) return;
                setEventos(data.data ?? []);
                setMeta(data.meta ?? META_INICIAL);
            })
            .catch(() => !cancelado && setEventos([]))
            .finally(() => !cancelado && setCargando(false));
        return () => {
            cancelado = true;
        };
    }, [filtros, pagina]);

    // Sugerencias de usuarios para el filtro
    useEffect(() => {
        const t = setTimeout(() => {
            axios
                .get(`${BASE}/usuarios`, { params: { q: usuarioTexto } })
                .then(({ data }) => setUsuarios(data ?? []))
                .catch(() => setUsuarios([]));
        }, 250);
        return () => clearTimeout(t);
    }, [usuarioTexto]);

    const opciones: ('' | Categoria)[] = ['', 'proformas', 'entregas', 'creditos', 'avisos'];

    return (
        <Panel
            barra={
                <>
                    <div className="flex flex-wrap gap-1">
                        {opciones.map((c) => {
                            const activo = categoria === c;
                            const info = c ? infoCategoria(c) : null;
                            const Icono = info?.icono ?? Bell;
                            return (
                                <button
                                    key={c || 'todas'}
                                    type="button"
                                    onClick={() => setCategoria(c)}
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                                        activo
                                            ? info
                                                ? `${info.chip} ring-1 ring-current`
                                                : 'bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                                    }`}
                                >
                                    <Icono className="h-3 w-3" />
                                    {info?.label ?? 'Todas'}
                                </button>
                            );
                        })}
                    </div>
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                        <select value={rol} onChange={(e) => setRol(e.target.value)} className={SELECT} aria-label="Rol">
                            <option value="">Todos los roles</option>
                            {ROLES.map((r) => (
                                <option key={r} value={r}>
                                    {r}
                                </option>
                            ))}
                        </select>
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <Input
                                list="usuarios-notif"
                                placeholder="Usuario…"
                                value={usuarioTexto}
                                onChange={(e) => setUsuarioTexto(e.target.value)}
                                className="h-8 w-44 pl-7 text-xs"
                            />
                        </div>
                        <datalist id="usuarios-notif">
                            {usuarios.map((u) => (
                                <option key={u.id} value={u.name} />
                            ))}
                        </datalist>
                    </div>
                    {(rol || usuarioId) && (
                        <p className="w-full text-[11px] text-slate-500">
                            Los conteos de destinatarios y lecturas se limitan al rol o usuario filtrado.
                        </p>
                    )}
                </>
            }
        >
            <div className="overflow-x-auto">
                {eventos.length === 0 ? (
                    <Vacio cargando={cargando} texto="No hay eventos en este rango" />
                ) : (
                    <table className={`w-full min-w-[720px] text-left transition-opacity ${cargando ? 'opacity-60' : ''}`}>
                        <thead className="border-b border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40">
                            <tr>
                                <th className={TH}>Fecha</th>
                                <th className={TH}>Evento</th>
                                <th className={`${TH} text-right`}>Destinat.</th>
                                <th className={TH}>Leídas</th>
                                <th className="w-16 px-4 py-2" />
                            </tr>
                        </thead>
                        <tbody>
                            {eventos.map((e) => (
                                <FilaEvento key={e.clave} evento={e} filtros={filtros} />
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
            <Paginacion meta={meta} onCambiar={setPagina} />
        </Panel>
    );
}

// ─── Pestaña: envíos push ──────────────────────────────────────────────

function PestanaEnvios({ desde, hasta }: { desde: string; hasta: string }) {
    const [estado, setEstado] = useState('');
    const [pagina, setPagina] = useState(1);
    const [envios, setEnvios] = useState<Envio[]>([]);
    const [meta, setMeta] = useState<Meta>(META_INICIAL);
    const [cargando, setCargando] = useState(true);

    useEffect(() => setPagina(1), [desde, hasta, estado]);

    useEffect(() => {
        let cancelado = false;
        setCargando(true);
        axios
            .get(`${BASE}/envios`, { params: { desde, hasta, estado: estado || undefined, page: pagina, per_page: 25 } })
            .then(({ data }) => {
                if (cancelado) return;
                setEnvios(data.data ?? []);
                setMeta(data.meta ?? META_INICIAL);
            })
            .catch(() => !cancelado && setEnvios([]))
            .finally(() => !cancelado && setCargando(false));
        return () => {
            cancelado = true;
        };
    }, [desde, hasta, estado, pagina]);

    const ESTADOS = [
        { id: '', label: 'Todos' },
        { id: 'enviado', label: 'Enviados' },
        { id: 'fallido', label: 'Fallidos' },
    ];

    return (
        <Panel
            barra={
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                    {ESTADOS.map((e) => (
                        <button
                            key={e.id || 'todos'}
                            type="button"
                            onClick={() => setEstado(e.id)}
                            className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                                estado === e.id
                                    ? e.id === 'fallido'
                                        ? 'bg-white text-red-600 shadow-sm dark:bg-slate-900 dark:text-red-400'
                                        : e.id === 'enviado'
                                          ? 'bg-white text-emerald-600 shadow-sm dark:bg-slate-900 dark:text-emerald-400'
                                          : 'bg-white text-slate-800 shadow-sm dark:bg-slate-900 dark:text-white'
                                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                            }`}
                        >
                            {e.label}
                        </button>
                    ))}
                </div>
            }
        >
            <div className="overflow-x-auto">
                {envios.length === 0 ? (
                    <Vacio cargando={cargando} texto="No hay envíos push en este rango" />
                ) : (
                    <table className={`w-full min-w-[720px] text-left text-sm transition-opacity ${cargando ? 'opacity-60' : ''}`}>
                        <thead className="border-b border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40">
                            <tr>
                                <th className={TH}>Fecha</th>
                                <th className={TH}>Notificación</th>
                                <th className={TH}>Usuario</th>
                                <th className={TH}>Dispositivo</th>
                                <th className={TH}>Resultado</th>
                            </tr>
                        </thead>
                        <tbody>
                            {envios.map((e) => {
                                const fallo = e.estado === 'fallido';
                                return (
                                    <tr
                                        key={e.id}
                                        className={`border-b border-slate-100 last:border-0 dark:border-slate-800 ${fallo ? 'bg-red-50/50 dark:bg-red-500/5' : ''}`}
                                    >
                                        <td className="px-4 py-2 text-xs whitespace-nowrap text-slate-500 tabular-nums">{fechaCorta(e.fecha)}</td>
                                        <td className="px-4 py-2">
                                            <p className="text-slate-800 dark:text-slate-100">{e.titulo ?? e.tipo}</p>
                                            <p className="font-mono text-[11px] text-slate-400">{e.tipo}</p>
                                        </td>
                                        <td className="px-4 py-2 text-slate-700 dark:text-slate-200">{e.usuario}</td>
                                        <td className="px-4 py-2 font-mono text-xs text-slate-500">{e.dispositivo ?? '—'}</td>
                                        <td className="px-4 py-2">
                                            {fallo ? (
                                                <div title={e.error_detalle ?? ''}>
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-500/15 dark:text-red-300">
                                                        <XCircle className="h-3.5 w-3.5" /> {e.error_codigo ?? 'Fallido'}
                                                    </span>
                                                    {e.error_detalle && (
                                                        <p className="mt-0.5 line-clamp-1 max-w-xs text-[11px] text-red-500/80">{e.error_detalle}</p>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                                    <CheckCircle2 className="h-3.5 w-3.5" /> Enviado
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>
            <Paginacion meta={meta} onCambiar={setPagina} />
        </Panel>
    );
}

// ─── Pestaña: dispositivos ─────────────────────────────────────────────

function PestanaDispositivos() {
    const [buscar, setBuscar] = useState('');
    const [activo, setActivo] = useState('1');
    const [pagina, setPagina] = useState(1);
    const [items, setItems] = useState<Dispositivo[]>([]);
    const [meta, setMeta] = useState<Meta>(META_INICIAL);
    const [cargando, setCargando] = useState(true);

    useEffect(() => setPagina(1), [buscar, activo]);

    useEffect(() => {
        let cancelado = false;
        setCargando(true);
        const t = setTimeout(() => {
            axios
                .get(`${BASE}/dispositivos`, {
                    params: { buscar: buscar || undefined, activo: activo || undefined, page: pagina, per_page: 25 },
                })
                .then(({ data }) => {
                    if (cancelado) return;
                    setItems(data.data ?? []);
                    setMeta(data.meta ?? META_INICIAL);
                })
                .catch(() => !cancelado && setItems([]))
                .finally(() => !cancelado && setCargando(false));
        }, 250);
        return () => {
            cancelado = true;
            clearTimeout(t);
        };
    }, [buscar, activo, pagina]);

    const ESTADOS = [
        { id: '1', label: 'Activos' },
        { id: '0', label: 'Inactivos' },
        { id: '', label: 'Todos' },
    ];

    return (
        <Panel
            barra={
                <>
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                        {ESTADOS.map((e) => (
                            <button
                                key={e.id || 'todos'}
                                type="button"
                                onClick={() => setActivo(e.id)}
                                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                                    activo === e.id
                                        ? 'bg-white text-slate-800 shadow-sm dark:bg-slate-900 dark:text-white'
                                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                                }`}
                            >
                                {e.label}
                            </button>
                        ))}
                    </div>
                    <div className="relative ml-auto">
                        <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <Input
                            placeholder="Buscar usuario…"
                            value={buscar}
                            onChange={(e) => setBuscar(e.target.value)}
                            className="h-8 w-48 pl-7 text-xs"
                        />
                    </div>
                </>
            }
        >
            <div className="overflow-x-auto">
                {items.length === 0 ? (
                    <Vacio cargando={cargando} texto="No hay dispositivos" />
                ) : (
                    <table className={`w-full min-w-[720px] text-left text-sm transition-opacity ${cargando ? 'opacity-60' : ''}`}>
                        <thead className="border-b border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40">
                            <tr>
                                <th className={TH}>Usuario</th>
                                <th className={TH}>Dispositivo</th>
                                <th className={TH}>Versión</th>
                                <th className={TH}>Token</th>
                                <th className={TH}>Último sync</th>
                                <th className={TH}>Estado</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((d) => {
                                const android = d.plataforma?.toLowerCase().includes('android');
                                return (
                                    <tr key={d.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                                        <td className="px-4 py-2">
                                            <p className="font-medium text-slate-800 dark:text-slate-100">{d.usuario}</p>
                                            <div className="mt-0.5 flex flex-wrap gap-1">
                                                {d.roles.map((r) => (
                                                    <span
                                                        key={r}
                                                        className="rounded bg-slate-100 px-1.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                                    >
                                                        {r}
                                                    </span>
                                                ))}
                                            </div>
                                        </td>
                                        <td className="px-4 py-2">
                                            <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                                                <Smartphone className={`h-3.5 w-3.5 ${android ? 'text-emerald-500' : 'text-slate-400'}`} />
                                                {d.dispositivo ?? '—'}
                                            </span>
                                            {d.plataforma && <span className="text-[11px] text-slate-400">{d.plataforma}</span>}
                                        </td>
                                        <td className="px-4 py-2">
                                            {d.app_version ? (
                                                <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                                                    v{d.app_version}
                                                </span>
                                            ) : (
                                                '—'
                                            )}
                                        </td>
                                        <td className="px-4 py-2 font-mono text-[11px] text-slate-400">{d.token}</td>
                                        <td className="px-4 py-2 text-xs whitespace-nowrap text-slate-500" title={fecha(d.ultimo_sync)}>
                                            {hace(d.ultimo_sync)}
                                        </td>
                                        <td className="px-4 py-2">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                                                    d.activo
                                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                                }`}
                                            >
                                                <span className={`h-1.5 w-1.5 rounded-full ${d.activo ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                                {d.activo ? 'Activo' : 'Inactivo'}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>
            <Paginacion meta={meta} onCambiar={setPagina} />
        </Panel>
    );
}

// ─── Página ────────────────────────────────────────────────────────────

const PESTANAS = [
    { id: 'eventos', label: 'Eventos', icono: Bell },
    { id: 'envios', label: 'Envíos push', icono: Send },
    { id: 'dispositivos', label: 'Dispositivos', icono: Smartphone },
] as const;

export default function PanelNotificaciones() {
    const [desde, setDesde] = useState(hoy());
    const [hasta, setHasta] = useState(hoy());
    const [resumen, setResumen] = useState<Resumen | null>(null);
    const [pestana, setPestana] = useState<(typeof PESTANAS)[number]['id']>('eventos');

    const cargarResumen = useCallback(() => {
        axios
            .get(`${BASE}/resumen`, { params: { desde, hasta } })
            .then(({ data }) => setResumen(data))
            .catch(() => setResumen(null));
    }, [desde, hasta]);

    useEffect(() => {
        cargarResumen();
    }, [cargarResumen]);

    const rangoActivo = RANGOS.find((r) => hasta === hoy() && desde === haceDias(r.dias))?.dias;
    const maxTipo = Math.max(1, ...(resumen?.por_tipo.map((t) => t.emitidas) ?? [1]));
    const fallidos = resumen?.push.fallidos ?? 0;
    const pctFallo = resumen ? pct(fallidos, resumen.push.enviados + fallidos) : 0;

    return (
        <AppLayout breadcrumbs={[{ title: 'Panel de notificaciones', href: '/admin/notificaciones' }]}>
            <Head title="Panel de notificaciones" />

            <div className="mx-auto w-full max-w-7xl space-y-4 p-4">
                {/* Encabezado + rango */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                            <Bell className="h-5 w-5" />
                        </span>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Panel de notificaciones</h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Qué se emitió, quién lo leyó y cómo van los envíos push</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                            {RANGOS.map((r) => (
                                <button
                                    key={r.dias}
                                    type="button"
                                    onClick={() => {
                                        setDesde(haceDias(r.dias));
                                        setHasta(hoy());
                                    }}
                                    className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                                        rangoActivo === r.dias
                                            ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-blue-300'
                                            : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                                    }`}
                                >
                                    {r.label}
                                </button>
                            ))}
                        </div>
                        <CalendarDays className="ml-1 h-4 w-4 text-slate-400" />
                        <Input
                            type="date"
                            value={desde}
                            max={hasta}
                            onChange={(e) => setDesde(e.target.value)}
                            className="h-8 w-36 text-xs [color-scheme:light] dark:[color-scheme:dark]"
                            aria-label="Desde"
                        />
                        <span className="text-xs text-slate-400">a</span>
                        <Input
                            type="date"
                            value={hasta}
                            min={desde}
                            onChange={(e) => setHasta(e.target.value)}
                            className="h-8 w-36 text-xs [color-scheme:light] dark:[color-scheme:dark]"
                            aria-label="Hasta"
                        />
                    </div>
                </div>

                {/* Bento: indicadores + tipos más frecuentes */}
                <div className="grid gap-3 lg:grid-cols-5">
                    <div className="grid grid-cols-2 gap-3 lg:col-span-3">
                        <Kpi
                            titulo="Emitidas"
                            valor={resumen ? n(resumen.emitidas) : '—'}
                            detalle={resumen ? `${n(resumen.eventos)} eventos` : undefined}
                            icono={Bell}
                            tono="bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"
                        />
                        <Kpi
                            titulo="Leídas"
                            valor={resumen ? `${resumen.pct_leidas}%` : '—'}
                            detalle={
                                resumen && (
                                    <>
                                        {n(resumen.leidas)} leídas
                                        {resumen.archivadas > 0 && ` · ${n(resumen.archivadas)} archivadas`}
                                        <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${resumen.pct_leidas}%` }} />
                                        </div>
                                    </>
                                )
                            }
                            icono={CheckCircle2}
                            tono="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
                        />
                        <Kpi
                            titulo="Push enviados"
                            valor={resumen ? n(resumen.push.enviados) : '—'}
                            detalle={
                                resumen && (
                                    <span className={fallidos > 0 ? 'font-medium text-red-600 dark:text-red-400' : ''}>
                                        {n(fallidos)} fallidos{fallidos > 0 && ` (${pctFallo}%)`}
                                    </span>
                                )
                            }
                            icono={Send}
                            tono="bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"
                            alerta={pctFallo >= 20}
                        />
                        <Kpi
                            titulo="Dispositivos activos"
                            valor={resumen ? n(resumen.dispositivos.activos) : '—'}
                            detalle={
                                resumen && (
                                    <span className="inline-flex items-center gap-1">
                                        <Users className="h-3 w-3" /> {n(resumen.dispositivos.usuarios)} usuarios con la app
                                    </span>
                                )
                            }
                            icono={Smartphone}
                            tono="bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300"
                        />
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-3.5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                        <p className="mb-2 text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
                            Tipos más frecuentes
                        </p>
                        {!resumen || resumen.por_tipo.length === 0 ? (
                            <p className="py-6 text-center text-xs text-slate-400">Sin notificaciones en este rango</p>
                        ) : (
                            <ul className="space-y-1.5">
                                {resumen.por_tipo.map((t) => {
                                    const info = infoCategoria(t.categoria);
                                    return (
                                        <li key={t.type} title={`${t.type} · ${pct(t.leidas, t.emitidas)}% leídas`}>
                                            <div className="flex items-center justify-between gap-2 text-xs">
                                                <span className="flex min-w-0 items-center gap-1.5">
                                                    <span className={`h-2 w-2 shrink-0 rounded-full ${info.barra}`} />
                                                    <span className="truncate font-mono text-slate-600 dark:text-slate-300">{t.type}</span>
                                                </span>
                                                <span className="shrink-0 text-slate-500 tabular-nums">
                                                    <b className="text-slate-800 dark:text-slate-100">{n(t.emitidas)}</b> ·{' '}
                                                    {pct(t.leidas, t.emitidas)}% leídas
                                                </span>
                                            </div>
                                            <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                <div
                                                    className={`h-full rounded-full ${info.barra}`}
                                                    style={{ width: `${(t.emitidas * 100) / maxTipo}%` }}
                                                />
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </div>

                {/* Pestañas */}
                <div className="space-y-2">
                    <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
                        {PESTANAS.map((p) => {
                            const Icono = p.icono;
                            const activa = pestana === p.id;
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setPestana(p.id)}
                                    className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition ${
                                        activa
                                            ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                                            : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                                    }`}
                                >
                                    <Icono className="h-4 w-4" />
                                    {p.label}
                                    {p.id === 'envios' && fallidos > 0 && (
                                        <span className="rounded-full bg-red-100 px-1.5 text-[10px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">
                                            {n(fallidos)}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                    {pestana === 'eventos' && <PestanaEventos desde={desde} hasta={hasta} />}
                    {pestana === 'envios' && <PestanaEnvios desde={desde} hasta={hasta} />}
                    {pestana === 'dispositivos' && <PestanaDispositivos />}
                </div>
            </div>
        </AppLayout>
    );
}
