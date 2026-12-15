import { useAuth } from '@/application/hooks/use-auth';
import { cn } from '@/lib/utils';
import { AppearanceToggleCompact } from '@/presentation/components/appearance-toggle-compact';
import { Breadcrumbs } from '@/presentation/components/breadcrumbs';
import { CajaStatusIndicator } from '@/presentation/components/caja-status-indicator';
import { abrirBuscadorMenu, moduloDeUrl, tonoDe, useMenu } from '@/presentation/components/menu-compartido';
import ProformaNotificationPanel from '@/presentation/components/proforma-notification-panel';
import { Avatar, AvatarFallback, AvatarImage } from '@/presentation/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/presentation/components/ui/dropdown-menu';
import { SidebarTrigger } from '@/presentation/components/ui/sidebar';
import { UserMenuContent } from '@/presentation/components/user-menu-content';
import { useInitials } from '@/presentation/hooks/use-initials';
import { type BreadcrumbItem as BreadcrumbItemType, type SharedData } from '@/types';
import { Link, usePage } from '@inertiajs/react';
import { ChevronDown, Plus, Search } from 'lucide-react';

/** Ícono del módulo actual con el color de su categoría (el mismo del menú lateral) */
function ModuloActual({ breadcrumbsVacios }: { breadcrumbsVacios: boolean }) {
    const { url } = usePage();
    const menu = useMenu();
    const actual = moduloDeUrl(menu, url);
    if (!actual) return null;

    const { modulo, sub } = actual;
    const Icono = modulo.icon;
    const tono = tonoDe(modulo);

    return (
        <>
            <span title={modulo.title} className={cn('hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:flex', tono.icono)}>
                {Icono ? <Icono className="h-4 w-4" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
            </span>
            {/* Páginas sin migas: mostrar al menos dónde está el usuario */}
            {breadcrumbsVacios && (
                <span className="truncate text-sm">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{modulo.title}</span>
                    {sub && <span className="text-slate-500 dark:text-slate-400"> / {sub.title}</span>}
                </span>
            )}
        </>
    );
}

function MenuUsuario() {
    const { auth } = usePage<SharedData>().props;
    const iniciales = useInitials();
    if (!auth?.user) return null;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label={`Menú de ${auth.user.name}`}
                    className="flex h-8 items-center gap-1 rounded-full py-0.5 pr-1.5 pl-0.5 transition hover:bg-slate-100 data-[state=open]:bg-slate-100 dark:hover:bg-slate-800 dark:data-[state=open]:bg-slate-800"
                >
                    <Avatar className="h-7 w-7">
                        <AvatarImage src={auth.user.avatar} alt={auth.user.name} />
                        <AvatarFallback className="bg-gradient-to-br from-blue-500 to-violet-500 text-[11px] font-semibold text-white">
                            {iniciales(auth.user.name)}
                        </AvatarFallback>
                    </Avatar>
                    <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-60 rounded-lg">
                <UserMenuContent user={auth.user} />
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

export function AppSidebarHeader({ breadcrumbs = [] }: { breadcrumbs?: BreadcrumbItemType[] }) {
    const { can } = useAuth();
    const esMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

    return (
        <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-2 border-b border-slate-200 bg-white/85 px-3 backdrop-blur-md transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 md:px-4 dark:border-slate-800 dark:bg-slate-950/85">
            {/* Izquierda: menú, módulo actual y ruta (se recorta si falta espacio) */}
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
                <SidebarTrigger className="-ml-1 shrink-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100" />
                <span className="hidden h-5 w-px shrink-0 bg-slate-200 sm:block dark:bg-slate-800" />
                <ModuloActual breadcrumbsVacios={breadcrumbs.length === 0} />
                <div className="min-w-0 overflow-hidden whitespace-nowrap [&_li]:shrink-0 [&_li:last-child]:min-w-0 [&_li:last-child]:shrink [&_li:last-child_span]:truncate [&_li:last-child_span]:font-semibold [&_ol]:flex-nowrap">
                    <Breadcrumbs breadcrumbs={breadcrumbs} />
                </div>
            </div>

            {/* Derecha: acciones (nunca se ocultan) */}
            <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
                {/* Buscar módulo: abre el buscador del menú lateral */}
                <button
                    type="button"
                    onClick={abrirBuscadorMenu}
                    title="Buscar módulo"
                    aria-label="Buscar módulo"
                    className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 text-xs text-slate-500 transition hover:border-slate-300 hover:bg-white hover:text-slate-700 lg:w-52 lg:px-2.5 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                    <Search className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden flex-1 text-left lg:inline">Buscar módulo…</span>
                    <kbd className="hidden rounded border border-slate-200 bg-white px-1 font-mono text-[10px] text-slate-400 lg:inline dark:border-slate-700 dark:bg-slate-800">
                        {esMac ? '⌘K' : 'Ctrl K'}
                    </kbd>
                </button>

                {/* Acción rápida: nueva venta */}
                {can('ventas.create') && (
                    <Link
                        href="/ventas/create"
                        title="Nueva venta"
                        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-2.5 text-xs font-medium text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Nueva venta</span>
                    </Link>
                )}

                {/* Estado de caja → /cajas */}
                {can('cajas.index') && <CajaStatusIndicator />}

                <span className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-800" />

                {/* Tema, notificaciones y usuario */}
                <AppearanceToggleCompact />
                <ProformaNotificationPanel />
                <MenuUsuario />
            </div>
        </header>
    );
}
