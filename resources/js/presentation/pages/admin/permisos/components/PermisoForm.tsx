// Formulario de un permiso: lo comparten las pantallas de crear y editar
import type { FormSection } from '@/domain/entities/generic';
import { NotificationService } from '@/infrastructure/services/notification.service';
import AppLayout from '@/layouts/app-layout';
import FormBentoGrid from '@/presentation/components/generic/form-bento-grid';
import InputError from '@/presentation/components/input-error';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { Textarea } from '@/presentation/components/ui/textarea';
import { moduloDe, nombreModulo } from '@/presentation/components/usuarios/permisos.utils';
import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, FileText, KeyRound, Loader2, Lock, Save } from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';

interface PermisoFormProps {
    /** Sin permiso se está creando uno nuevo */
    permiso?: { id: number; name: string; description?: string | null; guard_name: string };
    modulos?: string[];
}

const ICONOS = { KeyRound, FileText };

const SECCIONES: FormSection[] = [
    { id: 'identificador', title: 'Identificador', description: 'Nombre con el que el sistema lo reconoce', icon: 'KeyRound', accent: 'violet' },
    { id: 'descripcion', title: 'Descripción', description: 'Lo que verá quien asigne el permiso', icon: 'FileText', accent: 'blue' },
];

const MAX_DESCRIPCION = 500;

const SELECT =
    'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
const ETIQUETA = 'gap-0.5 text-xs font-medium text-slate-600 dark:text-slate-300';
const AYUDA = 'text-xs text-slate-500 dark:text-slate-400';

export default function PermisoForm({ permiso, modulos = [] }: PermisoFormProps) {
    const { data, setData, post, put, errors, processing } = useForm({
        name: permiso?.name ?? '',
        description: permiso?.description ?? '',
        guard_name: permiso?.guard_name ?? 'web',
    });

    const titulo = permiso ? 'Editar permiso' : 'Nuevo permiso';
    const modulo = data.name.includes('.') ? moduloDe(data.name) : '';

    const guardar = (e: FormEvent) => {
        e.preventDefault();
        const opciones = {
            onSuccess: () => NotificationService.success(permiso ? 'Permiso actualizado.' : 'Permiso creado.'),
            onError: () => NotificationService.error('No se pudo guardar. Revisa los campos marcados.'),
        };
        if (permiso) put(`/permisos/${permiso.id}`, opciones);
        else post('/permisos', opciones);
    };

    const contenido: Record<string, () => ReactNode> = {
        identificador: () =>
            permiso ? (
                <div className="space-y-1.5">
                    <p className="flex min-h-9 items-center gap-2 rounded-md bg-slate-100 px-2.5 py-1.5 font-mono text-sm break-all text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        {permiso.name}
                    </p>
                    <p className={AYUDA}>
                        Módulo {nombreModulo(moduloDe(permiso.name))} · guard {permiso.guard_name}. El nombre no se puede cambiar.
                    </p>
                </div>
            ) : (
                <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                    <div className="space-y-1">
                        <Label htmlFor="name" className={ETIQUETA}>
                            Nombre<span className="text-red-500">*</span>
                        </Label>
                        <Input
                            id="name"
                            list="modulos-permiso"
                            value={data.name}
                            onChange={(e) => setData('name', e.target.value)}
                            placeholder="usuarios.manage"
                            maxLength={255}
                            autoComplete="off"
                            autoFocus
                            required
                            disabled={processing}
                            aria-invalid={!!errors.name}
                            className="h-9 font-mono"
                        />
                        <datalist id="modulos-permiso">
                            {modulos.map((m) => (
                                <option key={m} value={`${m}.`} />
                            ))}
                        </datalist>
                        {errors.name ? (
                            <InputError message={errors.name} className="text-xs" />
                        ) : (
                            <p className={AYUDA}>
                                {!modulo
                                    ? 'Formato: módulo.acción'
                                    : modulos.includes(modulo)
                                      ? `Se agrupará en ${nombreModulo(modulo)}.`
                                      : `Se creará el módulo ${nombreModulo(modulo)}.`}
                            </p>
                        )}
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="guard_name" className={ETIQUETA}>
                            Guard<span className="text-red-500">*</span>
                        </Label>
                        <select
                            id="guard_name"
                            value={data.guard_name}
                            onChange={(e) => setData('guard_name', e.target.value)}
                            disabled={processing}
                            className={SELECT}
                        >
                            <option value="web">web</option>
                            <option value="api">api</option>
                            <option value="sanctum">sanctum</option>
                        </select>
                        <InputError message={errors.guard_name} className="text-xs" />
                    </div>
                </div>
            ),
        descripcion: () => (
            <div className="space-y-1">
                <Textarea
                    id="description"
                    aria-label="Descripción"
                    value={data.description}
                    onChange={(e) => setData('description', e.target.value)}
                    rows={3}
                    maxLength={MAX_DESCRIPCION}
                    placeholder="Ej.: Administrar usuarios"
                    autoFocus={!!permiso}
                    disabled={processing}
                    aria-invalid={!!errors.description}
                />
                <div className="flex justify-between gap-2">
                    <InputError message={errors.description} className="text-xs" />
                    <span className={`${AYUDA} ml-auto tabular-nums`}>
                        {data.description.length}/{MAX_DESCRIPCION}
                    </span>
                </div>
            </div>
        ),
    };

    const erroresPorSeccion: Record<string, number> = {
        identificador: Number(!!errors.name) + Number(!!errors.guard_name),
        descripcion: Number(!!errors.description),
    };

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Permisos', href: '/permisos' },
                { title: titulo, href: permiso ? `/permisos/${permiso.id}/edit` : '/permisos/create' },
            ]}
        >
            <Head title={titulo} />

            <form onSubmit={guardar} className="space-y-3 p-3 sm:p-4">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <Link
                            href="/permisos"
                            title="Volver a permisos"
                            aria-label="Volver a permisos"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                        <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ${
                                permiso ? 'from-amber-500 to-orange-600' : 'from-violet-500 to-indigo-600'
                            }`}
                        >
                            <KeyRound className="h-4 w-4" />
                        </span>
                        <h1 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                            {titulo}
                            {permiso && <span className="ml-2 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">#{permiso.id}</span>}
                        </h1>
                    </div>
                    <Button type="submit" className="h-9 bg-blue-600 text-white hover:bg-blue-700" disabled={processing}>
                        {processing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
                        {permiso ? 'Guardar cambios' : 'Guardar'}
                    </Button>
                </header>

                <FormBentoGrid
                    secciones={SECCIONES}
                    iconos={ICONOS}
                    erroresEnSeccion={(id) => erroresPorSeccion[id]}
                    renderCampos={(s) => contenido[s.id]()}
                />
            </form>
        </AppLayout>
    );
}
