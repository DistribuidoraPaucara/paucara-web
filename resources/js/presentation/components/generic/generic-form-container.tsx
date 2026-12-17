// Contenedor genérico de formularios (crear / editar) — estilo enterprise
import { useGenericForm } from '@/application/hooks/use-generic-form';
import type { BaseEntity, BaseFormData, BaseService, FormField, FormSection, ModuleConfig } from '@/domain/entities/generic';
import FormBentoGrid, { idSeccion } from '@/presentation/components/generic/form-bento-grid';
import GenericFormFields from '@/presentation/components/generic/generic-form-fields';
import { nuevoONueva } from '@/presentation/components/generic/genero';
import { Button } from '@/presentation/components/ui/button';
import { Head, Link } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowLeft,
    Calendar,
    CheckCircle2,
    CreditCard,
    FilePen,
    FilePlus2,
    FileText,
    Image,
    Loader2,
    Lock,
    MapPin,
    MessageSquare,
    RotateCcw,
    Save,
    SlidersHorizontal,
    User,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, type ReactNode } from 'react';

interface GenericFormContainerProps<T extends BaseEntity, F extends BaseFormData> {
    entity?: T | null;
    config: ModuleConfig<T, F>;
    service: BaseService<T, F>;
    initialData: F;
    loadOptions?: (fieldKey: string) => Promise<Array<{ value: string | number; label: string }>>;
    extraData?: Record<string, unknown>;
    resumen?: ReactNode; // Franja de datos bajo la barra superior
}

const ICONOS_SECCION: Record<string, LucideIcon> = {
    User,
    Lock,
    CreditCard,
    MapPin,
    Calendar,
    Image,
    FileText,
    SlidersHorizontal,
    MessageSquare,
};

// Reparto de los módulos que no definen formSections
const seccionAutomatica = (tipo: string) => (tipo === 'boolean' ? 'opciones' : tipo === 'file' ? 'imagenes' : 'datos');

const seccionesAutomaticas = (grupos: Record<string, Array<{ type: string }>>): FormSection[] => {
    const cortos = (grupos.datos ?? []).filter((f) => f.type !== 'textarea').length;
    const todas: FormSection[] = [
        {
            id: 'datos',
            title: 'Datos generales',
            icon: 'FileText',
            accent: 'blue',
            columns: cortos >= 3 ? 3 : cortos === 2 ? 2 : 1,
            gridClassName: 'md:col-span-2 xl:col-span-8',
        },
        { id: 'opciones', title: 'Opciones', icon: 'SlidersHorizontal', accent: 'emerald', columns: 1, gridClassName: 'md:col-span-2 xl:col-span-4' },
        { id: 'imagenes', title: 'Imágenes', icon: 'Image', accent: 'pink', columns: 2, gridClassName: 'md:col-span-2 xl:col-span-12' },
    ];
    return todas.filter((s) => grupos[s.id]?.length);
};

// 'direcciones.0.latitud' → 'direcciones'
const campoBase = (clave: string) => clave.split('.')[0];

const vacio = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

