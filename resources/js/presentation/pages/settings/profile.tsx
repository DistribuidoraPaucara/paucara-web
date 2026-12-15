import { type BreadcrumbItem, type SharedData } from '@/types';
import { Form, Head, Link, router, usePage } from '@inertiajs/react';
import { AtSign, BadgeCheck, Building2, CalendarDays, Camera, Globe, ImageUp, Loader2, Mail, Smartphone, Trash2, UserRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'react-toastify';

import AppLayout from '@/layouts/app-layout';
import SettingsLayout from '@/layouts/settings/layout';
import InputError from '@/presentation/components/input-error';
import { Button } from '@/presentation/components/ui/button';
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { useInitials } from '@/presentation/hooks/use-initials';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Mi perfil', href: '/settings/profile' }];

const MAX_BYTES = 2 * 1024 * 1024;
const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];

interface Cuenta {
    usernick: string | null;
    empresa: string | null;
    roles: string[];
    creado: string | null;
    acceso_web: boolean;
    acceso_movil: boolean;
}

const etiquetaRol = (r: string) => {
    const t = r.replace(/[-_]/g, ' ').trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
};

const fechaLarga = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';

export default function Profile({ mustVerifyEmail, status, cuenta }: { mustVerifyEmail: boolean; status?: string; cuenta?: Cuenta }) {
    const { auth } = usePage<SharedData>().props;
    const iniciales = useInitials();
    const archivo = useRef<HTMLInputElement>(null);

    const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
    const [subiendo, setSubiendo] = useState(false);
    const [arrastrando, setArrastrando] = useState(false);
    const [errorFoto, setErrorFoto] = useState<string | null>(null);

    const foto = vistaPrevia ?? auth.user.avatar ?? null;

    const subir = (f: File | undefined) => {
        setErrorFoto(null);
        if (!f) return;
        if (!TIPOS.includes(f.type)) return setErrorFoto('Usa una imagen JPG, PNG o WEBP.');
        if (f.size > MAX_BYTES) return setErrorFoto(`La imagen pesa ${(f.size / 1048576).toFixed(1)} MB; el máximo es 2 MB.`);

        const url = URL.createObjectURL(f);
        setVistaPrevia(url);
        setSubiendo(true);
        router.post(
            '/settings/profile/foto',
            { foto: f },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => toast.success('Foto de perfil actualizada'),
                onError: (e) => {
                    setErrorFoto(e.foto ?? 'No se pudo subir la foto');
                    toast.error('No se pudo subir la foto');
                },
                onFinish: () => {
                    setSubiendo(false);
                    setVistaPrevia(null);
                    URL.revokeObjectURL(url);
                    if (archivo.current) archivo.current.value = '';
                },
            },
        );
    };

    const quitar = () => {
        setSubiendo(true);
        router.delete('/settings/profile/foto', {
            preserveScroll: true,
            onSuccess: () => toast.success('Foto eliminada: se muestran tus iniciales'),
            onFinish: () => setSubiendo(false),
        });
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Mi perfil" />

            <SettingsLayout>
                <div className="grid gap-5 xl:grid-cols-[1fr_20rem]">
                    <div className="space-y-5">
                        {/* Foto de perfil */}
                        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Foto de perfil</h2>
                            <p className="text-xs text-slate-500">Se muestra en el menú, en el encabezado y junto a tus registros.</p>

                            <div
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    setArrastrando(true);
                                }}
                                onDragLeave={() => setArrastrando(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setArrastrando(false);
                                    subir(e.dataTransfer.files?.[0]);
                                }}
                                className={`mt-4 flex flex-col items-center gap-5 rounded-xl border-2 border-dashed p-4 transition sm:flex-row ${
                                    arrastrando ? 'border-blue-400 bg-blue-50 dark:bg-blue-500/10' : 'border-slate-200 dark:border-slate-700'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => archivo.current?.click()}
                                    disabled={subiendo}
                                    className="group relative shrink-0 rounded-full bg-gradient-to-br from-blue-500 via-violet-500 to-fuchsia-500 p-[3px] shadow-sm"
                                    aria-label="Cambiar foto de perfil"
                                >
                                    <span className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-white dark:bg-slate-900">
                                        {foto ? (
                                            <img src={foto} alt={auth.user.name} className="h-full w-full object-cover" />
                                        ) : (
                                            <span className="text-2xl font-semibold text-slate-600 dark:text-slate-200">
                                                {iniciales(auth.user.name)}
                                            </span>
                                        )}
                                    </span>
                                    <span className="absolute inset-[3px] flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition group-hover:opacity-100">
                                        {subiendo ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
                                    </span>
                                    {subiendo && (
                                        <span className="absolute inset-[3px] flex items-center justify-center rounded-full bg-black/45 text-white">
                                            <Loader2 className="h-6 w-6 animate-spin" />
                                        </span>
                                    )}
                                </button>

                                <div className="flex-1 text-center sm:text-left">
                                    <p className="text-sm text-slate-700 dark:text-slate-200">Arrastra una imagen aquí o elígela desde tu equipo.</p>
                                    <p className="mt-0.5 text-xs text-slate-400">JPG, PNG o WEBP · máximo 2 MB · mejor si es cuadrada</p>
                                    <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                                        <Button type="button" size="sm" onClick={() => archivo.current?.click()} disabled={subiendo}>
                                            <ImageUp className="mr-1.5 h-4 w-4" />
                                            {auth.user.avatar ? 'Cambiar foto' : 'Subir foto'}
                                        </Button>
                                        {auth.user.avatar && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={quitar}
                                                disabled={subiendo}
                                                className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10"
                                            >
                                                <Trash2 className="mr-1.5 h-4 w-4" /> Quitar
                                            </Button>
                                        )}
                                    </div>
                                    {errorFoto && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{errorFoto}</p>}
                                </div>
                                <input
                                    ref={archivo}
                                    type="file"
                                    accept={TIPOS.join(',')}
                                    className="hidden"
                                    onChange={(e) => subir(e.target.files?.[0])}
                                />
                            </div>
                        </section>

                        {/* Datos personales */}
                        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                            <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Datos personales</h2>
                                <p className="text-xs text-slate-500">Tu nombre aparece en ventas, proformas y movimientos que registres.</p>
                            </div>
                            <Form
                                method="PATCH"
                                action="/settings/profile"
                                options={{ preserveScroll: true }}
                                onSuccess={() => toast.success('Datos guardados')}
                            >
                                {({ processing, errors }) => (
                                    <>
                                        <div className="grid gap-4 p-5 sm:grid-cols-2">
                                            <div className="grid gap-1.5 sm:col-span-2">
                                                <Label htmlFor="name">Nombre completo</Label>
                                                <div className="relative">
                                                    <UserRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                                    <Input
                                                        id="name"
                                                        name="name"
                                                        defaultValue={auth.user.name}
                                                        required
                                                        autoComplete="name"
                                                        placeholder="Nombre completo"
                                                        className="pl-9"
                                                    />
                                                </div>
                                                <InputError message={errors.name} />
                                            </div>

                                            <div className="grid gap-1.5">
                                                <Label htmlFor="email">Correo electrónico</Label>
                                                <div className="relative">
                                                    <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                                    <Input
                                                        id="email"
                                                        type="email"
                                                        name="email"
                                                        defaultValue={auth.user.email}
                                                        required
                                                        autoComplete="username"
                                                        placeholder="correo@ejemplo.com"
                                                        className="pl-9"
                                                    />
                                                </div>
                                                <InputError message={errors.email} />
                                            </div>

                                            <div className="grid gap-1.5">
                                                <Label htmlFor="usernick">Usuario</Label>
                                                <div className="relative">
                                                    <AtSign className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                                    <Input
                                                        id="usernick"
                                                        name="usernick"
                                                        defaultValue={cuenta?.usernick ?? ''}
                                                        required={!!cuenta?.usernick}
                                                        autoComplete="off"
                                                        spellCheck={false}
                                                        maxLength={50}
                                                        placeholder="ej. juan.perez"
                                                        pattern="[A-Za-z0-9._\-]{3,50}"
                                                        title="De 3 a 50 caracteres: letras, números, punto, guion o guion bajo, sin espacios"
                                                        onInput={(e) => {
                                                            const el = e.currentTarget;
                                                            el.value = el.value.replace(/\s+/g, '');
                                                        }}
                                                        className="pl-9 font-mono"
                                                    />
                                                </div>
                                                <InputError message={errors.usernick} />
                                                <p className="text-[11px] text-slate-400">
                                                    Lo usas para iniciar sesión (o tu correo). Letras, números, punto, guion o guion bajo.
                                                </p>
                                            </div>

                                            {mustVerifyEmail && auth.user.email_verified_at === null && (
                                                <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 sm:col-span-2 dark:bg-amber-500/10 dark:text-amber-200">
                                                    Tu correo no está verificado.{' '}
                                                    <Link href="/email/verification-notification" as="button" className="font-medium underline">
                                                        Reenviar el correo de verificación
                                                    </Link>
                                                    {status === 'verification-link-sent' && (
                                                        <p className="mt-1 font-medium text-emerald-700 dark:text-emerald-300">
                                                            Te enviamos un nuevo enlace de verificación.
                                                        </p>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/30">
                                            <Button type="reset" variant="ghost" size="sm" disabled={processing}>
                                                Descartar
                                            </Button>
                                            <Button size="sm" disabled={processing}>
                                                {processing && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                                                Guardar cambios
                                            </Button>
                                        </div>
                                    </>
                                )}
                            </Form>
                        </section>
                    </div>

                    {/* Resumen de la cuenta: recuadro de color */}
                    <aside className="h-fit space-y-4 rounded-xl bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 p-5 dark:from-blue-500/10 dark:via-indigo-500/10 dark:to-violet-500/10">
                        <div className="flex items-center gap-3">
                            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-lg font-semibold text-slate-600 ring-2 ring-white dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-800">
                                {foto ? <img src={foto} alt="" className="h-full w-full object-cover" /> : iniciales(auth.user.name)}
                            </span>
                            <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900 dark:text-white">{auth.user.name}</p>
                                <p className="truncate text-xs text-slate-500">{auth.user.email}</p>
                            </div>
                        </div>

                        {cuenta && cuenta.roles.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                                {cuenta.roles.map((r) => (
                                    <span
                                        key={r}
                                        className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200 dark:bg-slate-900/60 dark:text-indigo-300 dark:ring-indigo-500/30"
                                    >
                                        <BadgeCheck className="h-3 w-3" />
                                        {etiquetaRol(r)}
                                    </span>
                                ))}
                            </div>
                        )}

                        <dl className="space-y-2.5 border-t border-indigo-200/60 pt-4 text-xs dark:border-indigo-500/20">
                            <div className="flex items-center justify-between gap-3">
                                <dt className="flex items-center gap-1.5 text-slate-500">
                                    <Building2 className="h-3.5 w-3.5" /> Empresa
                                </dt>
                                <dd className="truncate font-medium text-slate-800 dark:text-slate-100">{cuenta?.empresa ?? '—'}</dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="flex items-center gap-1.5 text-slate-500">
                                    <CalendarDays className="h-3.5 w-3.5" /> Miembro desde
                                </dt>
                                <dd className="font-medium text-slate-800 dark:text-slate-100">{fechaLarga(cuenta?.creado ?? null)}</dd>
                            </div>
                        </dl>

                        {cuenta && (
                            <div className="grid grid-cols-2 gap-2">
                                {[
                                    { ok: cuenta.acceso_web, icono: Globe, texto: 'Web' },
                                    { ok: cuenta.acceso_movil, icono: Smartphone, texto: 'App móvil' },
                                ].map((a) => (
                                    <div
                                        key={a.texto}
                                        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium ${
                                            a.ok
                                                ? 'bg-emerald-100/80 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                                : 'bg-white/60 text-slate-400 line-through dark:bg-slate-900/40'
                                        }`}
                                        title={a.ok ? `Tienes acceso a ${a.texto}` : `Sin acceso a ${a.texto}`}
                                    >
                                        <a.icono className="h-3.5 w-3.5" /> {a.texto}
                                    </div>
                                ))}
                            </div>
                        )}
                        <p className="text-[11px] leading-relaxed text-slate-500">
                            Los roles y accesos los asigna un administrador desde <b>Usuarios</b>.
                        </p>
                    </aside>
                </div>
            </SettingsLayout>
        </AppLayout>
    );
}
