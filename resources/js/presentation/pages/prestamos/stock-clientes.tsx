import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Head, router } from '@inertiajs/react';
import React, { useState, useMemo } from 'react';
import { Search, Filter, Download } from 'lucide-react';
import { Input } from '@/presentation/components/ui/input';
import { Button } from '@/presentation/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/presentation/components/ui/select';
import axios from 'axios';

interface StockItem {
    id: number;
    prestable_id: number;
    prestable_nombre: string;
    prestable_codigo: string;
    prestable_tipo: string;
    prestable_relacionado_id?: number | null;
    embase_asociado_id?: number | null;
    almacen_nombre: string;
    cantidad_disponible: number;
    cantidad_sin_liquido: number;
    cantidad_cliente_deudor: number;
    cantidad_cliente_devuelto: number;
    cantidad_cliente_dañada: number;
    cantidad_cliente_total: number;
    cantidad_evento_deudor: number;
    cantidad_evento_dañada: number;
    cantidad_proveedor_acreedor: number;
    cantidad_proveedor_dañada: number;
    cantidad_con_liquido: number;
    cantidad_total: number;
    almacenes_prestables_id: number;
}

interface StockItemWithGroupIndex extends StockItem {
    isEmbaseRelacionado?: boolean;
    canastillaId?: number;
    groupIndex?: number;
}

interface ResumenTipo {
    disponible: number;
    deudor: number;
    dañada: number;
    total: number;
}

interface ResumenFuera {
    prestado: number;
    dañada: number;
    total: number;
}

interface StockPageProps {
    items: StockItem[];
    resumen: {
        clientes: {
            total: ResumenTipo;
            canastillas: ResumenTipo;
            embases: ResumenTipo;
        };
        eventos: {
            total: ResumenTipo;
            canastillas: ResumenTipo;
            embases: ResumenTipo;
        };
    };
    resumenFuera: {
        canastillas: ResumenFuera;
        embases: ResumenFuera;
    };
    almacenes: Array<{ id: number; nombre: string }>;
}

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Préstamos',
        href: '/prestamos/stock/clientes',
    },
    {
        title: 'Stock Clientes',
        href: '/prestamos/stock/clientes',
    },
];

