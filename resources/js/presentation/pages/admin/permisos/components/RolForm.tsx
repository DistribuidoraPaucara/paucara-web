// Formulario de un rol: lo comparten las pantallas de crear y editar
import type { Role } from '@/domain/entities/admin-permisos';
import type { FormSection } from '@/domain/entities/generic';
import { NotificationService } from '@/infrastructure/services/notification.service';
import { rolesService } from '@/infrastructure/services/roles.service';
import AppLayout from '@/layouts/app-layout';
import FormBentoGrid from '@/presentation/components/generic/form-bento-grid';
import InputError from '@/presentation/components/input-error';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import PermisosSelector, { type PermisoOpcion } from '@/presentation/components/usuarios/PermisosSelector';
import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, KeyRound, Loader2, Save, ShieldCheck } from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';

export interface RolFormProps {
    /** Sin rol se está creando uno nuevo */
    role?: Role;
    permissions: Record<string, PermisoOpcion[]>;
    otrosRoles: { id: number; name: string; permisos: number[] }[];
}

const ICONOS = { ShieldCheck, KeyRound };

const SECCIONES: FormSection[] = [
    { id: 'datos', title: 'Datos del rol', icon: 'ShieldCheck', accent: 'emerald', gridClassName: 'md:col-span-2 xl:col-span-12' },
    {
        id: 'permisos',
        title: 'Permisos',
        description: 'Lo que podrán hacer los usuarios con este rol',
        icon: 'KeyRound',
        accent: 'violet',
        gridClassName: 'md:col-span-2 xl:col-span-12',
    },
];

const SELECT =
    'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
const ETIQUETA = 'gap-0.5 text-xs font-medium text-slate-600 dark:text-slate-300';

export default function RolForm({ role, permissions, otrosRoles }: RolFormProps) {
    const { data, setData, post, put, processing, errors, isDirty } = useForm({
        name: role?.name ?? '',
        guard_name: role?.guard_name ?? 'web',
        permissions: role?.permissions?.map((p) => Number(p.id)) ?? [],
    });

    const titulo = role ? 'Editar rol' : 'Nuevo rol';
    // Laravel devuelve "permissions.0" cuando falla un elemento de la lista
    const errorPermisos = Object.entries(errors).find(([clave]) => clave.startsWith('permissions'))?.[1];

    const guardar = (e: FormEvent) => {
        e.preventDefault();
        const opciones = {
            onSuccess: () => NotificationService.success(role ? 'Rol actualizado.' : 'Rol creado.'),
            onError: () => NotificationService.error('No se pudo guardar. Revisa los campos marcados.'),
        };
        if (role) put(rolesService.updateUrl(role.id), opciones);
        else post(rolesService.storeUrl(), opciones);
    };

    const copiarDe = (id: string) => {
        const origen = otrosRoles.find((r) => String(r.id) === id);
        if (!origen) return;
        setData('permissions', origen.permisos);
        NotificationService.info(`Se marcaron los ${origen.permisos.length} permisos de ${origen.name}. Guarda para aplicarlos.`);
    };

    const contenido: Record<string, () => ReactNode> = {
        datos: () => (
            <div className="grid gap-3 sm:grid-cols-[1fr_8rem] lg:grid-cols-[1fr_8rem_1fr]">
                <div className="space-y-1">
                    <Label htmlFor="name" className={ETIQUETA}>
                        Nombre<span className="text-red-500">*</span>
                    </Label>
                    <Input
                        id="name"
                        value={data.name}
                        onChange={(e) => setData('name', e.target.value)}
                        placeholder="Ej.: Vendedor"
                        maxLength={255}
                        autoComplete="off"
                        autoFocus={!role}
                        required
                        disabled={processing}
                        aria-invalid={!!errors.name}
                        className="h-9"
                    />
                    <InputError message={errors.name} className="text-xs" />
                </div>
                <div className="space-y-1">
                    <Label htmlFor="guard_name" className={ETIQUETA}>
                        Guard<span className="text-red-500">*</span>
                    </Label>
                    <Input
                        id="guard_name"
                        value={data.guard_name}
                        onChange={(e) => setData('guard_name', e.target.value)}
                        required
                        disabled={processing}
                        aria-invalid={!!errors.guard_name}
                        className="h-9 font-mono"
                    />
                    <InputError message={errors.guard_name} className="text-xs" />
                </div>
                <div className="space-y-1 sm:col-span-2 lg:col-span-1">
                    <Label htmlFor="copiar" className={ETIQUETA}>
                        Copiar permisos de
                    </Label>
                    <select id="copiar" value="" onChange={(e) => copiarDe(e.target.value)} disabled={processing} className={SELECT}>
                        <option value="">Elige un rol</option>
                        {otrosRoles.map((r) => (
                            <option key={r.id} value={r.id}>
                                {r.name} ({r.permisos.length})
                            </option>
                        ))}
                    </select>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Reemplaza los permisos marcados abajo.</p>
                </div>
            </div>
        ),
        permisos: () => (
            <div className="space-y-2">
                <InputError message={errorPermisos} className="text-xs" />
                <PermisosSelector
                    permisos={permissions}
                    directos={data.permissions}
                    onChange={(ids) => setData('permissions', ids)}
                    disabled={processing}
                />
            </div>
        ),
    };

    const erroresPorSeccion: Record<string, number> = {
        datos: Number(!!errors.name) + Number(!!errors.guard_name),
        permisos: Number(!!errorPermisos),
    };

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Roles', href: rolesService.indexUrl() },
                { title: titulo, href: role ? rolesService.editUrl(role.id) : rolesService.createUrl() },
            ]}
        >
            <Head title={role ? `Editar rol: ${role.name}` : titulo} />

            <form onSubmit={guardar} className="space-y-3 p-3 sm:p-4">
                {/* Fija: la lista de permisos es larga */}
                <header className="sticky top-12 z-20 -mx-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur sm:-mx-4 sm:px-4 dark:border-slate-800 dark:bg-slate-950/90">
                    <div className="flex min-w-0 items-center gap-3">
                        <Link
                            href={rolesService.indexUrl()}
                            title="Volver a roles"
                            aria-label="Volver a roles"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                        <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ${
                                role ? 'from-amber-500 to-orange-600' : 'from-emerald-500 to-teal-600'
                            }`}
                        >
                            <ShieldCheck className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                            <h1 className="truncate text-base font-semibold text-slate-900 dark:text-white">{titulo}</h1>
                            {role && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{role.name}</p>}
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        {isDirty && !processing && (
                            <span className="hidden text-xs font-medium text-amber-700 sm:inline dark:text-amber-300">Cambios sin guardar</span>
                        )}
                        <Button type="submit" className="h-9 bg-blue-600 text-white hover:bg-blue-700" disabled={processing || !isDirty}>
                            {processing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
                            {role ? 'Guardar cambios' : 'Guardar'}
                        </Button>
                    </div>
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
