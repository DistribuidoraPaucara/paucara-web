// Application Layer: Generic container - Updated with Modern Filters
import { useGenericEntities } from '@/application/hooks/use-generic-entities';
import type { BaseEntity, BaseFormData, BaseService, ModuleConfig } from '@/domain/entities/generic';
import type { Pagination } from '@/domain/entities/shared';
import GenericPagination from '@/presentation/components/generic/generic-pagination';
import GenericTable from '@/presentation/components/generic/generic-table';
import { nuevoONueva } from '@/presentation/components/generic/genero';
import ModernFilters from '@/presentation/components/generic/modern-filters';
import { Button } from '@/presentation/components/ui/button';
import { Card, CardContent } from '@/presentation/components/ui/card';
import { Head, Link } from '@inertiajs/react';
import { Database, LayoutGrid, Plus, Rows3 } from 'lucide-react';
import { useState } from 'react';

interface GenericContainerProps<T extends BaseEntity, F extends BaseFormData> {
    entities: Pagination<T> | undefined;
    filters: Record<string, string | number | boolean | null | undefined>;
    config: ModuleConfig<T, F>;
    service: BaseService<T, F>;
    extraData?: { categorias?: { id: number; nombre: string }[]; marcas?: { id: number; nombre: string }[]; [key: string]: unknown };
}

export default function GenericContainer<T extends BaseEntity, F extends BaseFormData>({
    entities,
    filters,
    config,
    service,
    extraData,
}: GenericContainerProps<T, F>) {
    const { isLoading, searchEntities, deleteEntity, navigateToEdit, clearFilters } = useGenericEntities<T, F>(service, config.searchReloadProps);

    const [viewMode, setViewMode] = useState<'table' | 'cards'>(config.enableCardView ? 'cards' : 'table');

    // Verificación defensiva para entities
    if (!entities) {
        return (
            <div className="container mx-auto py-6">
                <Card>
                    <CardContent className="p-6">
                        <div className="text-center">
                            <p className="text-muted-foreground">Cargando datos...</p>
                        </div>
                    </CardContent>
                </Card>
            </div>
        );
    }

    const handleDelete = (entity: T) => {
        deleteEntity(entity, config.singularName);
    };

    const renderCards = () => {
        if (!config.cardRenderer) return null;
        if (!entities.data.length) {
            return (
                <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-700">
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">No hay {config.pluralName}</h3>
                    <p className="mt-1 mb-4 text-xs text-slate-500">Agrega tu primer {config.singularName} para empezar.</p>
                    <Button asChild className="bg-blue-600 hover:bg-blue-700">
                        <Link href={service.createUrl()}>{nuevoONueva(config.singularName)}</Link>
                    </Button>
                </div>
            );
        }
        return (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {entities.data.map((entity) => (
                    <div key={entity.id}>{config.cardRenderer!(entity, { onEdit: navigateToEdit, onDelete: handleDelete }, extraData)}</div>
                ))}
            </div>
        );
    };

    const Icono = config.icon ?? Database;
    const total = entities.total || 0;

    return (
        <>
            <Head title={config.displayName} />
            <div className="space-y-3 p-3 sm:p-4">
                {/* Encabezado */}
                <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm">
                            <Icono className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-white">{config.displayName}</h1>
                                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums dark:bg-blue-500/10 dark:text-blue-300">
                                    {total.toLocaleString('es-BO')}
                                </span>
                            </div>
                            {config.description && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{config.description}</p>}
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {extraData?.headerActions ? <>{extraData.headerActions as React.ReactNode}</> : null}
                        {config.enableCardView && (
                            <div
                                className="inline-flex h-9 items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800"
                                role="group"
                                aria-label="Vista"
                            >
                                {(
                                    [
                                        ['cards', LayoutGrid, 'Tarjetas'],
                                        ['table', Rows3, 'Tabla'],
                                    ] as const
                                ).map(([modo, Ic, texto]) => (
                                    <button
                                        key={modo}
                                        type="button"
                                        onClick={() => setViewMode(modo)}
                                        aria-pressed={viewMode === modo}
                                        title={`Vista de ${texto.toLowerCase()}`}
                                        className={`inline-flex h-full items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition ${
                                            viewMode === modo
                                                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                                                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                                        }`}
                                    >
                                        <Ic className="h-3.5 w-3.5" />
                                        <span className="hidden sm:inline">{texto}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                        <Button asChild className="h-9 bg-blue-600 text-white hover:bg-blue-700">
                            <Link href={service.createUrl()}>
                                <Plus className="mr-1.5 h-4 w-4" />
                                {nuevoONueva(config.singularName)}
                            </Link>
                        </Button>
                    </div>
                </header>

                {/* Filtros */}
                {config.indexFilters && (
                    <ModernFilters
                        config={config.indexFilters}
                        currentFilters={filters as Record<string, string | number | boolean | undefined>}
                        onApplyFilters={(newFilters) => searchEntities(newFilters)}
                        onResetFilters={clearFilters}
                        extraData={extraData}
                        isLoading={isLoading}
                        searchPlaceholder={config.searchPlaceholder}
                    />
                )}

                {/* Mientras busca se mantienen los resultados previos atenuados: sin parpadeo de skeletons en cada tecla */}
                <div aria-busy={isLoading} className={`transition-opacity duration-150 ${isLoading ? 'pointer-events-none opacity-60' : ''}`}>
                    {viewMode === 'table' && (
                        <GenericTable<T>
                            entities={entities.data}
                            columns={config.tableColumns}
                            onEdit={navigateToEdit}
                            onDelete={handleDelete}
                            entityName={config.singularName}
                            puedeEditar={(extraData as { puedeEditar?: boolean } | undefined)?.puedeEditar ?? true}
                            puedeEliminar={(extraData as { puedeEliminar?: boolean } | undefined)?.puedeEliminar ?? true}
                        />
                    )}

                    {viewMode === 'cards' && renderCards()}
                </div>

                {/* Paginación */}
                {entities.links && total > 0 && (
                    <footer className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs text-slate-500">
                            <b className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                                {entities.from}–{entities.to}
                            </b>{' '}
                            de <b className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">{total.toLocaleString('es-BO')}</b>{' '}
                            {config.pluralName}
                            {entities.last_page > 1 && (
                                <span className="ml-2 text-slate-400">
                                    · página {entities.current_page} de {entities.last_page}
                                </span>
                            )}
                        </p>
                        <GenericPagination links={entities.links} isLoading={isLoading} />
                    </footer>
                )}
            </div>
        </>
    );
}
