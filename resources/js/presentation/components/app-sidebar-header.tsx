import { Link } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { Breadcrumbs } from '@/presentation/components/breadcrumbs';
import { SidebarTrigger } from '@/presentation/components/ui/sidebar';
import ProformaNotificationPanel from '@/presentation/components/proforma-notification-panel';
import { CajaStatusIndicator } from '@/presentation/components/caja-status-indicator';
import { AppearanceToggleCompact } from '@/presentation/components/appearance-toggle-compact';
import { useAuth } from '@/application/hooks/use-auth';
import { type BreadcrumbItem as BreadcrumbItemType } from '@/types';

export function AppSidebarHeader({ breadcrumbs = [] }: { breadcrumbs?: BreadcrumbItemType[] }) {
    const { can } = useAuth();

    return (
        <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-2 border-b border-slate-200 bg-white/90 px-3 backdrop-blur transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 md:px-4 dark:border-slate-800 dark:bg-slate-950/90">
            <div className="flex min-w-0 items-center gap-2">
                <SidebarTrigger className="-ml-1" />
                <Breadcrumbs breadcrumbs={breadcrumbs} />
            </div>

            <div className="ml-auto flex items-center gap-2">
                {/* Acción rápida: nueva venta */}
                {can('ventas.create') && (
                    <Link
                        href="/ventas/create"
                        title="Nueva venta"
                        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Nueva venta</span>
                    </Link>
                )}

                {/* Estado de caja → /cajas */}
                {can('cajas.index') && <CajaStatusIndicator />}

                <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-800" />

                {/* Tema: claro / oscuro / sistema */}
                <AppearanceToggleCompact />

                {/* Notificaciones de proformas */}
                <ProformaNotificationPanel />
            </div>
        </header>
    );
}
