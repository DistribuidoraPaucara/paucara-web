// Formulario de usuario, el mismo para crear y editar
import type { FormSection } from '@/domain/entities/generic';
import FormBentoGrid, { idSeccion } from '@/presentation/components/generic/form-bento-grid';
import InputError from '@/presentation/components/input-error';
import { Button } from '@/presentation/components/ui/button';
import { Checkbox } from '@/presentation/components/ui/checkbox';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { Link, useForm } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowLeft,
    KeyRound,
    ListChecks,
    Loader2,
    RotateCcw,
    Save,
    ShieldCheck,
    User as UserIcon,
    UserPen,
    UserPlus,
} from 'lucide-react';
import { useEffect, useMemo, useRef, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import PermisosSelector, { type PermisoOpcion } from './PermisosSelector';
import RolBadge from './RolBadge';

export interface RolOpcion {
    id: number;
    name: string;
    permissions?: { id: number }[];
}

interface UsuarioFormProps {
    /** Sin usuario, el formulario crea uno nuevo */
    user?: { id: number; name: string; usernick: string; email: string | null };
    roles: RolOpcion[];
    permissions: Record<string, PermisoOpcion[]>;
    userRoles?: number[];
    userPermissions?: number[];
}

type CampoTexto = 'name' | 'usernick' | 'email' | 'password' | 'password_confirmation';

const ICONOS = { UserIcon, KeyRound, ShieldCheck, ListChecks };

const CAMPOS_POR_SECCION: Record<string, string[]> = {
    datos: ['name', 'usernick', 'email'],
    clave: ['password', 'password_confirmation'],
    roles: ['roles'],
    permisos: ['permissions'],
};

const ETIQUETAS: Record<string, string> = {
    name: 'Nombre completo',
    usernick: 'Nombre de usuario',
    email: 'Correo electrónico',
    password: 'Contraseña',
    password_confirmation: 'Confirmar contraseña',
    roles: 'Roles',
    permissions: 'Permisos',
};

const SECCIONES: FormSection[] = [
    { id: 'datos', title: 'Datos del usuario', icon: 'UserIcon', accent: 'blue', gridClassName: 'xl:col-span-4' },
    { id: 'clave', title: 'Contraseña', icon: 'KeyRound', accent: 'amber', gridClassName: 'xl:col-span-3' },
    {
        id: 'roles',
        title: 'Roles',
        description: 'Cada rol da un conjunto de permisos',
        icon: 'ShieldCheck',
        accent: 'violet',
        gridClassName: 'md:col-span-2 xl:col-span-5',
    },
    {
        id: 'permisos',
        title: 'Permisos',
        description: 'Agrega permisos directos además de los que dan los roles',
        icon: 'ListChecks',
        accent: 'emerald',
        gridClassName: 'md:col-span-2 xl:col-span-12',
    },
];

// Laravel devuelve "roles.0" cuando falla un elemento de la lista
const campoBase = (clave: string) => clave.split('.')[0];

export default function UsuarioForm({ user, roles, permissions, userRoles = [], userPermissions = [] }: UsuarioFormProps) {
    const editando = !!user;
    const formRef = useRef<HTMLFormElement>(null);

    const { data, setData, post, put, processing, errors, isDirty, reset, clearErrors } = useForm({
        name: user?.name ?? '',
        usernick: user?.usernick ?? '',
        email: user?.email ?? '',
        password: '',
        password_confirmation: '',
        roles: userRoles,
        permissions: userPermissions,
    });

    const listaErrores = Object.entries(errors as Record<string, string>);
    const errorDe = (campo: string) => listaErrores.find(([clave]) => campoBase(clave) === campo)?.[1];
    const puedeGuardar = !processing && (!editando || isDirty);

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (!puedeGuardar) return;

        if (user) {
            put(`/usuarios/${user.id}`, {
                onSuccess: () => toast.success('Usuario actualizado exitosamente.'),
                onError: () => toast.error('Ocurrió un error al actualizar el usuario.'),
            });
        } else {
            post('/usuarios', {
                onSuccess: () => {
                    reset();
                    toast.success('Usuario creado exitosamente.');
                },
                onError: () => toast.error('Ocurrió un error al crear el usuario.'),
            });
        }
    };

    // Ctrl + S guarda
    useEffect(() => {
        const alPulsar = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                formRef.current?.requestSubmit();
            }
        };
        window.addEventListener('keydown', alPulsar);
        return () => window.removeEventListener('keydown', alPulsar);
    }, []);

    const irAlCampo = (clave: string) => {
        const base = campoBase(clave);
        const campo = document.getElementById(base);
        const seccion = Object.keys(CAMPOS_POR_SECCION).find((s) => CAMPOS_POR_SECCION[s].includes(base));
        (campo ?? (seccion ? document.getElementById(idSeccion(seccion)) : null))?.scrollIntoView({ block: 'center' });
        campo?.focus({ preventScroll: true });
    };

    // Permisos que dan los roles marcados en este momento
    const heredados = useMemo(
        () => new Set(roles.filter((r) => data.roles.includes(r.id)).flatMap((r) => (r.permissions ?? []).map((p) => p.id))),
        [roles, data.roles],
    );

    const alternarRol = (id: number) => setData('roles', data.roles.includes(id) ? data.roles.filter((r) => r !== id) : [...data.roles, id]);

    const campo = (
        nombre: CampoTexto,
        opciones: { tipo?: string; placeholder?: string; obligatorio?: boolean; ayuda?: string; autoComplete?: string } = {},
    ) => {
        const error = errorDe(nombre);
        return (
            <div className="space-y-1">
                <Label htmlFor={nombre} className="gap-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {editando && nombre === 'password' ? 'Nueva contraseña' : ETIQUETAS[nombre]}
                    {opciones.obligatorio && <span className="text-red-500">*</span>}
                </Label>
                <Input
                    id={nombre}
                    type={opciones.tipo ?? 'text'}
                    value={data[nombre]}
                    onChange={(e) => setData(nombre, e.target.value)}
                    placeholder={opciones.placeholder}
                    required={opciones.obligatorio}
                    autoComplete={opciones.autoComplete ?? 'off'}
                    disabled={processing}
                    aria-invalid={!!error}
                    aria-describedby={error ? `${nombre}-error` : undefined}
                    className="h-9"
                />
                {error ? (
                    <InputError id={`${nombre}-error`} message={error} className="text-xs" />
                ) : (
                    opciones.ayuda && <p className="text-xs text-slate-500 dark:text-slate-400">{opciones.ayuda}</p>
                )}
            </div>
        );
    };

    const renderSeccion = (id: string) => {
        switch (id) {
            case 'datos':
                return (
                    <div className="space-y-3">
                        {campo('name', { placeholder: 'Ej. Juan Pérez', obligatorio: true })}
                        {campo('usernick', { placeholder: 'Ej. jperez', obligatorio: true })}
                        {campo('email', { tipo: 'email', placeholder: 'correo@ejemplo.com', obligatorio: !editando })}
                    </div>
                );
            case 'clave':
                return (
                    <div className="space-y-3">
                        {campo('password', {
                            tipo: 'password',
                            obligatorio: !editando,
                            autoComplete: 'new-password',
                            ayuda: editando ? 'Déjala vacía para mantener la actual.' : 'Mínimo 8 caracteres.',
                        })}
                        {campo('password_confirmation', { tipo: 'password', obligatorio: !editando, autoComplete: 'new-password' })}
                    </div>
                );
            case 'roles':
                return (
                    <>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {roles.map((rol) => {
                                const marcado = data.roles.includes(rol.id);
                                return (
                                    <label
                                        key={rol.id}
                                        className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 transition ${
                                            marcado
                                                ? 'border-violet-300 bg-violet-50/60 dark:border-violet-500/40 dark:bg-violet-500/10'
                                                : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                                        }`}
                                    >
                                        <Checkbox
                                            className="border-slate-300 dark:border-slate-500"
                                            checked={marcado}
                                            disabled={processing}
                                            onCheckedChange={() => alternarRol(rol.id)}
                                        />
                                        <RolBadge nombre={rol.name} />
                                        {rol.permissions && (
                                            <span className="ml-auto text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                                {rol.permissions.length} permisos
                                            </span>
                                        )}
                                    </label>
                                );
                            })}
                        </div>
                        <InputError message={errorDe('roles')} className="mt-2 text-xs" />
                    </>
                );
            default:
                return (
                    <>
                        <PermisosSelector
                            permisos={permissions}
                            directos={data.permissions}
                            heredados={heredados}
                            onChange={(ids) => setData('permissions', ids)}
                            disabled={processing}
                        />
                        <InputError message={errorDe('permissions')} className="mt-2 text-xs" />
                    </>
                );
        }
    };

    const Icono = editando ? UserPen : UserPlus;

    return (
        <div className="space-y-3 p-3 sm:p-4">
            <header className="sticky top-12 z-20 -mx-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur sm:-mx-4 sm:px-4 dark:border-slate-800 dark:bg-slate-950/90">
                <div className="flex min-w-0 items-center gap-3">
                    <Link
                        href="/usuarios"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                        title="Volver a usuarios"
                        aria-label="Volver a usuarios"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${
                            editando ? 'bg-gradient-to-br from-amber-500 to-orange-600' : 'bg-gradient-to-br from-blue-500 to-indigo-600'
                        }`}
                    >
                        <Icono className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                        <h1 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                            {editando ? 'Editar usuario' : 'Nuevo usuario'}
                            {user && <span className="ml-2 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">#{user.id}</span>}
                        </h1>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.name ?? 'Datos, acceso y permisos'}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {editando && isDirty && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                            Sin guardar
                        </span>
                    )}
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={processing || !isDirty}
                        title="Deshacer los cambios"
                        aria-label="Descartar cambios"
                        onClick={() => {
                            reset();
                            clearErrors();
                        }}
                    >
                        <RotateCcw className="h-4 w-4 sm:mr-1.5" />
                        <span className="hidden sm:inline">Descartar</span>
                    </Button>
                    <Button
                        type="submit"
                        form="usuario-form"
                        size="sm"
                        disabled={!puedeGuardar}
                        className="bg-blue-600 text-white hover:bg-blue-700"
                        title="Guardar (Ctrl + S)"
                    >
                        {processing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
                        {editando ? 'Guardar cambios' : 'Crear usuario'}
                    </Button>
                </div>
            </header>

            {listaErrores.length > 0 && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-500/30 dark:bg-red-500/10">
                    <p className="flex items-center gap-2 text-sm font-semibold text-red-800 dark:text-red-300">
                        <AlertCircle className="h-4 w-4" />
                        {listaErrores.length === 1 ? 'Hay 1 campo por corregir' : `Hay ${listaErrores.length} campos por corregir`}
                    </p>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {listaErrores.map(([clave, mensaje]) => (
                            <li key={clave}>
                                <button
                                    type="button"
                                    onClick={() => irAlCampo(clave)}
                                    title={mensaje}
                                    className="rounded-full bg-white px-2 py-0.5 text-xs text-red-700 ring-1 ring-red-200 hover:bg-red-100 dark:bg-slate-900 dark:text-red-300 dark:ring-red-500/30"
                                >
                                    {ETIQUETAS[campoBase(clave)] ?? clave}
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <form id="usuario-form" ref={formRef} onSubmit={handleSubmit}>
                <FormBentoGrid
                    secciones={SECCIONES}
                    iconos={ICONOS}
                    erroresEnSeccion={(id) => listaErrores.filter(([clave]) => CAMPOS_POR_SECCION[id]?.includes(campoBase(clave))).length}
                    renderCampos={(s) => renderSeccion(s.id)}
                />
            </form>
        </div>
    );
}
