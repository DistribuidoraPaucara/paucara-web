import AppLayout from '@/layouts/app-layout';
import ReservasProformaTable from '@/presentation/components/reservas/ReservasProformaTable';
import { type BreadcrumbItem } from '@/types';
import { Head } from '@inertiajs/react';
import { Lock } from 'lucide-react';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Dashboard', href: '/dashboard' },
    { title: 'Reservas', href: '/reservas' },
];

export default function ReservasIndex() {
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Reservas de stock" />

            <div className="mx-auto w-full max-w-7xl space-y-4 p-4">
                <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                        <Lock className="h-5 w-5" />
                    </span>
                    <div>
                        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Reservas de stock</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Stock apartado para proformas pendientes; se libera al vencer o se consume al venderse
                        </p>
                    </div>
                </div>

                <ReservasProformaTable />
            </div>
        </AppLayout>
    );
}
