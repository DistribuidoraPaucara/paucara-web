// Formulario de un módulo del menú lateral, el mismo para crear y editar
import type { ModuloFormData, ModuloSidebar } from '@/domain/entities/admin-permisos';
import type { FormSection } from '@/domain/entities/generic';
import { cn } from '@/lib/utils';
import { PermisosMultiSelect } from '@/presentation/components/forms/permisos-multi-select';
import FormBentoGrid from '@/presentation/components/generic/form-bento-grid';
import InputError from '@/presentation/components/input-error';
import { CATEGORIAS, claveCategoria } from '@/presentation/components/menu-compartido';
import { Button } from '@/presentation/components/ui/button';
import { Checkbox } from '@/presentation/components/ui/checkbox';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { Textarea } from '@/presentation/components/ui/textarea';
import type { LucideIcon } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { FolderTree, Globe, Loader2, PanelLeft, Save, Search, Shapes, ShieldCheck } from 'lucide-react';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';

interface ModuloFormProps {
    data: ModuloFormData;
    errors: Record<string, string>;
    processing: boolean;
    onSubmit: (e: FormEvent) => void;
    onChange: <K extends keyof ModuloFormData>(key: K, value: ModuloFormData[K]) => void;
    onCancel?: () => void;
    submitLabel: string;
    modulosPadre: ModuloSidebar[];
    /** Un módulo con submenús no puede pasar a ser submenú: el menú solo tiene dos niveles */
    tieneSubmodulos?: boolean;
}

// Los íconos se guardan por nombre, igual que en el menú lateral
const iconoPorNombre = LucideIcons as unknown as Record<string, LucideIcon>;
const TODOS_LOS_ICONOS = Object.keys(LucideIcons.icons);

const ICONOS_FRECUENTES = (
    'Home BarChart3 TrendingUp TrendingDown Activity ShoppingCart ShoppingBag Package Package2 PackageCheck Boxes Archive Truck MapPin ' +
    'Building Building2 Users User UserPlus UserCheck HandCoins Wallet CreditCard DollarSign Calculator FileText FileCheck FileUp ' +
    'ClipboardList List Plus Upload Download Printer Image Calendar Clock History RotateCcw ArrowUpDown ArrowRightLeft ArrowRight ' +
    'GitBranch FolderTree FolderOpen Tags Ruler Sliders Settings Shield Lock Bell BellRing AlertCircle AlertTriangle CheckCircle Trophy'
)
    .split(' ')
    .filter((nombre) => iconoPorNombre[nombre]);

const MAX_ICONOS = 60;

const ICONOS_SECCION = { PanelLeft, FolderTree, Shapes, ShieldCheck };

const CAMPOS_POR_SECCION: Record<string, string[]> = {
    datos: ['titulo', 'ruta', 'descripcion'],
    ubicacion: ['es_submenu', 'modulo_padre_id', 'categoria', 'orden', 'activo', 'visible_dashboard'],
    icono: ['icono'],
    acceso: ['permisos'],
};

const SECCIONES: FormSection[] = [
    { id: 'datos', title: 'Datos del módulo', icon: 'PanelLeft', accent: 'blue' },
    { id: 'ubicacion', title: 'Ubicación en el menú', icon: 'FolderTree', accent: 'violet' },
    { id: 'icono', title: 'Ícono', icon: 'Shapes', accent: 'amber' },
    { id: 'acceso', title: 'Quién puede verlo', icon: 'ShieldCheck', accent: 'emerald' },
];

const SELECT =
    'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

