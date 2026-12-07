/**
 * Dashboard Administrativo
 * Usa la vista compartida para mantenerse idéntico a /dashboard.
 */

import { type BreadcrumbItem } from '@/types';
import { DashboardView, type DashboardData } from '@/presentation/components/dashboard/dashboard-view';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Admin', href: '/admin/dashboard' },
    { title: 'Dashboard', href: '/admin/dashboard' },
];

export default function AdminDashboard(props: DashboardData) {
    return (
        <DashboardView
            {...props}
            breadcrumbs={breadcrumbs}
            basePath="/admin/dashboard"
            headTitle="Dashboard Administrativo"
            tituloPorDefecto="Dashboard Administrativo"
            descripcionPorDefecto="Resumen completo del sistema"
        />
    );
}
