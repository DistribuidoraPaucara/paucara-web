// Contenedor genérico de formularios (crear / editar) — estilo enterprise
import { useGenericForm } from '@/application/hooks/use-generic-form';
import type { BaseEntity, BaseFormData, BaseService, FormField, ModuleConfig } from '@/domain/entities/generic';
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
    Image,
    Keyboard,
    Loader2,
    Lock,
    MapPin,
    RotateCcw,
    Save,
    User,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

interface GenericFormContainerProps<T extends BaseEntity, F extends BaseFormData> {
    entity?: T | null;
    config: ModuleConfig<T, F>;
    service: BaseService<T, F>;
    initialData: F;
    loadOptions?: (fieldKey: string) => Promise<Array<{ value: string | number; label: string }>>;
    extraData?: Record<string, unknown>;
}

const ICONOS_SECCION: Record<string, LucideIcon> = { User, Lock, CreditCard, MapPin, Calendar, Image };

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
    const etiquetaDe = (clave: string) => config.formFields.find((f) => f.key === clave)?.label ?? clave;

    // Avance de campos obligatorios
    const obligatorios = config.formFields.filter((f) => (typeof f.required === 'function' ? f.required(data) : f.required));
    const completos = obligatorios.filter((f) => !vacio(data[f.key])).length;
    const avance = obligatorios.length ? Math.round((completos / obligatorios.length) * 100) : 100;

    // Campos agrupados por sección (si el módulo define secciones)
    const secciones = useMemo(() => config.formSections ?? [], [config.formSections]);
    const conSecciones = secciones.length > 0;
    const camposPorSeccion = useMemo(() => {
        const grupos: Record<string, FormField<F>[]> = {};
        secciones.forEach((s) => (grupos[s.id] = []));
        config.formFields.forEach((f) => {
            if (f.section && grupos[f.section]) grupos[f.section].push(f);
        });
        return grupos;
    }, [config.formFields, secciones]);
    const [seccionActiva, setSeccionActiva] = useState(secciones[0]?.id ?? '');
    const erroresEnSeccion = (id: string) => (camposPorSeccion[id] ?? []).filter((f) => (errors as Record<string, string>)[f.key as string]).length;

    // Al fallar el guardado, ir a la primera sección con errores
    useEffect(() => {
        if (!conSecciones || listaErrores.length === 0) return;
        const conError = secciones.find((s) => erroresEnSeccion(s.id) > 0);
        if (conError) setSeccionActiva(conError.id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [errors]);

    const creado = fechaCorta((entity as Record<string, unknown> | null | undefined)?.created_at);
    const actualizado = fechaCorta((entity as Record<string, unknown> | null | undefined)?.updated_at);

    const campos = (lista: FormField<F>[]) => (
        <GenericFormFields<F>
            data={data}
            errors={errors as Partial<Record<keyof F, string>>}
            fields={lista}
            onChange={handleFieldChange}
            disabled={processing}
            loadOptions={loadOptions}
            extraData={extraData}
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
                                        onClick={() => {
                                            const seccion = config.formFields.find((f) => f.key === clave)?.section;
                                            if (seccion) setSeccionActiva(seccion);
                                            setTimeout(() => document.getElementById(clave)?.focus(), 50);
                                        }}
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

                <div className="grid gap-4 xl:grid-cols-[1fr_17rem]">
                    <form
                        id="generic-form"
                        onSubmit={handleSubmit}
                        className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                    >
                        {conSecciones ? (
                            <div className="grid md:grid-cols-[13rem_1fr]">
                                <nav
                                    aria-label="Secciones del formulario"
                                    className="flex gap-1 overflow-x-auto border-b border-slate-100 p-2 md:flex-col md:border-r md:border-b-0 dark:border-slate-800"
                                >
                                    {secciones.map((s) => {
                                        const Ic = s.icon ? ICONOS_SECCION[s.icon] : undefined;
                                        const activa = seccionActiva === s.id;
                                        const nErr = erroresEnSeccion(s.id);
                                        return (
                                            <button
                                                key={s.id}
                                                type="button"
                                                onClick={() => setSeccionActiva(s.id)}
                                                aria-current={activa ? 'step' : undefined}
                                                className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                                                    activa
                                                        ? 'bg-blue-50 font-medium text-blue-700 dark:bg-blue-500/10 dark:text-blue-300'
                                                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                                                }`}
                                            >
                                                {Ic && <Ic className="h-4 w-4 shrink-0" />}
                                                <span className="flex-1 whitespace-nowrap">{s.title}</span>
                                                {nErr > 0 && (
                                                    <span className="rounded-full bg-red-500 px-1.5 text-[10px] font-semibold text-white">
                                                        {nErr}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </nav>
                                <div className="min-w-0 p-4 sm:p-5">
                                    {secciones.map((s) => (
                                        <div key={s.id} className={seccionActiva === s.id ? 'space-y-5' : 'hidden'}>
                                            <div>
                                                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{s.title}</h2>
                                                {s.description && <p className="text-xs text-slate-500">{s.description}</p>}
                                            </div>
                                            {campos(camposPorSeccion[s.id] ?? [])}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
                                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Datos generales</h2>
                                    <p className="text-xs text-slate-500">Los campos con * son obligatorios.</p>
                                </div>
                                <div className="p-4 sm:p-5">{campos(config.formFields)}</div>
                            </>
                        )}
                    </form>

                    {/* Recuadro de color: avance y datos del registro */}
                    <aside className="h-fit space-y-4 rounded-xl bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 p-4 dark:from-blue-500/10 dark:via-indigo-500/10 dark:to-violet-500/10">
                        <div>
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold tracking-wide text-indigo-700 uppercase dark:text-indigo-300">Obligatorios</span>
                                <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                                    {completos}/{obligatorios.length}
                                </span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/80 dark:bg-slate-900/60">
                                <div
                                    className={`h-full rounded-full transition-all ${avance === 100 ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                                    style={{ width: `${avance}%` }}
                                />
                            </div>
                            <p
                                className={`mt-1.5 flex items-center gap-1 text-xs ${avance === 100 ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500'}`}
                            >
                                {avance === 100 ? (
                                    <>
                                        <CheckCircle2 className="h-3.5 w-3.5" /> Listo para guardar
                                    </>
                                ) : (
                                    `Faltan ${obligatorios.length - completos} campo${obligatorios.length - completos === 1 ? '' : 's'}`
                                )}
                            </p>
                        </div>

                        {obligatorios.length > 0 && avance < 100 && (
                            <ul className="space-y-1 text-xs">
                                {obligatorios
                                    .filter((f) => vacio(data[f.key]))
                                    .map((f) => (
                                        <li key={String(f.key)}>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (f.section) setSeccionActiva(f.section);
                                                    setTimeout(() => document.getElementById(String(f.key))?.focus(), 50);
                                                }}
                                                className="text-left text-slate-600 hover:text-indigo-700 hover:underline dark:text-slate-300"
                                            >
                                                • {f.label}
                                            </button>
                                        </li>
                                    ))}
                            </ul>
                        )}

                        {isEditing && (creado || actualizado) && (
                            <dl className="space-y-1.5 border-t border-indigo-200/60 pt-3 text-xs dark:border-indigo-500/20">
                                {creado && (
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-slate-500">Creado</dt>
                                        <dd className="text-right text-slate-700 dark:text-slate-200">{creado}</dd>
                                    </div>
                                )}
                                {actualizado && (
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-slate-500">Última edición</dt>
                                        <dd className="text-right text-slate-700 dark:text-slate-200">{actualizado}</dd>
                                    </div>
                                )}
                            </dl>
                        )}

                        <p className="flex items-center gap-1.5 border-t border-indigo-200/60 pt-3 text-[11px] text-slate-500 dark:border-indigo-500/20">
                            <Keyboard className="h-3.5 w-3.5" />
                            <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px] dark:border-slate-600 dark:bg-slate-900">
                                Ctrl
                            </kbd>
                            +
                            <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px] dark:border-slate-600 dark:bg-slate-900">
                                S
                            </kbd>
                            para guardar
                        </p>
                    </aside>
                </div>
            </div>
        </>
    );
}