export function ModuloForm({
    data,
    errors,
    processing,
    onSubmit,
    onChange,
    onCancel,
    submitLabel,
    modulosPadre,
    tieneSubmodulos = false,
}: ModuloFormProps) {
    const [buscarIcono, setBuscarIcono] = useState('');

    const iconosVisibles = useMemo(() => {
        const q = buscarIcono.trim().toLowerCase();
        if (q) return TODOS_LOS_ICONOS.filter((n) => n.toLowerCase().includes(q)).slice(0, MAX_ICONOS);
        // El ícono elegido siempre está a la vista, aunque no sea de los frecuentes
        return iconoPorNombre[data.icono] && !ICONOS_FRECUENTES.includes(data.icono) ? [data.icono, ...ICONOS_FRECUENTES] : ICONOS_FRECUENTES;
    }, [buscarIcono, data.icono]);

    const padre = modulosPadre.find((m) => String(m.id) === data.modulo_padre_id);
    // El menú agrupa por estas categorías; cualquier otro valor se muestra en "General"
    const categoria = CATEGORIAS.find((c) => c.clave === claveCategoria(data.es_submenu ? padre?.categoria : data.categoria)) ?? CATEGORIAS[0];
    const IconoElegido = iconoPorNombre[data.icono];

    // Laravel devuelve "permisos.0" cuando falla un elemento de la lista
    const errorDe = (campo: string) => Object.entries(errors).find(([clave]) => clave.split('.')[0] === campo)?.[1];

    const cambiarTipo = (esSubmenu: boolean) => {
        onChange('es_submenu', esSubmenu);
        // Un módulo principal con padre saldría dos veces en el menú
        if (!esSubmenu) onChange('modulo_padre_id', '');
    };

    const cambiarCategoria = (clave: string) =>
        onChange('categoria', clave === 'general' ? '' : (CATEGORIAS.find((c) => c.clave === clave)?.label ?? ''));

    const campo = (nombre: keyof ModuloFormData, etiqueta: string, control: ReactNode, opciones: { obligatorio?: boolean; ayuda?: string } = {}) => {
        const error = errorDe(nombre);
        return (
            <div className="space-y-1">
                <Label htmlFor={nombre} className="gap-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {etiqueta}
                    {opciones.obligatorio && <span className="text-red-500">*</span>}
                </Label>
                {control}
                {error ? (
                    <InputError message={error} className="text-xs" />
                ) : (
                    opciones.ayuda && <p className="text-xs text-slate-500 dark:text-slate-400">{opciones.ayuda}</p>
                )}
            </div>
        );
    };

    const casilla = (nombre: 'activo' | 'visible_dashboard', etiqueta: string) => (
        <label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:text-slate-200 dark:hover:border-slate-700">
            <Checkbox
                className="border-slate-300 dark:border-slate-500"
                checked={data[nombre]}
                disabled={processing}
                onCheckedChange={(v) => onChange(nombre, v === true)}
            />
            {etiqueta}
        </label>
    );

    const seccionDatos = () => (
        <div className="space-y-3">
            {campo(
                'titulo',
                'Título',
                <Input
                    id="titulo"
                    value={data.titulo}
                    onChange={(e) => onChange('titulo', e.target.value)}
                    placeholder="Ej. Ventas"
                    maxLength={255}
                    disabled={processing}
                    aria-invalid={!!errorDe('titulo')}
                    className="h-9"
                    required
                />,
                { obligatorio: true },
            )}
            {campo(
                'ruta',
                'Ruta',
                <Input
                    id="ruta"
                    value={data.ruta}
                    onChange={(e) => onChange('ruta', e.target.value)}
                    placeholder="/ventas"
                    maxLength={500}
                    disabled={processing}
                    aria-invalid={!!errorDe('ruta')}
                    className="h-9 font-mono text-sm"
                    required
                />,
                { obligatorio: true, ayuda: 'La página que se abre al hacer clic.' },
            )}
            {campo(
                'descripcion',
                'Descripción',
                <Textarea
                    id="descripcion"
                    value={data.descripcion}
                    onChange={(e) => onChange('descripcion', e.target.value)}
                    placeholder="Opcional"
                    maxLength={500}
                    disabled={processing}
                    rows={2}
                />,
            )}
        </div>
    );

    const seccionUbicacion = () => (
        <div className="space-y-3">
            <div role="group" aria-label="Tipo de módulo" className="grid grid-cols-2 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                {[
                    { valor: false, label: 'Módulo principal' },
                    { valor: true, label: 'Submenú' },
                ].map((o) => (
                    <button
                        key={o.label}
                        type="button"
                        aria-pressed={data.es_submenu === o.valor}
                        disabled={processing || (o.valor && tieneSubmodulos)}
                        title={o.valor && tieneSubmodulos ? 'Tiene submenús propios: muévelos primero' : undefined}
                        onClick={() => cambiarTipo(o.valor)}
                        className={cn(
                            'h-8 rounded px-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50',
                            data.es_submenu === o.valor
                                ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-950 dark:text-violet-300'
                                : 'text-slate-600 dark:text-slate-300',
                        )}
                    >
                        {o.label}
                    </button>
                ))}
            </div>
            <InputError message={errorDe('es_submenu')} className="text-xs" />

            <div className="grid grid-cols-[1fr_6rem] gap-3">
                {data.es_submenu
                    ? campo(
                          'modulo_padre_id',
                          'Dentro de',
                          <select
                              id="modulo_padre_id"
                              value={data.modulo_padre_id}
                              onChange={(e) => onChange('modulo_padre_id', e.target.value)}
                              disabled={processing}
                              className={SELECT}
                              required
                          >
                              <option value="">Elige un módulo</option>
                              {modulosPadre.map((m) => (
                                  <option key={m.id} value={String(m.id)}>
                                      {m.titulo}
                                      {m.activo === false ? ' (inactivo)' : ''}
                                  </option>
                              ))}
                          </select>,
                          { obligatorio: true },
                      )
                    : campo(
                          'categoria',
                          'Categoría',
                          <select
                              id="categoria"
                              value={categoria.clave}
                              onChange={(e) => cambiarCategoria(e.target.value)}
                              disabled={processing}
                              className={SELECT}
                          >
                              {CATEGORIAS.map((c) => (
                                  <option key={c.clave} value={c.clave}>
                                      {c.label}
                                  </option>
                              ))}
                          </select>,
                          { ayuda: 'Define el grupo y el color en el menú.' },
                      )}
                {campo(
                    'orden',
                    'Orden',
                    <Input
                        id="orden"
                        type="number"
                        min={0}
                        value={data.orden}
                        onChange={(e) => onChange('orden', parseInt(e.target.value) || 0)}
                        disabled={processing}
                        className="h-9 tabular-nums"
                        required
                    />,
                    { obligatorio: true },
                )}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
                {casilla('activo', 'Activo en el menú')}
                {casilla('visible_dashboard', 'Visible en dashboard')}
            </div>
            {data.es_submenu && padre?.activo === false && (
                <p className="text-xs text-amber-800 dark:text-amber-300">No se verá en el menú mientras {padre.titulo} esté inactivo.</p>
            )}
        </div>
    );

    const seccionIcono = () => (
        <div className="space-y-2">
            <div className="flex items-center gap-2">
                <div
                    title="Así se verá en el menú"
                    className={cn('flex h-9 max-w-[50%] min-w-0 shrink-0 items-center gap-2 rounded-lg px-2', categoria.tono.fila)}
                >
                    <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-md', categoria.tono.activo)}>
                        {IconoElegido ? <IconoElegido className="h-3.5 w-3.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                    </span>
                    <span className={cn('truncate text-sm font-semibold', categoria.tono.texto)}>{data.titulo || 'Título'}</span>
                </div>
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                        type="search"
                        aria-label="Buscar ícono"
                        placeholder="En inglés: truck, box…"
                        value={buscarIcono}
                        onChange={(e) => setBuscarIcono(e.target.value)}
                        // Enter aquí no debe guardar el formulario
                        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                        className="h-9 pl-8"
                    />
                </div>
            </div>
            <div
                role="group"
                aria-label="Íconos"
                className="grid max-h-44 grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1 overflow-y-auto p-0.5"
            >
                {iconosVisibles.map((nombre) => {
                    const Icono = iconoPorNombre[nombre];
                    const elegido = nombre === data.icono;
                    return (
                        <button
                            key={nombre}
                            type="button"
                            title={nombre}
                            aria-label={nombre}
                            aria-pressed={elegido}
                            disabled={processing}
                            onClick={() => onChange('icono', nombre)}
                            className={cn(
                                'flex h-9 items-center justify-center rounded-md',
                                elegido
                                    ? 'bg-amber-100 text-amber-800 ring-2 ring-amber-500 dark:bg-amber-500/20 dark:text-amber-200'
                                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
                            )}
                        >
                            <Icono className="h-4 w-4" />
                        </button>
                    );
                })}
            </div>
            {iconosVisibles.length === 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">No hay íconos con ese nombre. Prueba en inglés.</p>
            )}
            <InputError message={errorDe('icono')} className="text-xs" />
        </div>
    );

    const seccionAcceso = () => (
        <div className="space-y-2">
            <PermisosMultiSelect
                value={data.permisos}
                onChange={(permisos) => onChange('permisos', permisos)}
                placeholder="Elige uno o más permisos"
                disabled={processing}
                error={errorDe('permisos')}
            />
            {data.permisos.length === 0 && data.es_submenu ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sin permisos propios: lo verá quien pueda ver {padre?.titulo ?? 'su módulo principal'}.
                </p>
            ) : data.permisos.length === 0 ? (
                <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                    <Globe className="mt-px h-3.5 w-3.5 shrink-0" />
                    Sin permisos, lo verán todos los usuarios.
                </p>
            ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    {data.permisos.length === 1
                        ? 'Lo verá quien tenga este permiso.'
                        : `Lo verá quien tenga al menos uno de estos ${data.permisos.length} permisos.`}
                </p>
            )}
        </div>
    );

    const contenido: Record<string, () => ReactNode> = {
        datos: seccionDatos,
        ubicacion: seccionUbicacion,
        icono: seccionIcono,
        acceso: seccionAcceso,
    };

    return (
        <form onSubmit={onSubmit} className="space-y-3">
            <FormBentoGrid
                secciones={SECCIONES}
                iconos={ICONOS_SECCION}
                erroresEnSeccion={(id) => Object.keys(errors).filter((clave) => CAMPOS_POR_SECCION[id]?.includes(clave.split('.')[0])).length}
                renderCampos={(s) => contenido[s.id]()}
            />
            <div className="flex justify-end gap-2">
                {onCancel && (
                    <Button type="button" variant="outline" className="h-9" onClick={onCancel} disabled={processing}>
                        Cancelar
                    </Button>
                )}
                <Button type="submit" className="h-9 bg-blue-600 text-white hover:bg-blue-700" disabled={processing}>
                    {processing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
                    {submitLabel}
                </Button>
            </div>
        </form>
    );
}