const fechaCorta = (v: unknown) => {
    if (typeof v !== 'string' || !v) return null;
    const d = new Date(v);
    return isNaN(d.getTime())
        ? null
        : d.toLocaleString('es-BO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export default function GenericFormContainer<T extends BaseEntity, F extends BaseFormData>({
    entity,
    config,
    service,
    initialData,
    loadOptions,
    extraData,
    resumen,
}: GenericFormContainerProps<T, F>) {
    // Valores por defecto de cada campo, solo al crear
    const dataWithDefaults = !entity
        ? config.formFields.reduce(
              (acc, field) => {
                  if (field.defaultValue !== undefined && (acc[field.key] === undefined || acc[field.key] === null)) {
                      (acc as Record<string, unknown>)[field.key as string] = field.defaultValue;
                  }
                  return acc;
              },
              { ...initialData } as F,
          )
        : initialData;

    const { data, errors, processing, handleSubmit, handleFieldChange, handleReset, isEditing } = useGenericForm(entity, service, dataWithDefaults);

    // Detección automática de localidad desde el mapa
    useEffect(() => {
        const alDetectar = (event: Event) => {
            const { localidadId } = (event as CustomEvent).detail ?? {};
            if (localidadId) handleFieldChange('localidad_id', localidadId);
        };
        window.addEventListener('localidadDetected', alDetectar);
        return () => window.removeEventListener('localidadDetected', alDetectar);
    }, [handleFieldChange]);

    // Ctrl/⌘ + S guarda el formulario
    useEffect(() => {
        const alTeclear = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                (document.getElementById('generic-form') as HTMLFormElement | null)?.requestSubmit();
            }
        };
        window.addEventListener('keydown', alTeclear);
        return () => window.removeEventListener('keydown', alTeclear);
    }, []);

    const Icono = config.icon;
    const titulo = isEditing ? `Editar ${config.singularName}` : nuevoONueva(config.singularName);
    const nombreEntidad =
        entity && typeof (entity as Record<string, unknown>).nombre === 'string' ? String((entity as Record<string, unknown>).nombre) : null;

    const listaErrores = Object.entries(errors as Record<string, string>);
    const etiquetaDe = (clave: string) => config.formFields.find((f) => f.key === campoBase(clave))?.label ?? clave;

    // Avance de campos obligatorios
    const obligatorios = config.formFields.filter(
        (f) =>
            !f.hidden && (typeof f.visible !== 'function' || f.visible(data)) && (typeof f.required === 'function' ? f.required(data) : f.required),
    );
    const completos = obligatorios.filter((f) => !vacio(data[f.key])).length;
    const avance = obligatorios.length ? Math.round((completos / obligatorios.length) * 100) : 100;

    // Tarjetas del formulario: las que define el módulo o, si no define, un reparto automático
    const { secciones, camposPorSeccion } = useMemo(() => {
        const definidas = config.formSections ?? [];
        const grupos: Record<string, FormField<F>[]> = {};
        if (definidas.length > 0) {
            definidas.forEach((s) => (grupos[s.id] = config.formFields.filter((f) => f.section === s.id)));
            return { secciones: definidas, camposPorSeccion: grupos };
        }
        config.formFields.filter((f) => !f.hidden).forEach((f) => (grupos[seccionAutomatica(f.type)] ??= []).push(f));
        // Las áreas de texto ocupan toda la fila: van al final para no dejar huecos
        grupos.datos?.sort((a, b) => Number(a.type === 'textarea') - Number(b.type === 'textarea'));
        return { secciones: seccionesAutomaticas(grupos), camposPorSeccion: grupos };
    }, [config.formFields, config.formSections]);
    const seccionDe = (clave: string) => secciones.find((s) => camposPorSeccion[s.id].some((f) => f.key === clave))?.id;
    const erroresEnSeccion = (id: string) => listaErrores.filter(([clave]) => camposPorSeccion[id]?.some((f) => f.key === campoBase(clave))).length;

    // Muestra el campo (o su tarjeta, si es un campo personalizado) y le da el foco
    const irAlCampo = (clave: string) => {
        const base = campoBase(clave);
        const seccion = seccionDe(base);
        const campo = document.getElementById(base);
        const destino = campo ?? (seccion ? document.getElementById(idSeccion(seccion)) : null);
        destino?.scrollIntoView({ block: 'center' });
        campo?.focus({ preventScroll: true });
    };

    // Al fallar el guardado, ir al primer campo con error
    useEffect(() => {
        if (listaErrores.length > 0) irAlCampo(listaErrores[0][0]);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [errors]);

    const creado = fechaCorta((entity as Record<string, unknown> | null | undefined)?.created_at);
    const actualizado = fechaCorta((entity as Record<string, unknown> | null | undefined)?.updated_at);

    const campos = (lista: FormField<F>[], columns?: 1 | 2 | 3) => (
        <GenericFormFields<F>
            data={data}
            errors={errors as Partial<Record<keyof F, string>>}
            fields={lista}
            onChange={handleFieldChange}
            disabled={processing}
            loadOptions={loadOptions}
            extraData={extraData}
            columns={columns}
        />
    );

    return (
        <>
            <Head title={titulo} />

            <div className="space-y-3 p-3 sm:p-4">
                {/* Barra superior fija con las acciones */}
                <header className="sticky top-12 z-20 -mx-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur sm:-mx-4 sm:px-4 dark:border-slate-800 dark:bg-slate-950/90">
                    <div className="flex min-w-0 items-center gap-3">
                        <Link
                            href={service.indexUrl()}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                            title={`Volver a ${config.pluralName}`}
                            aria-label={`Volver a ${config.pluralName}`}
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                        <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${
                                isEditing ? 'bg-gradient-to-br from-amber-500 to-orange-600' : 'bg-gradient-to-br from-blue-500 to-indigo-600'
                            }`}
                        >
                            {Icono ? (
                                <Icono className="h-4.5 w-4.5" />
                            ) : isEditing ? (
                                <FilePen className="h-4.5 w-4.5" />
                            ) : (
                                <FilePlus2 className="h-4.5 w-4.5" />
                            )}
                        </span>
                        <div className="min-w-0">
                            <h1 className="truncate text-base font-semibold text-slate-900 first-letter:uppercase dark:text-white">
                                {titulo}
                                {isEditing && entity?.id && <span className="ml-2 font-mono text-xs font-normal text-slate-400">#{entity.id}</span>}
                            </h1>
                            <p className="truncate text-xs text-slate-500">{nombreEntidad ?? config.displayName}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {processing && (
                            <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:inline-flex">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Guardando…
                            </span>
                        )}
                        {obligatorios.length > 0 && (
                            <button
                                type="button"
                                disabled={avance === 100}
                                onClick={() => {
                                    const pendiente = obligatorios.find((f) => vacio(data[f.key]));
                                    if (pendiente) irAlCampo(String(pendiente.key));
                                }}
                                title={avance === 100 ? 'Campos obligatorios completos' : 'Ir al siguiente campo obligatorio'}
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${
                                    avance === 100
                                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                                        : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20'
                                }`}
                            >
                                {avance === 100 && <CheckCircle2 className="h-3.5 w-3.5" />}
                                {completos}/{obligatorios.length}
                                <span className="hidden sm:inline">obligatorios</span>
                            </button>
                        )}
                        <Button type="button" variant="ghost" size="sm" onClick={handleReset} disabled={processing} title="Deshacer los cambios">
                            <RotateCcw className="mr-1.5 h-4 w-4" />
                            <span className="hidden sm:inline">Descartar</span>
                        </Button>
                        <Button
                            type="submit"
                            form="generic-form"
                            size="sm"
                            disabled={processing}
                            className="bg-blue-600 text-white hover:bg-blue-700"
                            title="Guardar (Ctrl + S)"
                        >
                            {processing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
                            {isEditing ? 'Guardar cambios' : 'Guardar'}
                        </Button>
                    </div>
                </header>

                {resumen}

                {/* Errores: cada uno lleva al campo */}
                {listaErrores.length > 0 && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-500/30 dark:bg-red-500/10">
                        <p className="flex items-center gap-2 text-sm font-semibold text-red-800 dark:text-red-300">
                            <AlertCircle className="h-4 w-4" />
                            {listaErrores.length === 1 ? 'Hay 1 campo por corregir' : `Hay ${listaErrores.length} campos por corregir`}
                        </p>
                        <ul className="mt-1.5 flex flex-wrap gap-1.5">
                            {listaErrores.map(([clave, msg]) => (
                                <li key={clave}>
                                    <button
                                        type="button"
                                        onClick={() => irAlCampo(clave)}
                                        className="rounded-full bg-white px-2 py-0.5 text-xs text-red-700 ring-1 ring-red-200 hover:bg-red-100 dark:bg-slate-900 dark:text-red-300 dark:ring-red-500/30"
                                        title={msg}
                                    >
                                        {etiquetaDe(clave)}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <form id="generic-form" onSubmit={handleSubmit} className="space-y-3">
                    <FormBentoGrid
                        secciones={secciones}
                        iconos={ICONOS_SECCION}
                        erroresEnSeccion={erroresEnSeccion}
                        renderCampos={(s) => campos(camposPorSeccion[s.id] ?? [], s.columns)}
                    />
                    <p className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-slate-500">
                        <span>
                            <span className="text-red-500">*</span> Obligatorio
                        </span>
                        <span>Ctrl + S para guardar</span>
                        {isEditing && creado && <span>Creado {creado}</span>}
                        {isEditing && actualizado && <span>Última edición {actualizado}</span>}
                    </p>
                </form>
            </div>
        </>
    );
}
