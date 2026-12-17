import { useForm, Head, router } from '@inertiajs/react'
import React from 'react'
import AppLayout from '@/layouts/app-layout'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/presentation/components/ui/card'
import { Badge } from '@/presentation/components/ui/badge'
import { ModuloForm } from '@/presentation/pages/ModulosSidebar/ModuloForm'
import { actualizarMenu } from '@/presentation/components/menu-compartido'
import RolBadge from '@/presentation/components/usuarios/RolBadge'
import toast from 'react-hot-toast'
import { type BreadcrumbItem } from '@/types'
import { type ModuloSidebar, type ModuloFormData } from '@/domain/entities/admin-permisos'
import { modulosService } from '@/infrastructure/services/modulos.service'
import { Folders, ChevronRight, Users } from 'lucide-react'

interface Acceso {
    total: number
    loVenTodos: boolean
    permisosPadre: string[]
    roles: { name: string; total: number }[]
    usuarios: { id: number; name: string; usernick: string | null; roles: string[] }[]
}

interface PageProps {
    modulo: ModuloSidebar
    modulosPadre: ModuloSidebar[]
    submodulos?: ModuloSidebar[]
    acceso: Acceso
    [key: string]: unknown
}

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Centro de Permisos',
        href: '/permisos',
    },
    {
        title: 'Módulos del menú',
        href: '/modulos-sidebar',
    },
    {
        title: 'Editar Módulo',
        href: '#',
    },
]

