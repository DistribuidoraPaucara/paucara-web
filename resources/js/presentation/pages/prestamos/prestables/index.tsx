import { useEffect, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import AppLayout from '@/layouts/app-layout';
import { Button } from '@/presentation/components/ui/button';
import { useToastNotifications } from '@/application/hooks/use-toast-notifications';
import prestableService from '@/infrastructure/services/prestable.service';
import type { Prestable } from '@/domain/entities/prestamos';
import { Plus, Edit2, Trash2, Eye, Search, X } from 'lucide-react';
import PrestableDeleteConfirmModal from './PrestableDeleteConfirmModal';

const inputClase =
    'h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-slate-100 dark:focus:ring-slate-100';

const iconoAccion =
    'inline-flex h-7 w-7 items-center justify-center rounded-md transition';

export default function PrestablesIndex() {
    const { showNotification } = useToastNotifications();
    const [prestables, setPrestables] = useState<Prestable[]>([]);
    const [loading, setLoading] = useState(true);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [prestableToDelete, setPrestableToDelete] = useState<Prestable | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Filtros
    const [filters, setFilters] = useState({
        search: '',
        tipo: '', // CANASTILLA, EMBASES o vacio para todos
        activo: '', // true, false o vacio para todos
    });
    const [filteredPrestables, setFilteredPrestables] = useState<Prestable[]>([]);

    useEffect(() => {
        fetchPrestables();
    }, []);

    useEffect(() => {
        applyFilters();
    }, [prestables, filters]);

    const fetchPrestables = async () => {
        try {
            console.log('⏳ Fetching prestables...');
            const data = await prestableService.getAll();
            console.log('✅ Prestables cargados:', data);
            setPrestables(data);
        } catch (error) {
            console.error('❌ Error en fetch:', error);
        } finally {
            setLoading(false);
        }
    };

    const applyFilters = () => {
        let filtered = prestables;

        // Filtro por búsqueda (nombre, ID, código)
        if (filters.search.trim()) {
            const searchLower = filters.search.toLowerCase();
            filtered = filtered.filter(
                (p) =>
                    p.nombre.toLowerCase().includes(searchLower) ||
                    p.codigo.toLowerCase().includes(searchLower) ||
                    p.id.toString().includes(searchLower),
            );
        }

        // Filtro por tipo
        if (filters.tipo) {
            filtered = filtered.filter((p) => p.tipo === filters.tipo);
        }

        // Filtro por estado activo
        if (filters.activo !== '') {
            const isActive = filters.activo === 'true';
            filtered = filtered.filter((p) => p.activo === isActive);
        }

        setFilteredPrestables(filtered);
    };

    const handleFilterChange = (key: string, value: any) => {
        setFilters((prev) => ({
            ...prev,
            [key]: value,
        }));
    };

    const resetFilters = () => {
        setFilters({
            search: '',
            tipo: '',
            activo: '',
        });
    };

    const hayFiltros = Boolean(filters.search || filters.tipo || filters.activo);

    // Indicadores generales (sobre todos los prestables, no sobre los filtrados)
    const totalCanastillas = prestables.filter((p) => p.tipo === 'CANASTILLA').length;
    const totalEmbases = prestables.filter((p) => p.tipo === 'EMBASES').length;
    const totalActivos = prestables.filter((p) => p.activo).length;

    const handleDeleteClick = (prestable: Prestable) => {
        console.log('🗑️ ABRIR DIÁLOGO ELIMINAR:', prestable.nombre);
        setPrestableToDelete(prestable);
        setShowDeleteDialog(true);
    };

    const handleConfirmDelete = async () => {
        if (!prestableToDelete?.id) return;

        try {
            console.log('⚠️ ELIMINANDO PRESTABLE:', prestableToDelete.id);
            await prestableService.remove(prestableToDelete.id);

            showNotification({
                title: '✅ Eliminado',
                description: `${prestableToDelete.nombre} fue eliminado correctamente`,
                type: 'success',
            });

            setShowDeleteDialog(false);
            setPrestableToDelete(null);
            await fetchPrestables();
        } catch (error: any) {
            const errorMessage = error?.response?.data?.message || 'Error al eliminar el prestable';
            showNotification({
                title: '❌ Error',
                description: errorMessage,
                type: 'error',
            });
            console.error('Error al eliminar:', error);
        }
    };

    return (
        <AppLayout>
            <Head title="Gestión de Prestables" />
            <div className="min-h-screen space-y-4 bg-white p-4 dark:bg-slate-950">
                {/* Encabezado */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">📦 Gestionar Embases y Canastillas</h1>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Catálogo de canastillas y embases prestables</p>
                    </div>
                    <Button onClick={() => router.visit('/prestamos/prestables/create')} className="gap-2">
                        <Plus size={18} />
                        Nuevo prestable
                    </Button>
                </div>

                {/* Indicadores (bento) */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 md:grid-cols-4">
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Total</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">{prestables.length}</p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">📦 Canastillas</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-300">{totalCanastillas}</p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">🔖 Embases</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-sky-700 dark:text-sky-300">{totalEmbases}</p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Activos</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                            {totalActivos}
                            <span className="ml-1 text-xs font-normal text-slate-400">/ {prestables.length - totalActivos} inact.</span>
                        </p>
                    </div>
                </div>

                {/* Barra de filtros compacta */}
                <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="relative min-w-[220px] flex-1">
                        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Buscar</label>
                        <Search className="pointer-events-none absolute bottom-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Nombre, código o ID"
                            value={filters.search}
                            onChange={(e) => handleFilterChange('search', e.target.value)}
                            className={`${inputClase} pl-8`}
                        />
                    </div>
                    <div className="w-full sm:w-44">
                        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Tipo</label>
                        <select value={filters.tipo} onChange={(e) => handleFilterChange('tipo', e.target.value)} className={inputClase}>
                            <option value="">Todos los tipos</option>
                            <option value="CANASTILLA">📦 Canastilla</option>
                            <option value="EMBASES">🔖 Embases</option>
                        </select>
                    </div>
                    <div className="w-full sm:w-44">
                        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Estado</label>
                        <select value={filters.activo} onChange={(e) => handleFilterChange('activo', e.target.value)} className={inputClase}>
                            <option value="">Todos los estados</option>
                            <option value="true">✅ Activos</option>
                            <option value="false">❌ Inactivos</option>
                        </select>
                    </div>
                    <div className="flex h-8 items-center gap-2">
                        <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">{filteredPrestables.length}</span> de {prestables.length}
                        </span>
                        {hayFiltros && (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-900/20"
                            >
                                <X className="h-3.5 w-3.5" />
                                Limpiar
                            </button>
                        )}
                    </div>
                </div>

                {/* Tabla densa */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    {loading ? (
                        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">Cargando...</div>
                    ) : filteredPrestables.length === 0 ? (
                        <div className="flex flex-col items-center gap-2 p-12 text-center">
                            <div className="text-4xl">🔍</div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {prestables.length === 0 ? 'No existen prestables' : 'No hay resultados'}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {prestables.length === 0
                                    ? 'Crea el primero con el botón "Nuevo prestable".'
                                    : 'Ajusta los filtros para encontrar lo que buscas.'}
                            </p>
                            {prestables.length === 0 ? (
                                <Button onClick={() => router.visit('/prestamos/prestables/create')} className="mt-2 gap-2">
                                    <Plus size={18} />
                                    Crear prestable
                                </Button>
                            ) : (
                                <Button onClick={resetFilters} variant="outline" className="mt-2">
                                    Limpiar filtros
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div className="max-h-[70vh] overflow-auto">
                            <table className="w-full border-collapse text-xs tabular-nums">
                                <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                                    <tr className="border-b border-slate-200 dark:border-slate-800">
                                        <th className="px-3 py-2 text-left font-medium">ID</th>
                                        <th className="px-3 py-2 text-left font-medium">Nombre</th>
                                        <th className="px-3 py-2 text-left font-medium">Tipo</th>
                                        <th className="px-3 py-2 text-right font-medium">Capacidad</th>
                                        <th className="px-3 py-2 text-right font-medium">Precio préstamo</th>
                                        <th className="px-3 py-2 text-right font-medium">Precio venta</th>
                                        <th className="px-3 py-2 text-left font-medium">Estado</th>
                                        <th className="px-3 py-2 text-center font-medium">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {filteredPrestables.map((p) => {
                                        const esCanastilla = p.tipo === 'CANASTILLA';
                                        return (
                                            <tr key={p.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <td className="px-3 py-2 font-mono text-slate-500 dark:text-slate-400">#{p.id}</td>
                                                <td className="px-3 py-2">
                                                    <div className="font-medium text-slate-900 dark:text-slate-100">{p.nombre}</div>
                                                    <div className="font-mono text-[10px] text-slate-500 dark:text-slate-500">{p.codigo}</div>
                                                </td>
                                                <td className="px-3 py-2">
                                                    <span
                                                        className={`inline-flex whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                                            esCanastilla
                                                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                                                                : 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300'
                                                        }`}
                                                    >
                                                        {esCanastilla ? '📦 Canastilla' : '🔖 Embase'}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2 text-right">
                                                    {esCanastilla && p.capacidad ? (
                                                        <span className="font-semibold text-slate-900 dark:text-slate-100">{p.capacidad}</span>
                                                    ) : (
                                                        <span className="text-slate-300 dark:text-slate-600">1</span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-right font-medium text-slate-900 dark:text-slate-100">
                                                    Bs {Number(p.precios?.find((pr) => pr.tipo_precio === 'PRESTAMO')?.valor || 0).toFixed(2)}
                                                </td>
                                                <td className="px-3 py-2 text-right font-medium text-slate-900 dark:text-slate-100">
                                                    Bs {Number(p.precios?.find((pr) => pr.tipo_precio === 'VENTA')?.valor || 0).toFixed(2)}
                                                </td>
                                                <td className="px-3 py-2">
                                                    <span
                                                        className={`inline-flex whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                                            p.activo
                                                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                                                                : 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                                                        }`}
                                                    >
                                                        {p.activo ? 'Activo' : 'Inactivo'}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2">
                                                    <div className="flex items-center justify-center gap-1">
                                                        <button
                                                            type="button"
                                                            title="Ver detalles"
                                                            aria-label="Ver detalles"
                                                            onClick={() => router.visit(`/prestamos/prestables/${p.id}`)}
                                                            className={`${iconoAccion} text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-900/30`}
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            title="Editar"
                                                            aria-label="Editar"
                                                            onClick={() => router.visit(`/prestamos/prestables/${p.id}/edit`)}
                                                            className={`${iconoAccion} text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800`}
                                                        >
                                                            <Edit2 className="h-4 w-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            title="Eliminar"
                                                            aria-label="Eliminar"
                                                            onClick={() => handleDeleteClick(p)}
                                                            className={`${iconoAccion} text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-900/30`}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
            <PrestableDeleteConfirmModal
                open={showDeleteDialog}
                onOpenChange={setShowDeleteDialog}
                onConfirm={handleConfirmDelete}
                isDeleting={isSubmitting}
                prestableName={prestableToDelete?.nombre}
                prestableCodigo={prestableToDelete?.codigo}
            />
        </AppLayout>
    );
}
