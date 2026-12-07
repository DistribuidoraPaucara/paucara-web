/**
 * Dashboard
 * Usa la vista compartida para mantenerse idéntico a /admin/dashboard.
 */

import { type BreadcrumbItem } from '@/types';
import { DashboardView, type DashboardData } from '@/presentation/components/dashboard/dashboard-view';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Dashboard', href: '/dashboard' }];

export default function Dashboard(props: DashboardData) {
    return (
        <DashboardView
            {...props}
            breadcrumbs={breadcrumbs}
            basePath="/dashboard"
            headTitle="Dashboard"
            tituloPorDefecto="Dashboard"
            descripcionPorDefecto="Resumen general de tu empresa"
        />
    );
}