export default function StockClientesPage({
    items: initialItems,
    almacenes,
    resumen,
    resumenFuera,
}: StockPageProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [almacenFilter, setAlmacenFilter] = useState('');
    const [tipoFilter, setTipoFilter] = useState('');
    const [sortBy, setSortBy] = useState<'nombre' | 'disponible' | 'prestamo'>('nombre');
    const [stockTotalLoading, setStockTotalLoading] = useState<number | null>(null);
    const [stockTotalResult, setStockTotalResult] = useState<{
        prestable_id: number;
        prestable_nombre: string;
        cantidad_total_stock: number;
    } | null>(null);
    const [syncLoading, setSyncLoading] = useState(false);
    const [confirmandoSync, setConfirmandoSync] = useState(false);
    const [syncError, setSyncError] = useState<string | null>(null);
    const [syncResult, setSyncResult] = useState<{
        canastilla: {
            prestable_id: number;
            prestable_nombre: string;
            tipo: string;
            cantidad_total_stock: number;
            registros_actualizados: number;
        };
        embase: {
            prestable_id: number;
            prestable_nombre: string;
            tipo: string;
            cantidad_total_stock: number;
            registros_actualizados: number;
            capacidad_canastilla: number;
            formula: string;
        } | null;
        mensaje: string;
    } | null>(null);

    // Log en consola (datos ya calculados en backend)
    console.log('📊 Stock Clientes Resumen (Backend):', {
        canastillas_disponible: resumen.clientes.canastillas.disponible,
        canastillas_fuera: resumenFuera.canastillas,
        embases_disponible: resumen.clientes.embases.disponible,
        embases_fuera: resumenFuera.embases,
        timestamp: new Date().toLocaleString('es-ES'),
    });

    // Función para obtener color según tipo de prestable
    const getRowColor = (tipo: string) => {
        switch (tipo) {
            case 'EMBASE':
                return 'bg-blue-50 dark:bg-blue-900/10 hover:bg-blue-100 dark:hover:bg-blue-900/20';
            case 'CANASTILLA':
                return 'bg-amber-50 dark:bg-amber-900/10 hover:bg-amber-100 dark:hover:bg-amber-900/20';
            default:
                return 'hover:bg-gray-50 dark:hover:bg-gray-800';
        }
    };

    // Función para agrupar embases con sus canastillas usando prestable_relacionado_id
    const agruparConRelaciones = (items: StockItem[]): StockItemWithGroupIndex[] => {
        const itemsAgrupados: StockItemWithGroupIndex[] = [];
        const procesados = new Set<string>();
        let groupIndex = 0;

        // Ordenar por almacén, luego por tipo (canastillas primero) y luego por nombre
        const itemsOrdenados = [...items].sort((a, b) => {
            // Primero ordenar por almacén
            if (a.almacen_nombre !== b.almacen_nombre) {
                return a.almacen_nombre.localeCompare(b.almacen_nombre);
            }
            // Luego por tipo
            if (a.prestable_tipo !== b.prestable_tipo) {
                return a.prestable_tipo === 'CANASTILLA' ? -1 : 1;
            }
            // Finalmente por nombre
            return a.prestable_nombre.localeCompare(b.prestable_nombre);
        });

        itemsOrdenados.forEach((item) => {
            // Clave única: prestable_id + almacén
            const itemKey = `${item.prestable_id}_${item.almacen_nombre}`;

            // Si ya fue procesado, saltar
            if (procesados.has(itemKey)) return;

            // Si es una canastilla
            if (item.prestable_tipo === 'CANASTILLA') {
                itemsAgrupados.push({
                    ...item,
                    groupIndex,
                });
                procesados.add(itemKey);

                // Buscar embases relacionados en el mismo almacén
                // Usa embase_asociado_id de la canastilla como referencia
                const embasesRelacionados = itemsOrdenados.filter(
                    (e) => {
                        const embaseKey = `${e.prestable_id}_${e.almacen_nombre}`;
                        return (
                            e.prestable_tipo === 'EMBASES' &&
                            (
                                e.prestable_relacionado_id === item.prestable_id ||  // Búsqueda por prestable_relacionado_id
                                item.embase_asociado_id === e.prestable_id  // O búsqueda por embase_asociado_id de canastilla
                            ) &&
                            e.almacen_nombre === item.almacen_nombre &&
                            !procesados.has(embaseKey)
                        );
                    }
                );

                // Agregar embases relacionados indentados (mismo groupIndex)
                embasesRelacionados.forEach((embase) => {
                    const embaseKey = `${embase.prestable_id}_${embase.almacen_nombre}`;
                    itemsAgrupados.push({
                        ...embase,
                        isEmbaseRelacionado: true,
                        canastillaId: item.prestable_id,
                        groupIndex,
                    });
                    procesados.add(embaseKey);
                });

                groupIndex++;
            } else if (item.prestable_tipo === 'EMBASES') {
                // Si es un embase sin canastilla relacionada (prestable_relacionado_id es null)
                if (!item.prestable_relacionado_id) {
                    itemsAgrupados.push({
                        ...item,
                        groupIndex,
                    });
                    procesados.add(itemKey);
                    groupIndex++;
                }
            }
        });

        return itemsAgrupados;
    };

    // Filtrado y búsqueda
    const filteredItems = useMemo(() => {
        // DEBUG: Ver qué datos llegan del backend
        const almacenesCLS = [...new Set(initialItems.map(i => i.almacen_nombre))];
        console.log('📊 DEBUG stock-clientes:', {
            total_items: initialItems.length,
            almacenes: almacenesCLS,
            almacenes_count: almacenesCLS.length
        });

        // 1. PRIMERO: Agrupar con TODOS los items para mantener relaciones
        const agrupado = agruparConRelaciones(initialItems);

        // 2. LUEGO: Aplicar filtros al resultado agrupado, manteniendo la jerarquía
        let filtered = agrupado;

        // Filtro por almacén
        if (almacenFilter && almacenFilter !== 'all') {
            filtered = filtered.filter((item) =>
                item.almacen_nombre === almacenFilter
            );
        }

        // Filtro por tipo de prestable
        if (tipoFilter && tipoFilter !== 'all') {
            if (tipoFilter === 'CANASTILLA') {
                // Mostrar canastillas + sus embases relacionados
                filtered = filtered.filter((item) => {
                    const isEmbaseRelacionado = (item as any).isEmbaseRelacionado || false;
                    if (isEmbaseRelacionado) return true;
                    return item.prestable_tipo === 'CANASTILLA';
                });
            } else if (tipoFilter === 'EMBASES') {
                // Mostrar solo embases (con o sin canastilla relacionada)
                filtered = filtered.filter((item) => item.prestable_tipo === 'EMBASES');
            }
        }

        // Búsqueda
        if (searchTerm) {
            filtered = filtered.filter(
                (item) =>
                    item.prestable_nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    item.prestable_codigo.toLowerCase().includes(searchTerm.toLowerCase())
            );
        }

        // Ordenamiento: primero por groupIndex para mantener la estructura jerárquica
        filtered.sort((a, b) => {
            const groupIndexA = (a as any).groupIndex || 0;
            const groupIndexB = (b as any).groupIndex || 0;

            // Primero: respetar el groupIndex (mantiene canastilla + embases juntos)
            if (groupIndexA !== groupIndexB) {
                return groupIndexA - groupIndexB;
            }

            // Segundo: dentro del mismo grupo, canastillas primero
            const isEmbaseA = (a.isEmbaseRelacionado || false);
            const isEmbaseB = (b.isEmbaseRelacionado || false);
            if (isEmbaseA !== isEmbaseB) {
                return isEmbaseA ? 1 : -1;
            }

            // Tercero: aplicar criterio de ordenamiento elegido (solo a canastillas)
            if (!isEmbaseA) {
                switch (sortBy) {
                    case 'nombre':
                        return a.prestable_nombre.localeCompare(b.prestable_nombre);
                    case 'disponible':
                        return b.cantidad_disponible - a.cantidad_disponible;
                    case 'prestamo':
                        return b.cantidad_cliente_total - a.cantidad_cliente_total;
                    default:
                        return 0;
                }
            }

            return 0;
        });

        return filtered;
    }, [initialItems, searchTerm, almacenFilter, tipoFilter, sortBy]);


    const handleExport = () => {
        // Preparar CSV
        const headers = ['Código', 'Nombre', 'Tipo', 'Almacén', 'Disponible', 'Con Líquido', 'Sin Líquido', 'Deudor (Evento)', 'Dañada (Evento)', 'Acreedor (Proveedor)', 'Dañada (Proveedor)', 'Deudor (Cliente)', 'Devuelto', 'Dañada (Cliente)', 'Total (Suma Completa)'];
        const rows = filteredItems.map((item) => {
            const totalCompleto =
                item.cantidad_sin_liquido +
                item.cantidad_disponible +
                item.cantidad_cliente_deudor +
                item.cantidad_cliente_dañada +
                item.cantidad_evento_deudor +
                item.cantidad_evento_dañada +
                item.cantidad_proveedor_acreedor +
                item.cantidad_proveedor_dañada;

            return [
                item.prestable_codigo,
                item.prestable_nombre,
                item.prestable_tipo,
                item.almacen_nombre,
                item.cantidad_disponible,
                item.cantidad_con_liquido,
                item.cantidad_sin_liquido,
                item.cantidad_evento_deudor,
                item.cantidad_evento_dañada,
                item.cantidad_proveedor_acreedor,
                item.cantidad_proveedor_dañada,
                item.cantidad_cliente_deudor,
                item.cantidad_cliente_devuelto,
                item.cantidad_cliente_dañada,
                totalCompleto,
            ];
        });

        const csv = [
            headers.join(','),
            ...rows.map((row) => row.join(',')),
        ].join('\n');

        const blob = new Blob([csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `stock-${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
    };

    const handleObtenerStockTotal = async (prestableId: number) => {
        setStockTotalLoading(prestableId);
        try {
            const response = await axios.get(`/api/prestables/${prestableId}/cantidad-stock-total`);
            if (response.data.success) {
                setStockTotalResult(response.data.data);
                console.log('📊 Stock Total obtenido:', response.data.data);
            }
        } catch (error) {
            console.error('❌ Error obteniendo stock total:', error);
            alert('Error al obtener el stock total');
        } finally {
            setStockTotalLoading(null);
        }
    };

    const handleSincronizarStockDisponible = async (prestableId: number) => {
        setSyncLoading(true);
        setSyncError(null);
        try {
            const response = await axios.post(`/api/prestables/${prestableId}/sincronizar-stock-disponible`);
            if (response.data.success) {
                setSyncResult(response.data.data);
                setConfirmandoSync(false);
            } else {
                setSyncError(response.data.message || 'No se pudo sincronizar el stock disponible');
            }
        } catch (error: any) {
            console.error('❌ Error sincronizando stock:', error);
            setSyncError(error?.response?.data?.message || 'Error al sincronizar el stock disponible');
            setConfirmandoSync(false);
        } finally {
            setSyncLoading(false);
        }
    };

    // Disponible actual de un prestable (suma de sus registros en todos los almacenes)
    const disponibleActual = (prestableId: number) =>
        initialItems
            .filter((i) => i.prestable_id === prestableId)
            .reduce((s, i) => s + (i.cantidad_disponible || 0), 0);

    const registrosDe = (prestableId: number) => initialItems.filter((i) => i.prestable_id === prestableId).length;

    // Cierra el modal; si hubo sincronización, recarga los datos de la tabla
    const cerrarModalStock = () => {
        const huboSync = !!syncResult;
        setStockTotalResult(null);
        setSyncResult(null);
        setConfirmandoSync(false);
        setSyncError(null);
        if (huboSync) {
            router.reload();
        }
    };

    // Totales de los registros visibles (respetan filtros y búsqueda) para el bento de indicadores
    const totalesFiltrados = filteredItems.reduce(
        (acc: { disponible: number; deudorClientes: number; deudorEventos: number; danados: number; acreedor: number }, it: any) => ({
            disponible: acc.disponible + (it.cantidad_disponible || 0),
            deudorClientes: acc.deudorClientes + (it.cantidad_cliente_deudor || 0),
            deudorEventos: acc.deudorEventos + (it.cantidad_evento_deudor || 0),
            danados:
                acc.danados + (it.cantidad_cliente_dañada || 0) + (it.cantidad_evento_dañada || 0) + (it.cantidad_proveedor_dañada || 0),
            acreedor: acc.acreedor + (it.cantidad_proveedor_acreedor || 0),
        }),
        { disponible: 0, deudorClientes: 0, deudorEventos: 0, danados: 0, acreedor: 0 },
    );

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Stock Clientes" />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                            📦 Stock Clientes
                        </h1>
                        <p className="text-slate-600 dark:text-slate-400 mt-1">
                            Visualiza la distribución de stock: disponible, préstamos y deuda
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleExport}
                            className="gap-2"
                        >
                            <Download className="h-4 w-4" />
                            Exportar
                        </Button>
                    </div>
                </div>

                {/* Indicadores (bento): se recalculan con los filtros activos */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 md:grid-cols-5">
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Disponible</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                            {totalesFiltrados.disponible.toLocaleString()}
                        </p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Prestado a clientes</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-rose-700 dark:text-rose-300">
                            {totalesFiltrados.deudorClientes.toLocaleString()}
                        </p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Prestado a eventos</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-violet-700 dark:text-violet-300">
                            {totalesFiltrados.deudorEventos.toLocaleString()}
                        </p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Dañados (C+E+P)</p>
                        <p
                            className={`mt-1 text-2xl font-semibold tabular-nums ${
                                totalesFiltrados.danados > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-400'
                            }`}
                        >
                            {totalesFiltrados.danados.toLocaleString()}
                        </p>
                    </div>
                    <div className="bg-white p-4 dark:bg-slate-900">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Deuda proveedor</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                            {totalesFiltrados.acreedor.toLocaleString()}
                        </p>
                    </div>
                </div>

                {/* Totales por tipo (tabla densa, datos generales sin filtros) */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    <table className="w-full text-xs tabular-nums">
                        <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                            <tr>
                                <th className="px-3 py-2 text-left font-medium">Totales por tipo</th>
                                <th className="px-3 py-2 text-right font-medium">Disponible</th>
                                <th className="px-3 py-2 text-right font-medium">Prestado</th>
                                <th className="px-3 py-2 text-right font-medium">Dañado</th>
                                <th className="px-3 py-2 text-right font-medium">Total préstamo</th>
                                <th className="px-3 py-2 text-right font-medium">Total general</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            <tr>
                                <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">📦 Canastillas</td>
                                <td className="px-3 py-2 text-right text-emerald-700 dark:text-emerald-300">
                                    {resumen.clientes.canastillas.disponible.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right text-rose-700 dark:text-rose-300">
                                    {resumen.clientes.canastillas.deudor.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right text-orange-700 dark:text-orange-300">
                                    {resumen.clientes.canastillas.dañada.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold text-violet-700 dark:text-violet-300">
                                    {resumen.clientes.canastillas.total.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right font-bold text-indigo-700 dark:text-indigo-300">
                                    {(
                                        resumen.clientes.canastillas.disponible +
                                        resumen.clientes.canastillas.deudor +
                                        resumen.clientes.canastillas.dañada +
                                        resumen.eventos.canastillas.deudor +
                                        resumen.eventos.canastillas.dañada
                                    ).toLocaleString()}
                                </td>
                            </tr>
                            <tr>
                                <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">🔖 Embases</td>
                                <td className="px-3 py-2 text-right text-emerald-700 dark:text-emerald-300">
                                    {resumen.clientes.embases.disponible.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right text-rose-700 dark:text-rose-300">
                                    {resumen.clientes.embases.deudor.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right text-orange-700 dark:text-orange-300">
                                    {resumen.clientes.embases.dañada.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold text-violet-700 dark:text-violet-300">
                                    {resumen.clientes.embases.total.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-right font-bold text-indigo-700 dark:text-indigo-300">
                                    {(
                                        resumen.clientes.embases.disponible +
                                        resumen.clientes.embases.deudor +
                                        resumen.clientes.embases.dañada +
                                        resumen.eventos.embases.deudor +
                                        resumen.eventos.embases.dañada
                                    ).toLocaleString()}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                {/* Barra de filtros compacta */}
                <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="min-w-[220px] flex-1">
                        <label className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <Search className="h-3.5 w-3.5" />
                            Buscar prestable
                        </label>
                        <Input
                            placeholder="Por nombre o código..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-9"
                        />
                    </div>

                    <div className="w-full sm:w-44">
                        <label className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <Filter className="h-3.5 w-3.5" />
                            Almacén
                        </label>
                        <Select value={almacenFilter} onValueChange={setAlmacenFilter}>
                            <SelectTrigger className="h-9">
                                <SelectValue placeholder="Todos" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Todos</SelectItem>
                                {almacenes.map((almacen) => (
                                    <SelectItem key={almacen.id} value={almacen.nombre}>
                                        {almacen.nombre}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="w-full sm:w-44">
                        <label className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <Filter className="h-3.5 w-3.5" />
                            Tipo
                        </label>
                        <Select value={tipoFilter} onValueChange={setTipoFilter}>
                            <SelectTrigger className="h-9">
                                <SelectValue placeholder="Todos" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Todos</SelectItem>
                                <SelectItem value="EMBASES">🔖 Embase</SelectItem>
                                <SelectItem value="CANASTILLA">📦 Canastilla</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="w-full sm:w-52">
                        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Ordenar por
                        </label>
                        <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
                            <SelectTrigger className="h-9">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="nombre">Nombre</SelectItem>
                                <SelectItem value="disponible">Disponible (Mayor)</SelectItem>
                                <SelectItem value="prestamo">Préstamos (Mayor)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {/* Tabla densa: encabezados agrupados por área (almacén, clientes, eventos, proveedor) */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    <div className="max-h-[70vh] overflow-auto">
                        <table className="w-full border-collapse text-xs tabular-nums">
                            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900">
                                <tr className="text-[10px] font-semibold uppercase tracking-wider">
                                    <th colSpan={3} className="px-3 py-1.5 text-left text-slate-500 dark:text-slate-400">
                                        Prestable
                                    </th>
                                    <th colSpan={3} className="border-l border-slate-200 px-3 py-1.5 text-center text-emerald-700 dark:border-slate-700 dark:text-emerald-300">
                                        En almacén
                                    </th>
                                    <th colSpan={2} className="border-l border-slate-200 px-3 py-1.5 text-center text-rose-700 dark:border-slate-700 dark:text-rose-300">
                                        Clientes
                                    </th>
                                    <th colSpan={2} className="border-l border-slate-200 px-3 py-1.5 text-center text-violet-700 dark:border-slate-700 dark:text-violet-300">
                                        Eventos
                                    </th>
                                    <th colSpan={2} className="border-l border-slate-200 px-3 py-1.5 text-center text-amber-700 dark:border-slate-700 dark:text-amber-300">
                                        Proveedor
                                    </th>
                                    <th className="border-l border-slate-200 px-3 py-1.5 text-right text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                        Total
                                    </th>
                                    <th className="border-l border-slate-200 px-3 py-1.5 dark:border-slate-700" />
                                </tr>
                                <tr className="border-y border-slate-200 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-400">
                                    <th className="px-3 py-2 text-left">Nombre</th>
                                    <th className="px-3 py-2 text-left">Tipo</th>
                                    <th className="px-3 py-2 text-left">Almacén</th>
                                    <th className="border-l border-slate-200 px-3 py-2 text-right dark:border-slate-700">Con líq.</th>
                                    <th className="px-3 py-2 text-right">Sin líq.</th>
                                    <th className="px-3 py-2 text-right">Disp.</th>
                                    <th className="border-l border-slate-200 px-3 py-2 text-right dark:border-slate-700">Préstado</th>
                                    <th className="px-3 py-2 text-right">Dañado</th>
                                    <th className="border-l border-slate-200 px-3 py-2 text-right dark:border-slate-700">Préstado</th>
                                    <th className="px-3 py-2 text-right">Dañado</th>
                                    <th className="border-l border-slate-200 px-3 py-2 text-right dark:border-slate-700">Acreedor</th>
                                    <th className="px-3 py-2 text-right">Dañado</th>
                                    <th className="border-l border-slate-200 px-3 py-2 text-right dark:border-slate-700">Suma</th>
                                    <th className="border-l border-slate-200 px-3 py-2 text-center dark:border-slate-700">Acc.</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {filteredItems.length === 0 ? (
                                    <tr>
                                        <td colSpan={14} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                                            No hay resultados
                                        </td>
                                    </tr>
                                ) : (
                                    filteredItems.map((item, idx) => {
                                        const isEmbaseRelacionado = (item as any).isEmbaseRelacionado || false;
                                        const proximoEsEmbase = idx < filteredItems.length - 1 ? (filteredItems[idx + 1] as any).isEmbaseRelacionado : false;
                                        const debeAgregarSeparador = !proximoEsEmbase && isEmbaseRelacionado;
                                        const esEmbase = item.prestable_tipo === 'EMBASES';
                                        // Un valor solo se resalta cuando hay algo que revisar (dañados o deuda)
                                        const claseDanado = (v: number) => (v > 0 ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-300 dark:text-slate-600');
                                        const suma =
                                            item.cantidad_sin_liquido +
                                            item.cantidad_disponible +
                                            item.cantidad_cliente_deudor +
                                            item.cantidad_cliente_dañada +
                                            item.cantidad_evento_deudor +
                                            item.cantidad_evento_dañada +
                                            item.cantidad_proveedor_acreedor +
                                            item.cantidad_proveedor_dañada;

                                        return (
                                            <React.Fragment key={`${item.prestable_id}-${item.almacen_nombre}`}>
                                                <tr
                                                    className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                                                        isEmbaseRelacionado ? 'bg-slate-50/60 dark:bg-slate-800/30' : ''
                                                    }`}
                                                >
                                                    <td className="px-3 py-2">
                                                        <div className={`font-medium ${isEmbaseRelacionado ? 'pl-3 text-slate-700 dark:text-slate-300' : 'text-slate-900 dark:text-slate-100'}`}>
                                                            {isEmbaseRelacionado && <span className="mr-1 text-slate-400">↳</span>}
                                                            {item.prestable_nombre}
                                                        </div>
                                                        {item.prestable_codigo && (
                                                            <div className="pl-0 font-mono text-[10px] text-slate-500 dark:text-slate-500">{item.prestable_codigo}</div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <span
                                                            className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                                                esEmbase
                                                                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                                                                    : 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                                                            }`}
                                                        >
                                                            {esEmbase ? '🔖 Embase' : '📦 Canastilla'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{item.almacen_nombre}</td>
                                                    <td className="border-l border-slate-100 px-3 py-2 text-right text-emerald-700 dark:border-slate-800 dark:text-emerald-300">
                                                        {item.cantidad_con_liquido}
                                                    </td>
                                                    <td className="px-3 py-2 text-right text-orange-700 dark:text-orange-300">{item.cantidad_sin_liquido}</td>
                                                    <td className="px-3 py-2 text-right font-semibold text-slate-900 dark:text-slate-100">{item.cantidad_disponible}</td>
                                                    <td className="border-l border-slate-100 px-3 py-2 text-right text-rose-700 dark:border-slate-800 dark:text-rose-300">
                                                        {item.cantidad_cliente_deudor}
                                                    </td>
                                                    <td className={`px-3 py-2 text-right ${claseDanado(item.cantidad_cliente_dañada)}`}>{item.cantidad_cliente_dañada}</td>
                                                    <td className="border-l border-slate-100 px-3 py-2 text-right text-violet-700 dark:border-slate-800 dark:text-violet-300">
                                                        {item.cantidad_evento_deudor}
                                                    </td>
                                                    <td className={`px-3 py-2 text-right ${claseDanado(item.cantidad_evento_dañada)}`}>{item.cantidad_evento_dañada}</td>
                                                    <td className="border-l border-slate-100 px-3 py-2 text-right text-amber-700 dark:border-slate-800 dark:text-amber-300">
                                                        {item.cantidad_proveedor_acreedor}
                                                    </td>
                                                    <td className={`px-3 py-2 text-right ${claseDanado(item.cantidad_proveedor_dañada)}`}>{item.cantidad_proveedor_dañada}</td>
                                                    <td className="border-l border-slate-100 px-3 py-2 text-right font-bold text-indigo-700 dark:border-slate-800 dark:text-indigo-300">
                                                        {suma.toLocaleString()}
                                                    </td>
                                                    <td className="border-l border-slate-100 px-2 py-1.5 dark:border-slate-800">
                                                        <div className="flex items-center justify-center gap-1">
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => handleObtenerStockTotal(item.prestable_id)}
                                                                disabled={stockTotalLoading === item.prestable_id}
                                                                className="h-7 px-2"
                                                                title="Ver cantidad total de stock de productos asociados"
                                                            >
                                                                {stockTotalLoading === item.prestable_id ? '⏳' : '📊'}
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() =>
                                                                    router.visit(`/prestamos/stock/clientes/ajuste/${item.prestable_id}/${item.almacenes_prestables_id}`)
                                                                }
                                                                className="h-7 px-2"
                                                                title="Ajustar stock"
                                                            >
                                                                ⚙️
                                                            </Button>
                                                        </div>
                                                    </td>
                                                </tr>
                                                {debeAgregarSeparador && (
                                                    <tr className="h-1 bg-slate-100 dark:bg-slate-800">
                                                        <td colSpan={14} className="p-0" />
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Footer */}
                <div className="text-sm text-slate-500 dark:text-slate-400">
                    Mostrando {filteredItems.length} de {initialItems.length} registros
                </div>
            </div>

            {/* Modal: Stock total y sincronización */}
            {stockTotalResult && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
                    onClick={(e) => {
                        if (e.target === e.currentTarget && !syncLoading) cerrarModalStock();
                    }}
                >
                    <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                        {/* Encabezado */}
                        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                            <div className="min-w-0">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    Stock total y sincronización
                                </p>
                                <h2 className="mt-1 truncate text-lg font-semibold text-slate-900 dark:text-slate-100">
                                    {stockTotalResult.prestable_nombre}
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={cerrarModalStock}
                                disabled={syncLoading}
                                className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                                aria-label="Cerrar"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="space-y-4 px-5 py-4">
                            {syncError && (
                                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-900/20 dark:text-red-300">
                                    ⚠️ {syncError}
                                </div>
                            )}

                            {syncResult ? (
                                /* RESULTADO DE LA SINCRONIZACIÓN */
                                <>
                                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-900/20 dark:text-emerald-300">
                                        ✅ {syncResult.mensaje}
                                    </div>
                                    <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                                        <table className="w-full text-xs tabular-nums">
                                            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                                                <tr>
                                                    <th className="px-3 py-2 text-left font-medium">Prestable</th>
                                                    <th className="px-3 py-2 text-right font-medium">Disponible</th>
                                                    <th className="px-3 py-2 text-right font-medium">Registros</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                <tr>
                                                    <td className="px-3 py-2">
                                                        <span className="font-medium text-slate-900 dark:text-slate-100">📦 {syncResult.canastilla.prestable_nombre}</span>
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-semibold text-emerald-700 dark:text-emerald-300">
                                                        {syncResult.canastilla.cantidad_total_stock.toLocaleString()}
                                                    </td>
                                                    <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-400">
                                                        {syncResult.canastilla.registros_actualizados}
                                                    </td>
                                                </tr>
                                                {syncResult.embase && (
                                                    <tr>
                                                        <td className="px-3 py-2">
                                                            <span className="font-medium text-slate-900 dark:text-slate-100">🔖 {syncResult.embase.prestable_nombre}</span>
                                                            <div className="font-mono text-[10px] text-slate-500">Fórmula: {syncResult.embase.formula}</div>
                                                        </td>
                                                        <td className="px-3 py-2 text-right font-semibold text-emerald-700 dark:text-emerald-300">
                                                            {syncResult.embase.cantidad_total_stock.toLocaleString()}
                                                        </td>
                                                        <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-400">
                                                            {syncResult.embase.registros_actualizados}
                                                        </td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            ) : (
                                /* COMPARACIÓN ANTES DE SINCRONIZAR */
                                <>
                                    {(() => {
                                        const actual = disponibleActual(stockTotalResult.prestable_id);
                                        const fuente = stockTotalResult.cantidad_total_stock;
                                        const diferencia = fuente - actual;
                                        return (
                                            <>
                                                <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
                                                    <div className="bg-white p-4 dark:bg-slate-900">
                                                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">En productos</p>
                                                        <p className="mt-1 text-2xl font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                                                            {fuente.toLocaleString()}
                                                        </p>
                                                        <p className="mt-1 text-[10px] text-slate-500">Suma de stock de productos asociados</p>
                                                    </div>
                                                    <div className="bg-white p-4 dark:bg-slate-900">
                                                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Disponible actual</p>
                                                        <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                                            {actual.toLocaleString()}
                                                        </p>
                                                        <p className="mt-1 text-[10px] text-slate-500">En {registrosDe(stockTotalResult.prestable_id)} registro(s)</p>
                                                    </div>
                                                    <div className="bg-white p-4 dark:bg-slate-900">
                                                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Diferencia</p>
                                                        <p
                                                            className={`mt-1 text-2xl font-semibold tabular-nums ${
                                                                diferencia === 0
                                                                    ? 'text-emerald-700 dark:text-emerald-300'
                                                                    : 'text-amber-700 dark:text-amber-300'
                                                            }`}
                                                        >
                                                            {diferencia > 0 ? '+' : ''}
                                                            {diferencia.toLocaleString()}
                                                        </p>
                                                        <p className="mt-1 text-[10px] text-slate-500">
                                                            {diferencia === 0 ? 'Ya está sincronizado' : 'Se ajustará al stock de productos'}
                                                        </p>
                                                    </div>
                                                </div>

                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    Al sincronizar se reemplaza la cantidad disponible en todos los almacenes de este prestable. Si es una
                                                    canastilla, su embase asociado se recalcula con la capacidad.
                                                </p>

                                                {confirmandoSync && (
                                                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-900/20 dark:text-amber-300">
                                                        ¿Confirmas la sincronización? Esta acción modifica el disponible de {registrosDe(stockTotalResult.prestable_id)}{' '}
                                                        registro(s).
                                                    </div>
                                                )}
                                            </>
                                        );
                                    })()}
                                </>
                            )}
                        </div>

                        {/* Pie con acciones */}
                        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                            {syncResult ? (
                                <Button onClick={cerrarModalStock}>Cerrar y actualizar tabla</Button>
                            ) : confirmandoSync ? (
                                <>
                                    <Button variant="outline" onClick={() => setConfirmandoSync(false)} disabled={syncLoading}>
                                        Volver
                                    </Button>
                                    <Button
                                        onClick={() => handleSincronizarStockDisponible(stockTotalResult.prestable_id)}
                                        disabled={syncLoading}
                                        className="bg-amber-600 text-white hover:bg-amber-700"
                                    >
                                        {syncLoading ? 'Sincronizando…' : 'Confirmar y sincronizar'}
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <Button variant="outline" onClick={cerrarModalStock}>
                                        Cancelar
                                    </Button>
                                    <Button
                                        onClick={() => setConfirmandoSync(true)}
                                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                                    >
                                        Sincronizar stock
                                    </Button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
