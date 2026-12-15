import notificacionesService, {
    type Frecuencia,
    type NotificacionPayload,
    type NotificacionRecurrente,
    type Role,
    type TipoNotificacion,
} from '@/infrastructure/services/notificaciones.service';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Textarea } from '@/presentation/components/ui/textarea';
import { Link } from '@inertiajs/react';
import {
    AlertCircle,
    BellOff,
    BellRing,
    CalendarClock,
    CalendarDays,
    Check,
    Image as ImageIcon,
    Info,
    Loader2,
    Megaphone,
    Package,
    Percent,
    Save,
    Smartphone,
    Type,
    Users,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'react-toastify';
import { FrecuenciaNotificacionInput, type FrecuenciaValue } from './FrecuenciaNotificacionInput';
import { HorariosNotificacionInput, validarHorarios, type Horario } from './HorariosNotificacionInput';
import { DEFAULT_IMAGE_PATH, ImagenNotificacionInput } from './ImagenNotificacionInput';
import { ProductoPromocionInput } from './ProductoPromocionInput';
import { ProximosEnviosPreview } from './ProximosEnviosPreview';
import type { Programacion } from './programacion';

const TIPOS: {
    value: TipoNotificacion;
    label: string;
    ayuda: string;
    icono: LucideIcon;
    activo: string;
    chip: string;
    hex: string;
}[] = [
    {
        value: 'promocion',
        label: 'Promoción',
        ayuda: 'Productos o campañas',
        icono: Megaphone,
        activo: 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/20 dark:border-blue-400 dark:bg-blue-500/10',
        chip: 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
        hex: '#2563eb',
    },
    {
        value: 'oferta',
        label: 'Oferta',
        ayuda: 'Descuentos y precios',
        icono: Percent,
        activo: 'border-rose-500 bg-rose-50 ring-2 ring-rose-500/20 dark:border-rose-400 dark:bg-rose-500/10',
        chip: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
        hex: '#e11d48',
    },
    {
        value: 'evento',
        label: 'Evento',
        ayuda: 'Fechas especiales',
        icono: CalendarDays,
        activo: 'border-violet-500 bg-violet-50 ring-2 ring-violet-500/20 dark:border-violet-400 dark:bg-violet-500/10',
        chip: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
        hex: '#7c3aed',
    },
    {
        value: 'informativo',
        label: 'Informativo',
        ayuda: 'Avisos generales',
        icono: Info,
        activo: 'border-slate-500 bg-slate-100 ring-2 ring-slate-500/20 dark:border-slate-400 dark:bg-slate-500/10',
        chip: 'bg-slate-200 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300',
        hex: '#64748b',
    },
];

const ROL_ACTIVO: Record<string, string> = {
    cliente: 'border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-500/10 dark:text-emerald-300',
    preventista: 'border-sky-400 bg-sky-50 text-sky-700 dark:border-sky-500/50 dark:bg-sky-500/10 dark:text-sky-300',
    chofer: 'border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-500/50 dark:bg-amber-500/10 dark:text-amber-300',
};
const ROL_ACTIVO_DEFAULT = 'border-indigo-400 bg-indigo-50 text-indigo-700 dark:border-indigo-500/50 dark:bg-indigo-500/10 dark:text-indigo-300';
const CHIP_INACTIVO =
    'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800';

const MAX_TITULO = 255;
// Android corta el texto de la notificación alrededor de este largo
const LARGO_VISIBLE_DESCRIPCION = 120;

/** Estado del formulario: todos los campos presentes, con valores listos para los inputs. */
export interface NotificacionFormValues {
    titulo: string;
    descripcion: string;
    tipo: TipoNotificacion;
    frecuencia: Frecuencia;
    dias_semana: string[];
    dia_mes: number | null;
    fecha_inicio: string; // YYYY-MM-DD
    fecha_fin: string; // YYYY-MM-DD o '' (sin límite)
    activo: boolean;
    roles: number[];
    horarios: Horario[];
    imagen_url: string;
    producto_id: number | null;
    tipo_precio_id: number | null;
}

type Errores = Partial<Record<keyof NotificacionFormValues, string>>;

// Fecha de hoy en hora local (YYYY-MM-DD). toISOString() usa UTC y en Bolivia (UTC-4)
// devuelve el día siguiente a partir de las 20:00.
const hoyLocal = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const aFechaInput = (fecha?: string | null) => (fecha ? fecha.split('T')[0] : '');

export const valoresNuevaNotificacion = (): NotificacionFormValues => ({
    titulo: '',
    descripcion: '',
    tipo: 'informativo',
    frecuencia: 'una_vez',
    dias_semana: [],
    dia_mes: 1,
    fecha_inicio: hoyLocal(),
    fecha_fin: '',
    activo: true,
    roles: [],
    horarios: [{ hora: '09:00', activo: true }],
    imagen_url: '',
    producto_id: null,
    tipo_precio_id: null,
});

export const valoresDesdeNotificacion = (n: NotificacionRecurrente): NotificacionFormValues => ({
    titulo: n.titulo ?? '',
    descripcion: n.descripcion ?? '',
    tipo: n.tipo,
    frecuencia: n.frecuencia,
    dias_semana: n.dias_semana ?? [],
    dia_mes: n.dia_mes ?? null,
    fecha_inicio: aFechaInput(n.fecha_inicio),
    fecha_fin: aFechaInput(n.fecha_fin),
    activo: n.activo,
    roles: n.roles?.map((r) => r.id) ?? [],
    // El backend puede devolver HH:mm:ss
    horarios: (n.horarios ?? []).map((h) => ({
        id: h.id,
        hora: h.hora.substring(0, 5),
        activo: h.activo ?? true,
        ultimo_envio: h.ultimo_envio ?? null,
    })),
    imagen_url: n.imagen_url ?? '',
    producto_id: n.producto_id ?? null,
    tipo_precio_id: n.tipo_precio_id ?? null,
});

const aPayload = (v: NotificacionFormValues): NotificacionPayload => ({
    titulo: v.titulo.trim(),
    descripcion: v.descripcion.trim(),
    tipo: v.tipo,
    frecuencia: v.frecuencia,
    // hora_envio es legado: el backend la deriva del primer horario
    horarios: v.horarios.map(({ id, hora, activo }) => ({ id, hora, activo })),
    fecha_inicio: v.fecha_inicio,
    fecha_fin: v.fecha_fin || null,
    dias_semana: v.dias_semana,
    dia_mes: v.dia_mes,
    activo: v.activo,
    imagen_url: v.imagen_url || null,
    producto_id: v.producto_id,
    tipo_precio_id: v.producto_id ? v.tipo_precio_id : null,
    roles: v.roles,
});

const validar = (v: NotificacionFormValues): Errores => {
    const e: Errores = {};
    if (!v.titulo.trim()) e.titulo = 'El título es requerido';
    if (!v.descripcion.trim()) e.descripcion = 'La descripción es requerida';
    if (!v.fecha_inicio) e.fecha_inicio = 'La fecha de inicio es requerida';
    if (v.fecha_fin && v.fecha_inicio && v.fecha_fin < v.fecha_inicio) {
        e.fecha_fin = 'La fecha de fin no puede ser anterior a la de inicio';
    }
    const errorHorarios = validarHorarios(v.horarios);
    if (errorHorarios) e.horarios = errorHorarios;
    if (v.frecuencia === 'semanal' && v.dias_semana.length === 0) {
        e.dias_semana = 'Selecciona al menos un día para frecuencia semanal';
    }
    if (v.frecuencia === 'mensual' && (!v.dia_mes || v.dia_mes < 1 || v.dia_mes > 31)) {
        e.dia_mes = 'El día debe estar entre 1 y 31';
    }
    return e;
};

/** Lo que el formulario expone a los botones extra (p. ej. "Enviar ahora" en Edit). */
export interface NotificacionFormContexto {
    values: NotificacionFormValues;
    hayCambios: boolean;
    ocupado: boolean;
    /** Valida y guarda en el servidor. Devuelve true si se guardó. */
    guardar: () => Promise<boolean>;
    /** "todos los usuarios" o la lista de roles elegidos */
    destinatarios: string;
}

interface NotificacionFormProps {
    valoresIniciales: NotificacionFormValues;
    textoGuardar: string;
    /** Llama al servicio (crear o actualizar). Debe lanzar el error de axios si falla. */
    guardarEnServidor: (payload: NotificacionPayload) => Promise<unknown>;
    /** Se ejecuta tras guardar con el botón principal (toast + redirección). */
    alGuardar: () => void;
    accionesExtra?: (ctx: NotificacionFormContexto) => ReactNode;
}

function Seccion({
    numero,
    titulo,
    descripcion,
    icono: Icono,
    tono,
    children,
}: {
    numero?: number;
    titulo: string;
    descripcion?: string;
    icono: LucideIcon;
    tono: string;
    children: ReactNode;
}) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-start gap-2.5">
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tono}`}>
                    <Icono className="h-3.5 w-3.5" />
                </span>
                <div>
                    <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {numero !== undefined && <span className="mr-1 font-mono text-slate-400">{numero}.</span>}
                        {titulo}
                    </h2>
                    {descripcion && <p className="text-xs text-slate-500 dark:text-slate-400">{descripcion}</p>}
                </div>
            </div>
            {children}
        </section>
    );
}

const Requerido = () => <span className="text-rose-600 dark:text-rose-400">*</span>;

const ErrorCampo = ({ mensaje }: { mensaje?: string }) =>
    mensaje ? (
        <p className="mt-1 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-3 w-3" />
            {mensaje}
        </p>
    ) : null;

const ETIQUETA = 'mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400';

const claseError = (mensaje?: string) => (mensaje ? 'border-rose-500 dark:border-rose-400' : '');

/** Cómo se verá la notificación en el teléfono */
function VistaPrevia({ values }: { values: NotificacionFormValues }) {
    const tipo = TIPOS.find((t) => t.value === values.tipo) ?? TIPOS[3];
    const imagen = values.imagen_url || DEFAULT_IMAGE_PATH;
    // Se guarda qué URL falló: al cambiar la imagen se vuelve a intentar sola
    const [imagenFallida, setImagenFallida] = useState<string | null>(null);

    return (
        <div className="rounded-2xl bg-gradient-to-br from-slate-800 to-slate-950 p-3 shadow-inner">
            <div className="mb-2 flex items-center justify-between px-1 text-[10px] font-medium text-slate-400">
                <span>Vista previa en el teléfono</span>
                <Smartphone className="h-3 w-3" />
            </div>
            <div className="overflow-hidden rounded-xl bg-white shadow-lg">
                <div className="flex items-start gap-2.5 p-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white" style={{ backgroundColor: tipo.hex }}>
                        <tipo.icono className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 text-[10px] text-slate-500">
                            <span className="font-medium">Distribuidora Paucara</span>
                            <span>· ahora</span>
                        </div>
                        <p className="truncate text-[13px] font-semibold text-slate-900">
                            {values.titulo.trim() || <span className="text-slate-400">Título de la notificación</span>}
                        </p>
                        <p className="line-clamp-2 text-xs text-slate-600">
                            {values.descripcion.trim() || <span className="text-slate-400">Aquí aparece la descripción…</span>}
                        </p>
                    </div>
                </div>
                {imagenFallida !== imagen && (
                    <img
                        src={imagen}
                        alt=""
                        onError={() => setImagenFallida(imagen)}
                        className={`aspect-[2/1] w-full object-cover ${values.imagen_url ? '' : 'opacity-60 grayscale'}`}
                    />
                )}
            </div>
        </div>
    );
}

export function NotificacionForm({ valoresIniciales, textoGuardar, guardarEnServidor, alGuardar, accionesExtra }: NotificacionFormProps) {
    const [values, setValues] = useState(valoresIniciales);
    // Última versión guardada, para saber si hay cambios pendientes
    const [guardado, setGuardado] = useState(() => JSON.stringify(valoresIniciales));
    const [errors, setErrors] = useState<Errores>({});
    const [roles, setRoles] = useState<Role[]>([]);
    const [loading, setLoading] = useState(false);

    const hayCambios = JSON.stringify(values) !== guardado;

    // Solo los campos que afectan a cuándo se envía (evita recalcular la vista previa al escribir el título)
    const { frecuencia, dias_semana, dia_mes, fecha_inicio, fecha_fin, horarios } = values;
    const programacion = useMemo<Programacion>(
        () => ({ frecuencia, dias_semana, dia_mes, fecha_inicio, fecha_fin, horarios }),
        [frecuencia, dias_semana, dia_mes, fecha_inicio, fecha_fin, horarios],
    );

    useEffect(() => {
        notificacionesService
            .obtenerRoles()
            .then(setRoles)
            .catch((error) => {
                console.error('Error cargando roles:', error);
                toast.error('Error al cargar los roles');
            });
    }, []);

    // Actualiza campos y limpia sus errores
    const actualizar = (cambios: Partial<NotificacionFormValues>) => {
        setValues((prev) => ({ ...prev, ...cambios }));
        const campos = Object.keys(cambios) as (keyof NotificacionFormValues)[];
        if (campos.some((c) => errors[c])) {
            setErrors((prev) => {
                const siguiente = { ...prev };
                campos.forEach((c) => delete siguiente[c]);
                return siguiente;
            });
        }
    };

    const cambiarFrecuencia = (c: FrecuenciaValue) => {
        const cambios: Partial<NotificacionFormValues> = {};
        if (c.frecuencia) cambios.frecuencia = c.frecuencia;
        if (c.dias_semana) cambios.dias_semana = c.dias_semana;
        if (c.dia_mes !== undefined) cambios.dia_mes = c.dia_mes;
        actualizar(cambios);
    };

    const toggleRol = (rolId: number) => {
        actualizar({
            roles: values.roles.includes(rolId) ? values.roles.filter((r) => r !== rolId) : [...values.roles, rolId],
        });
    };

    const guardar = async (): Promise<boolean> => {
        const nuevosErrores = validar(values);
        setErrors(nuevosErrores);
        if (Object.keys(nuevosErrores).length > 0) {
            toast.error('Por favor revisa los campos marcados');
            return false;
        }

        setLoading(true);
        try {
            await guardarEnServidor(aPayload(values));
            setGuardado(JSON.stringify(values));
            return true;
        } catch (error: any) {
            // Mostrar errores de validación del backend junto a cada campo
            const backendErrors = error.response?.data?.errors as Record<string, string[]> | undefined;
            if (backendErrors) {
                const mapeados: Errores = {};
                Object.entries(backendErrors).forEach(([clave, mensajes]) => {
                    const campo = (clave.startsWith('horarios') ? 'horarios' : clave.split('.')[0]) as keyof NotificacionFormValues;
                    mapeados[campo] ??= mensajes[0];
                });
                setErrors(mapeados);
            }
            toast.error(error.response?.data?.message || 'Error al guardar la notificación');
            return false;
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (await guardar()) alGuardar();
    };

    const rolesElegidos = roles.filter((r) => values.roles.includes(r.id));
    const destinatarios = rolesElegidos.length > 0 ? rolesElegidos.map((r) => r.display_name || r.name).join(', ') : 'todos los usuarios';

    const tipoActual = TIPOS.find((t) => t.value === values.tipo) ?? TIPOS[3];
    const largoDescripcion = values.descripcion.trim().length;
    const cantidadErrores = Object.keys(errors).length;

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
                {/* Columna principal */}
                <div className="space-y-4 lg:col-span-3">
                    <Seccion
                        numero={1}
                        titulo="Producto o combo"
                        descripcion="Opcional. Al tocar la notificación, la app abre este producto."
                        icono={Package}
                        tono="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
                    >
                        <ProductoPromocionInput
                            productoId={values.producto_id}
                            tipoPrecioId={values.tipo_precio_id}
                            onChange={(cambios) => actualizar(cambios)}
                            onUsarDatos={(datos) =>
                                actualizar({
                                    titulo: datos.titulo.slice(0, MAX_TITULO),
                                    descripcion: datos.descripcion,
                                    tipo: values.tipo === 'informativo' ? 'promocion' : values.tipo,
                                    ...(datos.imagen_url ? { imagen_url: datos.imagen_url } : {}),
                                })
                            }
                        />
                    </Seccion>

                    <Seccion
                        numero={2}
                        titulo="Contenido"
                        descripcion="Lo que verá el usuario en la notificación"
                        icono={Type}
                        tono="bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"
                    >
                        <div className="space-y-4">
                            <div>
                                <label className={ETIQUETA}>
                                    Tipo <Requerido />
                                </label>
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup">
                                    {TIPOS.map((t) => {
                                        const activo = values.tipo === t.value;
                                        return (
                                            <button
                                                key={t.value}
                                                type="button"
                                                role="radio"
                                                aria-checked={activo}
                                                onClick={() => actualizar({ tipo: t.value })}
                                                className={`flex items-center gap-2 rounded-lg border p-2 text-left transition ${
                                                    activo
                                                        ? t.activo
                                                        : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'
                                                }`}
                                            >
                                                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${t.chip}`}>
                                                    <t.icono className="h-3.5 w-3.5" />
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{t.label}</span>
                                                    <span className="block truncate text-[10px] text-slate-500 dark:text-slate-400">{t.ayuda}</span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <div className="flex items-baseline justify-between">
                                    <label className={ETIQUETA}>
                                        Título <Requerido />
                                    </label>
                                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                                        {values.titulo.length}/{MAX_TITULO}
                                    </span>
                                </div>
                                <Input
                                    type="text"
                                    value={values.titulo}
                                    onChange={(e) => actualizar({ titulo: e.target.value })}
                                    placeholder="ej: Descuento de fin de semana"
                                    maxLength={MAX_TITULO}
                                    className={`h-10 ${claseError(errors.titulo)}`}
                                />
                                <ErrorCampo mensaje={errors.titulo} />
                            </div>

                            <div>
                                <div className="flex items-baseline justify-between">
                                    <label className={ETIQUETA}>
                                        Descripción <Requerido />
                                    </label>
                                    <span
                                        className={`font-mono text-[10px] tabular-nums ${
                                            largoDescripcion > LARGO_VISIBLE_DESCRIPCION ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'
                                        }`}
                                        title={`En el teléfono se ven unos ${LARGO_VISIBLE_DESCRIPCION} caracteres sin expandir`}
                                    >
                                        {largoDescripcion}/{LARGO_VISIBLE_DESCRIPCION}
                                    </span>
                                </div>
                                <Textarea
                                    value={values.descripcion}
                                    onChange={(e) => actualizar({ descripcion: e.target.value })}
                                    placeholder="ej: 20% en todos nuestros productos este fin de semana"
                                    rows={3}
                                    className={claseError(errors.descripcion)}
                                />
                                {errors.descripcion ? (
                                    <ErrorCampo mensaje={errors.descripcion} />
                                ) : (
                                    largoDescripcion > LARGO_VISIBLE_DESCRIPCION && (
                                        <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                                            Es largo: en el teléfono se corta y el usuario debe expandirla para leerla completa.
                                        </p>
                                    )
                                )}
                            </div>
                        </div>
                    </Seccion>

                    <Seccion
                        numero={3}
                        titulo="¿Cuándo se envía?"
                        descripcion="Frecuencia, horarios y vigencia"
                        icono={CalendarClock}
                        tono="bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"
                    >
                        <div className="space-y-5">
                            <div className="grid grid-cols-1 gap-5 2xl:grid-cols-2">
                                <FrecuenciaNotificacionInput
                                    frecuencia={values.frecuencia}
                                    dias_semana={values.dias_semana}
                                    dia_mes={values.dia_mes}
                                    onChange={cambiarFrecuencia}
                                    errors={{ dias_semana: errors.dias_semana, dia_mes: errors.dia_mes }}
                                />
                                <HorariosNotificacionInput
                                    horarios={values.horarios}
                                    onChange={(horarios) => actualizar({ horarios })}
                                    error={errors.horarios}
                                    frecuencia={values.frecuencia}
                                    diasSemana={values.dias_semana}
                                    diaMes={values.dia_mes}
                                    fechaInicio={values.fecha_inicio}
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-4 rounded-lg bg-slate-50 p-3 sm:grid-cols-2 dark:bg-slate-800/40">
                                <div>
                                    <label className={ETIQUETA}>
                                        {values.frecuencia === 'una_vez' ? 'Fecha de envío' : 'Desde'} <Requerido />
                                    </label>
                                    <Input
                                        type="date"
                                        value={values.fecha_inicio}
                                        onChange={(e) => actualizar({ fecha_inicio: e.target.value })}
                                        className={`h-9 bg-white dark:bg-slate-900 ${claseError(errors.fecha_inicio)}`}
                                    />
                                    <ErrorCampo mensaje={errors.fecha_inicio} />
                                </div>
                                <div>
                                    <label className={ETIQUETA}>
                                        Hasta <span className="font-normal text-slate-400">(opcional)</span>
                                    </label>
                                    <Input
                                        type="date"
                                        value={values.fecha_fin}
                                        min={values.fecha_inicio || undefined}
                                        onChange={(e) => actualizar({ fecha_fin: e.target.value })}
                                        className={`h-9 bg-white dark:bg-slate-900 ${claseError(errors.fecha_fin)}`}
                                    />
                                    {errors.fecha_fin ? (
                                        <ErrorCampo mensaje={errors.fecha_fin} />
                                    ) : values.fecha_fin ? (
                                        <button
                                            type="button"
                                            onClick={() => actualizar({ fecha_fin: '' })}
                                            className="mt-1 text-[11px] text-blue-600 hover:underline dark:text-blue-400"
                                        >
                                            Quitar fecha de fin
                                        </button>
                                    ) : (
                                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Vacío = sin límite de fecha</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </Seccion>

                    <Seccion
                        numero={4}
                        titulo="Imagen"
                        descripcion="Opcional. Si no eliges una, se usa la imagen por defecto."
                        icono={ImageIcon}
                        tono="bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300"
                    >
                        <ImagenNotificacionInput
                            value={values.imagen_url}
                            onChange={(imagen_url) => actualizar({ imagen_url })}
                            error={errors.imagen_url}
                        />
                    </Seccion>
                </div>

                {/* Columna lateral */}
                <div className="lg:col-span-2">
                    <div className="space-y-4 lg:sticky lg:top-4">
                        <VistaPrevia values={values} />

                        <Seccion
                            titulo="Destinatarios"
                            descripcion={values.roles.length === 0 ? 'Sin elegir roles: se envía a todos los usuarios' : undefined}
                            icono={Users}
                            tono="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
                        >
                            <div className="flex flex-wrap gap-1.5">
                                <button
                                    type="button"
                                    aria-pressed={values.roles.length === 0}
                                    onClick={() => actualizar({ roles: [] })}
                                    className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition ${
                                        values.roles.length === 0 ? ROL_ACTIVO_DEFAULT : CHIP_INACTIVO
                                    }`}
                                >
                                    <Users className="h-3 w-3" />
                                    Todos
                                </button>
                                {roles.map((role) => {
                                    const elegido = values.roles.includes(role.id);
                                    return (
                                        <button
                                            key={role.id}
                                            type="button"
                                            aria-pressed={elegido}
                                            onClick={() => toggleRol(role.id)}
                                            className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium capitalize transition ${
                                                elegido ? (ROL_ACTIVO[role.name] ?? ROL_ACTIVO_DEFAULT) : CHIP_INACTIVO
                                            }`}
                                        >
                                            {elegido && <Check className="h-3 w-3" />}
                                            {role.display_name || role.name}
                                        </button>
                                    );
                                })}
                            </div>
                            <ErrorCampo mensaje={errors.roles} />
                        </Seccion>

                        <Seccion
                            titulo="Próximos envíos"
                            descripcion="Así quedará programada"
                            icono={CalendarClock}
                            tono="bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300"
                        >
                            <ProximosEnviosPreview programacion={programacion} activo={values.activo} />
                        </Seccion>

                        {/* Estado activo / desactivado */}
                        <button
                            type="button"
                            role="switch"
                            aria-checked={values.activo}
                            onClick={() => actualizar({ activo: !values.activo })}
                            className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                                values.activo
                                    ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10'
                                    : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40'
                            }`}
                        >
                            <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                    values.activo ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                                }`}
                            >
                                {values.activo ? <BellRing className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span
                                    className={`block text-sm font-semibold ${
                                        values.activo ? 'text-emerald-800 dark:text-emerald-200' : 'text-slate-700 dark:text-slate-200'
                                    }`}
                                >
                                    {values.activo ? 'Activa' : 'Desactivada'}
                                </span>
                                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                                    {values.activo ? 'Se enviará en los horarios programados' : 'Se guarda, pero no se envía'}
                                </span>
                            </span>
                            <span
                                className={`relative h-5 w-9 shrink-0 rounded-full transition ${values.activo ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600'}`}
                            >
                                <span
                                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${values.activo ? 'left-[18px]' : 'left-0.5'}`}
                                />
                            </span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Pie fijo */}
            <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_12px_-6px_rgba(15,23,42,0.15)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
                <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2 text-xs">
                    <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white"
                        style={{ backgroundColor: tipoActual.hex }}
                    >
                        <tipoActual.icono className="h-3 w-3" />
                    </span>
                    <span className="min-w-0 truncate text-slate-600 dark:text-slate-300">
                        {tipoActual.label} para <strong className="text-slate-800 dark:text-slate-100">{destinatarios}</strong>
                    </span>
                    {cantidadErrores > 0 ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700 ring-1 ring-rose-200 ring-inset dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30">
                            <AlertCircle className="h-3 w-3" />
                            {cantidadErrores} {cantidadErrores === 1 ? 'campo por revisar' : 'campos por revisar'}
                        </span>
                    ) : (
                        hayCambios && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700 ring-1 ring-amber-200 ring-inset dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                Cambios sin guardar
                            </span>
                        )
                    )}
                </div>
                <Button type="button" variant="outline" asChild>
                    <Link href="/notificaciones">Cancelar</Link>
                </Button>
                {accionesExtra?.({ values, hayCambios, ocupado: loading, guardar, destinatarios })}
                <Button type="submit" disabled={loading} className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700">
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    {loading ? 'Guardando…' : textoGuardar}
                </Button>
            </div>
        </form>
    );
}