export default function Edit({
    modulo,
    modulosPadre,
    submodulos = [],
    acceso,
}: PageProps) {
    const { data, setData, put, processing, errors } = useForm<ModuloFormData>({
        titulo: modulo.titulo,
        ruta: modulo.ruta,
        icono: modulo.icono || 'Package',
        descripcion: modulo.descripcion || '',
        orden: modulo.orden,
        activo: modulo.activo,
        es_submenu: modulo.es_submenu,
        modulo_padre_id: modulo.modulo_padre_id?.toString() || '',
        categoria: modulo.categoria || '',
        visible_dashboard: modulo.visible_dashboard || false,
        permisos: modulo.permisos || [],
        color: modulo.color || '',
    })

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()

        put(modulosService.updateUrl(modulo.id), {
            onSuccess: () => {
                toast.success('Módulo actualizado exitosamente.')
                actualizarMenu()
            },
            onError: () => {
                toast.error('Error al actualizar el módulo.')
            },
        })
    }

    const handleChange = <K extends keyof ModuloFormData>(
        key: K,
        value: ModuloFormData[K]
    ) => {
        // @ts-expect-error - Inertia's setData has strict typing that doesn't accept optional field types
        // but in practice we never pass undefined values
        setData(key, value)
    }

    const handleCancel = () => {
        router.visit('/modulos-sidebar')
    }

    const padreGuardado = modulosPadre.find((m) => m.id === modulo.padre?.id)
    const motivoOculto = !modulo.activo
        ? 'Ahora no se ve en el menú porque está inactivo.'
        : padreGuardado?.activo === false
          ? `Ahora no se ve en el menú porque ${padreGuardado.titulo} está inactivo.`
          : null

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Editar Módulo: ${modulo.titulo}`} />

            <div className="flex h-full flex-1 flex-col gap-4 rounded-xl p-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-xl font-semibold">Editar Módulo: {modulo.titulo}</h1>
                        <p className="text-muted-foreground">
                            Modifica la configuración y permisos del módulo del sidebar.
                        </p>
                    </div>
                </div>

                <div className="grid gap-6 lg:grid-cols-3">
                    {/* Formulario principal */}
                    <div className="lg:col-span-2">
                        <ModuloForm
                            data={data}
                            errors={errors}
                            processing={processing}
                            onSubmit={handleSubmit}
                            onChange={handleChange}
                            onCancel={handleCancel}
                            submitLabel="Actualizar Módulo"
                            modulosPadre={modulosPadre}
                            tieneSubmodulos={submodulos.length > 0}
                        />
                    </div>

                    {/* Panel lateral con información contextual */}
                    <div className="space-y-6">
                        {/* Información del módulo */}
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm flex items-center gap-2">
                                    <Folders className="h-4 w-4" />
                                    Información
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3 text-sm">
                                <div>
                                    <p className="text-muted-foreground">ID</p>
                                    <p className="font-medium">{modulo.id}</p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Tipo</p>
                                    <Badge variant={modulo.es_submenu ? 'secondary' : 'default'}>
                                        {modulo.es_submenu ? 'Submódulo' : 'Módulo Principal'}
                                    </Badge>
                                </div>
                                {modulo.padre && (
                                    <div>
                                        <p className="text-muted-foreground">Módulo Padre</p>
                                        <p className="font-medium">{modulo.padre.titulo}</p>
                                    </div>
                                )}
                                <div>
                                    <p className="text-muted-foreground">Creado</p>
                                    <p className="font-medium">
                                        {modulo.created_at ? new Date(modulo.created_at).toLocaleDateString() : 'N/A'}
                                    </p>
                                </div>
                                {modulo.updated_at && (
                                    <div>
                                        <p className="text-muted-foreground">Última actualización</p>
                                        <p className="font-medium">
                                            {new Date(modulo.updated_at).toLocaleDateString()}
                                        </p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Quién lo ve en el menú, con la configuración guardada */}
                        <section className="rounded-xl border border-t-2 border-slate-200 border-t-emerald-500 bg-white p-3.5 dark:border-slate-800 dark:border-t-emerald-500 dark:bg-slate-900">
                            <header className="mb-3 flex items-center gap-2.5">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">
                                    <Users className="h-4 w-4" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <h2 className="text-sm leading-tight font-semibold text-slate-900 dark:text-white">Quién lo ve hoy</h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">Según lo guardado</p>
                                </div>
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums dark:bg-emerald-500/10 dark:text-emerald-300">
                                    {acceso.total} {acceso.total === 1 ? 'usuario' : 'usuarios'}
                                </span>
                            </header>

                            <div className="space-y-3">
                                {motivoOculto && (
                                    <p className="rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                                        {motivoOculto} Al activarlo lo verían estos usuarios.
                                    </p>
                                )}
                                {acceso.loVenTodos && (
                                    <p className="text-xs text-slate-600 dark:text-slate-300">No pide permisos: lo ven todos los usuarios.</p>
                                )}
                                {modulo.padre && acceso.permisosPadre.length > 0 && (
                                    <p className="text-xs text-slate-600 dark:text-slate-300">
                                        También deben poder ver {modulo.padre.titulo} (
                                        <span className="font-mono break-all">{acceso.permisosPadre.join(', ')}</span>).
                                    </p>
                                )}
                                {acceso.total === 0 ? (
                                    <p className="rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                                        Ningún usuario activo tiene los permisos necesarios.
                                    </p>
                                ) : (
                                    <>
                                        <ul className="flex flex-wrap gap-1.5">
                                            {acceso.roles.map((rol) => (
                                                <li key={rol.name} className="flex items-center gap-1 text-xs text-slate-600 tabular-nums dark:text-slate-300">
                                                    <RolBadge nombre={rol.name} />
                                                    {rol.total}
                                                </li>
                                            ))}
                                        </ul>
                                        <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                                            {acceso.usuarios.map((usuario) => (
                                                <li key={usuario.id} className="py-1.5 pr-2">
                                                    <p className="truncate text-sm text-slate-900 dark:text-white">{usuario.name}</p>
                                                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                                        {[usuario.usernick && `@${usuario.usernick}`, usuario.roles.join(', ') || 'Sin roles']
                                                            .filter(Boolean)
                                                            .join(' · ')}
                                                    </p>
                                                </li>
                                            ))}
                                        </ul>
                                        {acceso.total > acceso.usuarios.length && (
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                y {acceso.total - acceso.usuarios.length} usuarios más
                                            </p>
                                        )}
                                    </>
                                )}
                            </div>
                        </section>

                        {/* Submódulos (solo si es módulo principal) */}
                        {!modulo.es_submenu && submodulos.length > 0 && (
                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-sm">Submódulos</CardTitle>
                                    <CardDescription>
                                        {submodulos.length} submódulo{submodulos.length !== 1 ? 's' : ''} asociado{submodulos.length !== 1 ? 's' : ''}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <div className="space-y-2">
                                        {submodulos.map((sub) => (
                                            <div
                                                key={sub.id}
                                                className="flex items-center justify-between p-2 rounded-lg border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
                                            >
                                                <div className="flex items-center gap-2 flex-1">
                                                    <ChevronRight className="h-3 w-3 text-muted-foreground" />
                                                    <span className="text-sm font-medium">{sub.titulo}</span>
                                                    {!sub.activo && (
                                                        <Badge variant="outline" className="text-xs">
                                                            Inactivo
                                                        </Badge>
                                                    )}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => router.visit(`/modulos-sidebar/${sub.id}/edit`)}
                                                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                                                >
                                                    Editar
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card>
                        )}

                        {/* Sugerencia para módulos principales sin submódulos */}
                        {!modulo.es_submenu && submodulos.length === 0 && (
                            <Card className="border-dashed">
                                <CardContent className="pt-6">
                                    <p className="text-sm text-muted-foreground text-center">
                                        Este módulo principal aún no tiene submódulos asociados.
                                    </p>
                                </CardContent>
                            </Card>
                        )}
                    </div>
                </div>
            </div>
        </AppLayout>
    )
}
