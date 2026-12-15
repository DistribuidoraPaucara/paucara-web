import AppLayout from '@/layouts/app-layout';
import { ImprimirProformasButton } from '@/presentation/components/impresion/ImprimirProformasButton';
import { OutputSelectionModal } from '@/presentation/components/impresion/OutputSelectionModal';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { Button } from '@/presentation/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/presentation/components/ui/dropdown-menu';
import { Input } from '@/presentation/components/ui/input';
import SearchSelect from '@/presentation/components/ui/search-select';
import { Head, Link, router } from '@inertiajs/react';
import {
    BarChart3,
    CheckCircle,
    ChevronDown,
    Copy,
    Eye,
    FileText,
    MoreVertical,
    PencilIcon,
    Plus,
    Printer,
    RotateCcw,
    Search,
    SlidersHorizontal,
    X,
    XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'react-toastify';

// DOMAIN LAYER: Importar tipos desde domain
import type { Proforma } from '@/domain/entities/proformas';
import type { Id, Pagination } from '@/domain/entities/shared';

// APPLICATION LAYER: Hooks para estados centralizados
import { useEstadosProformas } from '@/application/hooks';

// PRESENTATION LAYER: Componentes reutilizables
import { ProformaEstadoBadge } from '@/presentation/components/proforma/ProformaEstadoBadge';

interface Props {
    proformas: Pagination<Proforma>;
    usuarios?: any[];
    clientes?: any[];
    solo_hoy?: boolean;
}

export default function ProformasIndex({ proformas, usuarios = [], clientes = [], solo_hoy = false }: Props) {
    const { estados: estadosAPI, isLoading: estadosLoading } = useEstadosProformas();

    // ✅ NUEVO: Leer parámetros de URL
    const getQueryParam = (param: string, defaultValue: string = ''): string => {
        if (typeof window === 'undefined') return defaultValue;
        const params = new URLSearchParams(window.location.search);
        return params.get(param) || defaultValue;
    };

    // ✅ FUNCIONES PARA FECHAS RÁPIDAS
    // Fecha local (YYYY-MM-DD) a N días de hoy. toISOString() usa UTC: en Bolivia, desde las 20:00 daría el día siguiente
    const fechaLocal = (dias: number) => {
        const d = new Date();
        d.setDate(d.getDate() + dias);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const getHoyFormato = () => fechaLocal(0);
    const getAyerFormato = () => fechaLocal(-1);
    const getMananaFormato = () => fechaLocal(1);

    // ✅ FUNCIONES PARA FILTROS RÁPIDOS DE FECHA (Created)
    const filtrarPorAyer = () => {
        setFechaDesde(getAyerFormato());
        setFechaHasta(getAyerFormato());
        setFechaEntregaSolicitada(getAyerFormato());
        handleSearch(searchTerm, filtroEstado, filtroCliente, filtroUsuario, getAyerFormato(), getAyerFormato());
    };

    const filtrarPorHoy = () => {
        setFechaDesde(getHoyFormato());
        setFechaHasta(getHoyFormato());
        setFechaEntregaSolicitada(getHoyFormato());
        handleSearch(searchTerm, filtroEstado, filtroCliente, filtroUsuario, getHoyFormato(), getHoyFormato());
    };

    const filtrarPorManana = () => {
        setFechaDesde(getMananaFormato());
        setFechaHasta(getMananaFormato());
        setFechaEntregaSolicitada(getMananaFormato());
        handleSearch(searchTerm, filtroEstado, filtroCliente, filtroUsuario, getMananaFormato(), getMananaFormato());
    };

    // ✅ FUNCIONES PARA FILTROS RÁPIDOS DE FECHA DE ENTREGA SOLICITADA
    const filtrarEntregaPorAyer = () => {
        setFechaEntregaDesde(getAyerFormato());
        setFechaEntregaHasta(getAyerFormato());
        handleSearch(
            searchTerm,
            filtroEstado,
            filtroCliente,
            filtroUsuario,
            fechaDesde,
            fechaHasta,
            totalMin,
            totalMax,
            filtroVencidas,
            soloConvertidas,
            fechaVentaDesde,
            fechaVentaHasta,
            undefined,
            getAyerFormato(),
            getAyerFormato(),
        );
    };

    const filtrarEntregaPorHoy = () => {
        setFechaEntregaDesde(getHoyFormato());
        setFechaEntregaHasta(getHoyFormato());
        handleSearch(
            searchTerm,
            filtroEstado,
            filtroCliente,
            filtroUsuario,
            fechaDesde,
            fechaHasta,
            totalMin,
            totalMax,
            filtroVencidas,
            soloConvertidas,
            fechaVentaDesde,
            fechaVentaHasta,
            undefined,
            getHoyFormato(),
            getHoyFormato(),
        );
    };

    const filtrarEntregaPorManana = () => {
        setFechaEntregaDesde(getMananaFormato());
        setFechaEntregaHasta(getMananaFormato());
        handleSearch(
            searchTerm,
            filtroEstado,
            filtroCliente,
            filtroUsuario,
            fechaDesde,
            fechaHasta,
            totalMin,
            totalMax,
            filtroVencidas,
            soloConvertidas,
            fechaVentaDesde,
            fechaVentaHasta,
            undefined,
            getMananaFormato(),
            getMananaFormato(),
        );
    };

    // ✅ FUNCIONES PARA FILTROS RÁPIDOS DE FECHA DE VENCIMIENTO
    const filtrarVencimientoPorAyer = () => {
        setFechaVencimientoDesde(getAyerFormato());
        setFechaVencimientoHasta(getAyerFormato());
        handleSearch(
            searchTerm,
            filtroEstado,
            filtroCliente,
            filtroUsuario,
            fechaDesde,
            fechaHasta,
            totalMin,
            totalMax,
            filtroVencidas,
            soloConvertidas,
            fechaVentaDesde,
            fechaVentaHasta,
            undefined,
            fechaEntregaDesde,
            fechaEntregaHasta,
            getAyerFormato(),
            getAyerFormato(),
        );
    };

    const filtrarVencimientoPorHoy = () => {
        setFechaVencimientoDesde(getHoyFormato());
        setFechaVencimientoHasta(getHoyFormato());
        handleSearch(
            searchTerm,
            filtroEstado,
            filtroCliente,
            filtroUsuario,
            fechaDesde,
            fechaHasta,
            totalMin,
            totalMax,
            filtroVencidas,
            soloConvertidas,
            fechaVentaDesde,
            fechaVentaHasta,
            undefined,
            fechaEntregaDesde,
            fechaEntregaHasta,
            getHoyFormato(),
            getHoyFormato(),
        );
    };

    const filtrarVencimientoPorManana = () => {
        setFechaVencimientoDesde(getMananaFormato());
        setFechaVencimientoHasta(getMananaFormato());
        handleSearch(
            searchTerm,
            filtroEstado,
            filtroCliente,
            filtroUsuario,
            fechaDesde,
            fechaHasta,
            totalMin,
            totalMax,
            filtroVencidas,
            soloConvertidas,
            fechaVentaDesde,
            fechaVentaHasta,
            undefined,
            fechaEntregaDesde,
            fechaEntregaHasta,
            getMananaFormato(),
            getMananaFormato(),
        );
    };

    // ✅ NUEVO 2026-02-21: Estados expandidos para filtrado mejorado (inicializar desde URL)
    // Anular proforma: confirmación con motivo (y opción de abrir la copia para rehacerla)
    const [anularState, setAnularState] = useState<{ proforma: Proforma; duplicarDespues: boolean } | null>(null);
    const [motivoAnulacion, setMotivoAnulacion] = useState('');
    const [anulando, setAnulando] = useState(false);
    const [showFilters, setShowFilters] = useState(false);
    const [searchTerm, setSearchTerm] = useState(getQueryParam('search', ''));
    const [filtroEstado, setFiltroEstado] = useState<string>(getQueryParam('estado', 'TODOS'));
    const [filtroCliente, setFiltroCliente] = useState<string>(getQueryParam('cliente_id', 'TODOS'));
    const [filtroUsuario, setFiltroUsuario] = useState<string>(getQueryParam('usuario_creador_id', 'TODOS'));
    const [fechaDesde, setFechaDesde] = useState<string>(getQueryParam('fecha_desde', ''));
    const [fechaHasta, setFechaHasta] = useState<string>(getQueryParam('fecha_hasta', ''));
    const [totalMin, setTotalMin] = useState<string>(getQueryParam('total_min', ''));
    const [totalMax, setTotalMax] = useState<string>(getQueryParam('total_max', ''));
    const [filtroVencidas, setFiltroVencidas] = useState<string>(getQueryParam('filtro_vencidas', 'TODAS'));
    // ✅ NUEVO: Filtro para proformas convertidas a ventas
    const [soloConvertidas, setSoloConvertidas] = useState<boolean>(getQueryParam('solo_convertidas') === 'true');
    const [fechaVentaDesde, setFechaVentaDesde] = useState<string>(getQueryParam('fecha_venta_desde', ''));
    const [fechaVentaHasta, setFechaVentaHasta] = useState<string>(getQueryParam('fecha_venta_hasta', ''));
    // ✅ NUEVO: Filtros para fecha de entrega solicitada
    const [fechaEntregaSolicitada, setFechaEntregaSolicitada] = useState<string>(getQueryParam('fecha_entrega_solicitada', ''));
    const [fechaEntregaDesde, setFechaEntregaDesde] = useState<string>(getQueryParam('fecha_entrega_solicitada_desde', ''));
    const [fechaEntregaHasta, setFechaEntregaHasta] = useState<string>(getQueryParam('fecha_entrega_solicitada_hasta', ''));
    // ✅ NUEVO: Filtros para fecha de vencimiento
    const [fechaVencimientoDesde, setFechaVencimientoDesde] = useState<string>(getQueryParam('fecha_vencimiento_desde', ''));
    const [fechaVencimientoHasta, setFechaVencimientoHasta] = useState<string>(getQueryParam('fecha_vencimiento_hasta', ''));

    const [isLoading, setIsLoading] = useState(false);
    const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
    const [selectedProformaForPrint, setSelectedProformaForPrint] = useState<Proforma | null>(null);

    // ✅ ACTUALIZADO 2026-02-21: Usar datos fijos del servidor en lugar de búsquedas dinámicas
    const [usuariosOptions, setUsuariosOptions] = useState<any[]>([
        { value: 'TODOS', label: 'Todos los usuarios' },
        ...(usuarios || []).map((usuario) => ({
            value: usuario.id.toString(),
            label: usuario.name || 'Sin nombre',
            description: usuario.email || '',
        })),
    ]);

    // Generar opciones de estado desde el API
    const estadoOptions = useMemo(() => {
        return estadosAPI.map((estado) => ({
            value: estado.codigo,
            label: estado.nombre,
        }));
    }, [estadosAPI]);

    // ✅ SIMPLIFICADO 2026-02-21: Backend ya filtra los datos
    // Los datos de proformas.data ya vienen filtrados desde el servidor basándose en los parámetros URL
    const filteredProformas = useMemo(() => {
        return proformas.data;
    }, [proformas.data]);

    // ✅ NUEVO 2026-02-21: Verificar si hay filtros activos
    const hasActiveFilters = useMemo(() => {
        return (
            searchTerm !== '' ||
            filtroEstado !== 'TODOS' ||
            filtroCliente !== 'TODOS' ||
            filtroUsuario !== 'TODOS' ||
            fechaDesde !== '' ||
            fechaHasta !== '' ||
            totalMin !== '' ||
            totalMax !== '' ||
            filtroVencidas !== 'TODAS' || // ✅ NUEVO: Incluir filtro de vencidas
            soloConvertidas || // ✅ NUEVO: Incluir filtro de convertidas
            fechaVentaDesde !== '' ||
            fechaVentaHasta !== '' ||
            fechaEntregaSolicitada !== '' || // ✅ NUEVO: Incluir filtro de entrega solicitada
            fechaEntregaDesde !== '' || // ✅ NUEVO: Incluir filtro de entrega desde
            fechaEntregaHasta !== '' || // ✅ NUEVO: Incluir filtro de entrega hasta
            fechaVencimientoDesde !== '' || // ✅ NUEVO: Incluir filtro de vencimiento desde
            fechaVencimientoHasta !== '' // ✅ NUEVO: Incluir filtro de vencimiento hasta
        );
    }, [
        searchTerm,
        filtroEstado,
        filtroCliente,
        filtroUsuario,
        fechaDesde,
        fechaHasta,
        totalMin,
        totalMax,
        filtroVencidas,
        soloConvertidas,
        fechaVentaDesde,
        fechaVentaHasta,
        fechaEntregaSolicitada,
        fechaEntregaDesde,
        fechaEntregaHasta,
        fechaVencimientoDesde,
        fechaVencimientoHasta,
    ]);

    // ✅ ACTUALIZADO 2026-02-21: Limpiar filtros y navegar al servidor
    const limpiarFiltros = () => {
        setSearchTerm('');
        setFiltroEstado('TODOS');
        setFiltroCliente('TODOS');
        setFiltroUsuario('TODOS');
        setFechaDesde('');
        setFechaHasta('');
        setTotalMin('');
        setTotalMax('');
        setFiltroVencidas('TODAS');
        // ✅ NUEVO: Limpiar filtros de convertidas
        setSoloConvertidas(false);
        setFechaVentaDesde('');
        setFechaVentaHasta('');
        // ✅ NUEVO: Limpiar fechas de entrega solicitada
        setFechaEntregaSolicitada('');
        setFechaEntregaDesde('');
        setFechaEntregaHasta('');
        // ✅ NUEVO: Limpiar fechas de vencimiento
        setFechaVencimientoDesde('');
        setFechaVencimientoHasta('');
        // Navegar sin parámetros para ver todos los registros
        router.visit('/proformas', { preserveState: true });
    };

    // ✅ ACTUALIZADO 2026-02-21: Búsqueda local de usuarios (datos fijos del servidor)
    const handleSearchUsuarios = (query: string) => {
        if (!query || query.length < 2) {
            setUsuariosOptions([
                { value: 'TODOS', label: 'Todos los usuarios' },
                ...(usuarios || []).map((usuario) => ({
                    value: usuario.id.toString(),
                    label: usuario.name || 'Sin nombre',
                    description: usuario.email || '',
                })),
            ]);
            return;
        }

        const queryLower = query.toLowerCase();
        const filtrados = (usuarios || []).filter(
            (usuario) =>
                (usuario.name && usuario.name.toLowerCase().includes(queryLower)) ||
                (usuario.email && usuario.email.toLowerCase().includes(queryLower)),
        );

        setUsuariosOptions([
            { value: 'TODOS', label: 'Todos los usuarios' },
            ...filtrados.map((usuario) => ({
                value: usuario.id.toString(),
                label: usuario.name || 'Sin nombre',
                description: usuario.email || '',
            })),
        ]);
    };

    // ✅ ACTUALIZADO: Función mejorada que acepta valores de filtros
    const handleSearch = (
        searchValue?: string,
        estadoValue?: string,
        clienteValue?: string,
        usuarioValue?: string,
        fechaDesdeValue?: string,
        fechaHastaValue?: string,
        totalMinValue?: string,
        totalMaxValue?: string,
        filtroVencidasValue?: string,
        soloConvertidosValue?: boolean,
        fechaVentaDesdeValue?: string,
        fechaVentaHastaValue?: string,
        fechaEntregaSolicitadaValue?: string,
        fechaEntregaDesdeValue?: string,
        fechaEntregaHastaValue?: string,
        fechaVencimientoDesdeValue?: string,
        fechaVencimientoHastaValue?: string,
    ) => {
        // Usar los valores proporcionados o los del estado
        const search = searchValue ?? searchTerm;
        const estado = estadoValue ?? filtroEstado;
        const cliente = clienteValue ?? filtroCliente;
        const usuario = usuarioValue ?? filtroUsuario;
        const desde = fechaDesdeValue ?? fechaDesde;
        const hasta = fechaHastaValue ?? fechaHasta;
        const minTotal = totalMinValue ?? totalMin;
        const maxTotal = totalMaxValue ?? totalMax;
        const vencidas = filtroVencidasValue ?? filtroVencidas;
        const convertidos = soloConvertidosValue !== undefined ? soloConvertidosValue : soloConvertidas;
        const desdeVenta = fechaVentaDesdeValue ?? fechaVentaDesde;
        const hastaVenta = fechaVentaHastaValue ?? fechaVentaHasta;
        const entregaSolicitada = fechaEntregaSolicitadaValue ?? fechaEntregaSolicitada;
        const desdeEntrega = fechaEntregaDesdeValue ?? fechaEntregaDesde;
        const hastaEntrega = fechaEntregaHastaValue ?? fechaEntregaHasta;
        const desdeVencimiento = fechaVencimientoDesdeValue ?? fechaVencimientoDesde;
        const hastaVencimiento = fechaVencimientoHastaValue ?? fechaVencimientoHasta;

        const params = new URLSearchParams();
        if (search) params.append('search', search);
        if (estado !== 'TODOS') params.append('estado', estado);
        if (cliente !== 'TODOS') params.append('cliente_id', cliente);
        if (usuario !== 'TODOS') params.append('usuario_creador_id', usuario);
        if (desde) params.append('fecha_desde', desde);
        if (hasta) params.append('fecha_hasta', hasta);
        if (minTotal) params.append('total_min', minTotal);
        if (maxTotal) params.append('total_max', maxTotal);
        if (vencidas !== 'TODAS') params.append('filtro_vencidas', vencidas);
        // ✅ NUEVO: Agregar parámetros de filtro de convertidas
        if (convertidos) params.append('solo_convertidas', 'true');
        if (desdeVenta) params.append('fecha_venta_desde', desdeVenta);
        if (hastaVenta) params.append('fecha_venta_hasta', hastaVenta);
        // ✅ NUEVO: Agregar filtro de fecha de entrega solicitada
        if (entregaSolicitada) params.append('fecha_entrega_solicitada', entregaSolicitada);
        // ✅ NUEVO: Agregar filtros de rango de fecha de entrega solicitada
        if (desdeEntrega) params.append('fecha_entrega_solicitada_desde', desdeEntrega);
        if (hastaEntrega) params.append('fecha_entrega_solicitada_hasta', hastaEntrega);
        // ✅ NUEVO: Agregar filtros de rango de fecha de vencimiento
        if (desdeVencimiento) params.append('fecha_vencimiento_desde', desdeVencimiento);
        if (hastaVencimiento) params.append('fecha_vencimiento_hasta', hastaVencimiento);

        const queryString = params.toString();
        const url = queryString ? `/proformas?${queryString}` : '/proformas';
        router.visit(url, { preserveState: true });
    };

    const handleView = (id: Id) => {
        router.visit(`/proformas/${id}`);
    };

    // Anular: la proforma pasa a RECHAZADA y se liberan sus reservas de stock.
    // Con duplicarDespues se abre la copia para rehacer la proforma.
    const confirmarAnulacion = async () => {
        if (!anularState) return;
        const { proforma, duplicarDespues } = anularState;

        setAnulando(true);
        try {
            const response = await fetch(`/proformas/${proforma.id}/rechazar`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({ motivo: motivoAnulacion || undefined }),
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                toast.error(data.message || 'No se pudo anular la proforma');
                return;
            }

            setAnularState(null);
            setMotivoAnulacion('');

            if (duplicarDespues) {
                toast.success('Proforma anulada. Abriendo copia para rehacerla...');
                router.visit(`/proformas/${proforma.id}/duplicar`);
            } else {
                toast.success('Proforma anulada');
                router.reload();
            }
        } catch (error) {
            console.error('Error al anular proforma:', error);
            toast.error('Error al anular la proforma');
        } finally {
            setAnulando(false);
        }
    };

    const handleAction = (action: string, id: Id) => {
        setIsLoading(true);
        router.post(
            `/proformas/${id}/${action}`,
            {},
            {
                onFinish: () => setIsLoading(false),
            },
        );
    };

    /* ---------------------------------------------------------------- */
    /* Presentación                                                      */
    /* ---------------------------------------------------------------- */

    const buscarConEstado = (estado: string) => {
        setFiltroEstado(estado);
        handleSearch(
            searchTerm,
            estado,
            filtroCliente,
            filtroUsuario,
            fechaDesde,
            fechaHasta,
            totalMin,
            totalMax,
            filtroVencidas,
            soloConvertidas,
            fechaVentaDesde,
            fechaVentaHasta,
            fechaEntregaSolicitada,
            fechaEntregaDesde,
            fechaEntregaHasta,
            fechaVencimientoDesde,
            fechaVencimientoHasta,
        );
    };

    const buscar = () => buscarConEstado(filtroEstado);

    const filtrosActivos = [
        searchTerm !== '',
        filtroEstado !== 'TODOS',
        filtroCliente !== 'TODOS',
        filtroUsuario !== 'TODOS',
        fechaDesde !== '' || fechaHasta !== '',
        totalMin !== '' || totalMax !== '',
        filtroVencidas !== 'TODAS',
        soloConvertidas,
        fechaEntregaDesde !== '' || fechaEntregaHasta !== '' || fechaEntregaSolicitada !== '',
        fechaVencimientoDesde !== '' || fechaVencimientoHasta !== '',
    ].filter(Boolean).length;

    /** Fecha local sin desfase UTC para valores 'YYYY-MM-DD'. */
    const aFecha = (valor?: string | null) => {
        if (!valor) return null;
        const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : null;
        if (soloFecha) {
            const [y, m, d] = soloFecha.split('-').map(Number);
            return new Date(y, m - 1, d);
        }
        const f = new Date(valor);
        return Number.isNaN(f.getTime()) ? null : f;
    };
    const fmtDia = (valor?: string | null) => aFecha(valor)?.toLocaleDateString('es-BO', { day: '2-digit', month: 'short' }) ?? null;
    const fmtHora = (valor?: string | null) => aFecha(valor)?.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' }) ?? null;
    const fmtBs = (v: number | string) => Number(v || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const diasPara = (valor?: string | null) => {
        const f = aFecha(valor?.slice(0, 10));
        return f ? Math.round((f.getTime() - hoy.getTime()) / 86_400_000) : null;
    };

    const clienteFiltrado =
        filtroCliente !== 'TODOS' ? ((clientes || []).find((c) => String(c.id) === filtroCliente)?.nombre ?? `#${filtroCliente}`) : null;

    const quitarFiltroCliente = () => {
        setFiltroCliente('TODOS');
        handleSearch(searchTerm, filtroEstado, 'TODOS');
    };

    const montoPagina = filteredProformas.reduce((s, p) => s + Number(p.total || 0), 0);

    const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
    const LABEL = 'mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
    const BTN =
        'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-300';
    const BTN_PRI =
        'inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 px-3 text-xs font-medium text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-700 hover:to-indigo-700 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400';
    const TONO_PILL = {
        rojo: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
        ambar: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
        cielo: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
        gris: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
    } as const;
    const ESTADO_DOT: Record<string, string> = {
        BORRADOR: 'bg-slate-400',
        PENDIENTE: 'bg-amber-500',
        APROBADA: 'bg-emerald-500',
        RECHAZADA: 'bg-rose-500',
        CONVERTIDA: 'bg-sky-500',
        VENCIDA: 'bg-orange-500',
    };
    const ESTADO_CHIP_ACTIVO: Record<string, string> = {
        BORRADOR: 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-900',
        PENDIENTE: 'bg-amber-500 text-white dark:bg-amber-500 dark:text-white',
        APROBADA: 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-white',
        RECHAZADA: 'bg-rose-600 text-white dark:bg-rose-500 dark:text-white',
        CONVERTIDA: 'bg-sky-600 text-white dark:bg-sky-500 dark:text-white',
        VENCIDA: 'bg-orange-500 text-white dark:bg-orange-500 dark:text-white',
    };
    const ESTADO_ROW_ACCENT: Record<string, string> = {
        BORRADOR: 'border-l-slate-300 dark:border-l-slate-600',
        PENDIENTE: 'border-l-amber-400 dark:border-l-amber-500',
        APROBADA: 'border-l-emerald-500 dark:border-l-emerald-500',
        RECHAZADA: 'border-l-rose-400 dark:border-l-rose-500',
        CONVERTIDA: 'border-l-sky-500 dark:border-l-sky-500',
        VENCIDA: 'border-l-orange-400 dark:border-l-orange-500',
    };
    const chip = (activo: boolean, estado?: string) =>
        `inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition ${
            activo
                ? estado && ESTADO_CHIP_ACTIVO[estado]
                    ? ESTADO_CHIP_ACTIVO[estado]
                    : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 dark:from-blue-500 dark:to-indigo-500'
                : 'text-slate-600 hover:bg-blue-50/60 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300'
        }`;

    /** Grupo de botones Ayer / Hoy / Mañana. */
    const rapidasFecha = (valor: string, acciones: [() => void, () => void, () => void]) => (
        <div className="inline-flex h-8 items-center gap-0.5 rounded-md border border-slate-200 bg-blue-50/50 p-0.5 dark:border-slate-700 dark:bg-slate-900">
            {(
                [
                    ['Ayer', getAyerFormato(), acciones[0]],
                    ['Hoy', getHoyFormato(), acciones[1]],
                    ['Mañana', getMananaFormato(), acciones[2]],
                ] as const
            ).map(([label, fecha, accion]) => (
                <button
                    key={label}
                    type="button"
                    onClick={accion}
                    className={`h-full rounded px-2.5 text-xs font-medium transition ${
                        valor === fecha
                            ? 'bg-white text-blue-700 shadow-sm ring-1 ring-blue-200 dark:bg-slate-800 dark:text-blue-300 dark:ring-blue-500/30'
                            : 'text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300'
                    }`}
                >
                    {label}
                </button>
            ))}
        </div>
    );

    return (
        <AppLayout>
            <Head title="Proformas" />

            {/* Confirmar anulación de proforma (se liberan las reservas de stock) */}
            <AlertDialog
                open={anularState !== null}
                onOpenChange={(open) => {
                    if (!open && !anulando) {
                        setAnularState(null);
                        setMotivoAnulacion('');
                    }
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{anularState?.duplicarDespues ? 'Anular y duplicar proforma' : 'Anular proforma'}</AlertDialogTitle>
                        <AlertDialogDescription>
                            ¿Anular la proforma <strong>{anularState?.proforma.numero}</strong>? Se liberarán sus reservas de stock.
                            {anularState?.duplicarDespues && (
                                <span className="mt-2 block">
                                    Se abrirá una copia en "Nueva proforma" para que la rehagas con los cambios que necesites.
                                </span>
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <div className="space-y-1.5">
                        <label className={LABEL}>Motivo (opcional)</label>
                        <textarea
                            value={motivoAnulacion}
                            onChange={(e) => setMotivoAnulacion(e.target.value)}
                            disabled={anulando}
                            rows={3}
                            placeholder="Ej: El cliente desistió, error en precios, etc."
                            className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/25"
                        />
                    </div>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={anulando}>Cancelar</AlertDialogCancel>
                        {/* Botón normal (no AlertDialogAction) para que el diálogo siga abierto si el servidor rechaza la anulación */}
                        <Button type="button" onClick={confirmarAnulacion} disabled={anulando} className="bg-rose-600 text-white hover:bg-rose-700">
                            {anulando ? 'Anulando...' : anularState?.duplicarDespues ? 'Anular y duplicar' : 'Anular'}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <div className="flex flex-col gap-4 bg-gradient-to-b from-slate-50 via-white to-sky-50/70 p-4 md:p-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
                {/* ===== Encabezado ===== */}
                <header className="flex flex-wrap items-end justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm ring-1 shadow-blue-600/30 ring-blue-500/20 ring-inset dark:from-blue-500 dark:to-indigo-500">
                            <FileText className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                                Ventas
                            </p>
                            <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">Proformas</h1>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Cotizaciones, aprobaciones y conversión a venta</p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href={(() => {
                                const params = new URLSearchParams();
                                if (fechaVentaDesde) params.append('fecha_desde', fechaVentaDesde);
                                if (fechaVentaHasta) params.append('fecha_hasta', fechaVentaHasta);
                                if (filtroUsuario !== 'TODOS') params.append('usuario_creador_id', filtroUsuario);
                                const queryString = params.toString();
                                return queryString ? `/ventas/reporte-productos-vendidos?${queryString}` : '/ventas/reporte-productos-vendidos';
                            })()}
                            className={BTN}
                        >
                            <BarChart3 className="h-3.5 w-3.5" />
                            Reporte
                        </Link>
                        {filteredProformas.length > 0 && (
                            <ImprimirProformasButton
                                proformas={filteredProformas}
                                filtros={{
                                    searchTerm,
                                    filtroEstado,
                                    filtroCliente,
                                    filtroUsuario,
                                    fechaDesde,
                                    fechaHasta,
                                    totalMin,
                                    totalMax,
                                    filtroVencidas,
                                }}
                            />
                        )}
                        <Link href="/proformas/create" className={BTN_PRI}>
                            <Plus className="h-3.5 w-3.5" />
                            Nueva proforma
                        </Link>
                    </div>
                </header>

                {/* ===== Barra de herramientas ===== */}
                {/* Sin overflow-hidden: los desplegables (SearchSelect) deben poder sobresalir */}
                <section className="relative z-10 rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
                    {/* Fila 1: búsqueda + fechas rápidas + filtros */}
                    <div className="flex flex-wrap items-center gap-2 p-3">
                        <form
                            className="relative min-w-[240px] flex-1"
                            onSubmit={(e) => {
                                e.preventDefault();
                                buscar();
                            }}
                        >
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                                placeholder="Buscar por cliente, NIT, teléfono, folio o ID…  (Enter)"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="h-8 w-full rounded-md border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400/25"
                            />
                        </form>

                        <div className="flex items-center gap-1.5">
                            <span className="hidden text-[11px] text-slate-500 md:inline dark:text-slate-400">Creadas</span>
                            {rapidasFecha(fechaDesde, [filtrarPorAyer, filtrarPorHoy, filtrarPorManana])}
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowFilters(!showFilters)}
                            aria-expanded={showFilters}
                            className={`${BTN} ${showFilters ? 'border-blue-300 bg-blue-50/60 text-blue-700 dark:border-blue-500/40 dark:text-blue-300' : ''}`}
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Filtros
                            {filtrosActivos > 0 && (
                                <span className="rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 px-1.5 text-[10px] font-semibold text-white tabular-nums">
                                    {filtrosActivos}
                                </span>
                            )}
                            <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
                        </button>

                        <button type="button" onClick={buscar} className={BTN_PRI}>
                            <Search className="h-3.5 w-3.5" />
                            Buscar
                        </button>

                        {clienteFiltrado && (
                            <span className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-50/70 pr-1 pl-2.5 text-xs text-blue-700 ring-1 ring-blue-200 ring-inset dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/20">
                                <span className="text-blue-600/80 dark:text-blue-400/80">Cliente:</span>
                                <span className="max-w-[160px] truncate font-medium">{clienteFiltrado}</span>
                                <button
                                    type="button"
                                    onClick={quitarFiltroCliente}
                                    aria-label="Quitar filtro de cliente"
                                    className="inline-flex h-6 w-6 items-center justify-center rounded text-blue-500 hover:bg-blue-100 hover:text-blue-700 dark:hover:bg-blue-500/20 dark:hover:text-blue-200"
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </span>
                        )}

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={limpiarFiltros}
                                className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-900/20"
                            >
                                <X className="h-3.5 w-3.5" />
                                Limpiar
                            </button>
                        )}
                    </div>

                    {/* Fila 2: pestañas de estado */}
                    <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 dark:border-white/[0.07]">
                        <button type="button" onClick={() => buscarConEstado('TODOS')} className={chip(filtroEstado === 'TODOS')}>
                            Todas
                        </button>
                        {estadoOptions.map((o) => (
                            <button
                                key={o.value}
                                type="button"
                                disabled={estadosLoading}
                                onClick={() => buscarConEstado(o.value)}
                                className={chip(filtroEstado === o.value, o.value)}
                            >
                                <span
                                    className={`h-1.5 w-1.5 rounded-full ${filtroEstado === o.value ? 'bg-current opacity-70' : (ESTADO_DOT[o.value] ?? 'bg-slate-400')}`}
                                />
                                {o.label}
                            </button>
                        ))}
                    </div>

                    {/* Panel de filtros avanzados */}
                    {showFilters && (
                        <div className="grid gap-4 rounded-b-xl border-t border-slate-200 bg-blue-50/40 p-4 md:grid-cols-2 xl:grid-cols-4 dark:border-white/[0.07] dark:bg-white/[0.02]">
                            {/* Personas */}
                            <div className="space-y-3">
                                <p className={EYEBROW}>Preventista / creador</p>
                                <SearchSelect
                                    placeholder="Todos los usuarios"
                                    value={filtroUsuario}
                                    onChange={(v) => setFiltroUsuario(String(v))}
                                    onSearch={handleSearchUsuarios}
                                    options={usuariosOptions}
                                    searchPlaceholder="Buscar usuario..."
                                    emptyText="No se encontraron usuarios"
                                    allowClear={true}
                                />
                            </div>

                            {/* Entrega solicitada */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <p className={EYEBROW}>Entrega solicitada</p>
                                    {rapidasFecha(fechaEntregaDesde, [filtrarEntregaPorAyer, filtrarEntregaPorHoy, filtrarEntregaPorManana])}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className={LABEL}>Desde</label>
                                        <Input
                                            type="date"
                                            value={fechaEntregaDesde}
                                            onChange={(e) => setFechaEntregaDesde(e.target.value)}
                                            className="h-8 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className={LABEL}>Hasta</label>
                                        <Input
                                            type="date"
                                            value={fechaEntregaHasta}
                                            onChange={(e) => setFechaEntregaHasta(e.target.value)}
                                            className="h-8 text-xs"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Vencimiento */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <p className={EYEBROW}>Vencimiento</p>
                                    {rapidasFecha(fechaVencimientoDesde, [
                                        filtrarVencimientoPorAyer,
                                        filtrarVencimientoPorHoy,
                                        filtrarVencimientoPorManana,
                                    ])}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className={LABEL}>Desde</label>
                                        <Input
                                            type="date"
                                            value={fechaVencimientoDesde}
                                            onChange={(e) => setFechaVencimientoDesde(e.target.value)}
                                            className="h-8 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className={LABEL}>Hasta</label>
                                        <Input
                                            type="date"
                                            value={fechaVencimientoHasta}
                                            onChange={(e) => setFechaVencimientoHasta(e.target.value)}
                                            className="h-8 text-xs"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Convertidas a venta */}
                            <div className="space-y-3">
                                <label htmlFor="soloConvertidas" className="flex cursor-pointer items-center justify-between gap-2">
                                    <span className={EYEBROW}>Solo convertidas a venta</span>
                                    <input
                                        type="checkbox"
                                        id="soloConvertidas"
                                        checked={soloConvertidas}
                                        onChange={(e) => setSoloConvertidas(e.target.checked)}
                                        className="h-4 w-4 rounded border-slate-300 accent-blue-600 dark:border-slate-600"
                                    />
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className={LABEL}>Venta desde</label>
                                        <Input
                                            type="date"
                                            value={fechaVentaDesde}
                                            onChange={(e) => setFechaVentaDesde(e.target.value)}
                                            disabled={!soloConvertidas}
                                            className="h-8 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className={LABEL}>Venta hasta</label>
                                        <Input
                                            type="date"
                                            value={fechaVentaHasta}
                                            onChange={(e) => setFechaVentaHasta(e.target.value)}
                                            disabled={!soloConvertidas}
                                            className="h-8 text-xs"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 md:col-span-2 xl:col-span-4">
                                <button type="button" onClick={buscar} className={BTN_PRI}>
                                    Aplicar filtros
                                </button>
                            </div>
                        </div>
                    )}
                </section>

                {solo_hoy && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-l-4 border-sky-200 border-l-sky-500 bg-sky-50 px-3 py-2 text-xs text-sky-800 dark:border-sky-900 dark:border-l-sky-500 dark:bg-sky-950/30 dark:text-sky-200">
                        <span>Mostrando solo las proformas creadas hoy. Al buscar o filtrar se consulta todo el historial.</span>
                        <button type="button" className={BTN} onClick={() => router.get('/proformas', { ver_todas: 1 })}>
                            Ver todas
                        </button>
                    </div>
                )}

                {/* ===== Tabla ===== */}
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.07] dark:bg-[#10151c]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-gradient-to-r from-blue-50/60 to-transparent px-4 py-2.5 text-xs tabular-nums dark:border-white/[0.07] dark:from-blue-500/[0.04] dark:to-transparent">
                        <span className="text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-blue-700 dark:text-blue-300">{proformas.total ?? filteredProformas.length}</span>{' '}
                            proforma{(proformas.total ?? filteredProformas.length) !== 1 ? 's' : ''}
                        </span>
                        {filteredProformas.length > 0 && (
                            <span className="text-slate-500 dark:text-slate-400">
                                Monto en esta página:{' '}
                                <span className="font-semibold text-blue-700 dark:text-blue-300">
                                    <span className="mr-0.5 font-normal text-blue-500/70 dark:text-blue-400/70">Bs</span>
                                    {fmtBs(montoPagina)}
                                </span>
                            </span>
                        )}
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-xs tabular-nums">
                            <thead className="bg-blue-50/80 text-[10px] tracking-wider text-slate-500 uppercase dark:bg-[#0e1620] dark:text-slate-400">
                                <tr className="border-b border-slate-200 dark:border-white/[0.07]">
                                    <th className="px-4 py-2 text-left font-medium">Folio</th>
                                    <th className="px-4 py-2 text-left font-medium">Cliente</th>
                                    <th className="px-4 py-2 text-left font-medium">Estado</th>
                                    <th className="px-4 py-2 text-right font-medium">Total</th>
                                    <th className="px-4 py-2 text-left font-medium">Creador</th>
                                    <th className="px-4 py-2 text-left font-medium">Entrega</th>
                                    <th className="px-4 py-2 text-left font-medium">Vence</th>
                                    <th className="px-4 py-2 text-left font-medium">Creada</th>
                                    <th className="px-4 py-2 text-left font-medium">Actualizada</th>
                                    <th className="w-10 px-2 py-2" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                                {filteredProformas.length === 0 ? (
                                    <tr>
                                        <td colSpan={10} className="px-4 py-14 text-center">
                                            <FileText className="mx-auto h-7 w-7 text-blue-500/60 dark:text-blue-400/50" />
                                            <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                                                {hasActiveFilters
                                                    ? 'No se encontraron proformas con estos filtros'
                                                    : solo_hoy
                                                      ? 'No hay proformas creadas hoy'
                                                      : 'No hay proformas registradas'}
                                            </p>
                                            {hasActiveFilters && (
                                                <button
                                                    type="button"
                                                    onClick={limpiarFiltros}
                                                    className="mt-2 text-xs font-medium text-blue-700 underline underline-offset-2 hover:text-blue-800 dark:text-blue-300 dark:hover:text-blue-200"
                                                >
                                                    Limpiar filtros
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredProformas.map((proforma) => {
                                        const abierta = ['PENDIENTE', 'APROBADA'].includes(proforma.estado);
                                        const dVence = diasPara(proforma.fecha_vencimiento);
                                        const vencePill =
                                            !abierta || dVence === null ? null : dVence < 0 ? TONO_PILL.rojo : dVence <= 2 ? TONO_PILL.ambar : null;
                                        const dEntrega = diasPara(proforma.fecha_entrega_solicitada);
                                        const entregaPill =
                                            dEntrega === null
                                                ? null
                                                : dEntrega === 0
                                                  ? TONO_PILL.cielo
                                                  : dEntrega < 0 && abierta
                                                    ? TONO_PILL.rojo
                                                    : dEntrega === 1
                                                      ? TONO_PILL.ambar
                                                      : null;

                                        return (
                                            <tr
                                                key={proforma.id}
                                                className={`group border-l-2 transition-colors hover:bg-blue-50/40 dark:hover:bg-white/[0.03] ${ESTADO_ROW_ACCENT[proforma.estado] ?? 'border-l-slate-200 dark:border-l-slate-700'}`}
                                            >
                                                <td className="px-4 py-2 whitespace-nowrap">
                                                    <Link href={`/proformas/${proforma.id}`} className="block">
                                                        <span className="font-mono text-[11px] font-medium text-blue-700 group-hover:underline dark:text-blue-300">
                                                            {proforma.numero || `#${proforma.id}`}
                                                        </span>
                                                        <span className="block text-[10px] text-slate-400 dark:text-slate-500">#{proforma.id}</span>
                                                    </Link>
                                                </td>
                                                <td className="max-w-[240px] px-4 py-2">
                                                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                                                        {proforma.cliente?.nombre ?? '—'}
                                                    </p>
                                                </td>
                                                <td className="px-4 py-2 whitespace-nowrap">
                                                    <ProformaEstadoBadge estado={proforma.estado} />
                                                </td>
                                                <td className="px-4 py-2 text-right font-semibold whitespace-nowrap text-slate-900 dark:text-slate-100">
                                                    <span className="mr-1 text-[10px] font-normal text-slate-400">Bs</span>
                                                    {fmtBs(proforma.total)}
                                                </td>
                                                <td className="max-w-[160px] truncate px-4 py-2 text-slate-600 dark:text-slate-400">
                                                    {(proforma.usuario_creador as any)?.name || <span className="text-slate-400">Sin asignar</span>}
                                                </td>
                                                <td className="px-4 py-2 whitespace-nowrap">
                                                    {fmtDia(proforma.fecha_entrega_solicitada?.slice(0, 10)) ? (
                                                        <span
                                                            className={
                                                                entregaPill
                                                                    ? `inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${entregaPill}`
                                                                    : 'text-slate-700 dark:text-slate-300'
                                                            }
                                                        >
                                                            {dEntrega === 0
                                                                ? 'Hoy'
                                                                : dEntrega === 1
                                                                  ? 'Mañana'
                                                                  : fmtDia(proforma.fecha_entrega_solicitada?.slice(0, 10))}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-300 dark:text-slate-600">—</span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2 whitespace-nowrap">
                                                    {dVence !== null && fmtDia(proforma.fecha_vencimiento?.slice(0, 10)) ? (
                                                        <span
                                                            className={
                                                                vencePill
                                                                    ? `inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${vencePill}`
                                                                    : 'text-slate-700 dark:text-slate-300'
                                                            }
                                                        >
                                                            {fmtDia(proforma.fecha_vencimiento?.slice(0, 10))}
                                                            {abierta && dVence < 0 && (
                                                                <span className="text-[10px] opacity-80">({Math.abs(dVence)}d)</span>
                                                            )}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-300 dark:text-slate-600">—</span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2 whitespace-nowrap text-slate-700 dark:text-slate-300">
                                                    {fmtDia(proforma.created_at)}
                                                    <span className="ml-1 text-[10px] text-slate-400">{fmtHora(proforma.created_at)}</span>
                                                </td>
                                                <td className="px-4 py-2 whitespace-nowrap text-slate-500 dark:text-slate-400">
                                                    {fmtDia(proforma.updated_at)}
                                                    <span className="ml-1 text-[10px] text-slate-400">{fmtHora(proforma.updated_at)}</span>
                                                </td>
                                                <td className="px-2 py-2 text-right">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <button
                                                                type="button"
                                                                aria-label={`Acciones de ${proforma.numero}`}
                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                                                            >
                                                                <MoreVertical className="h-4 w-4" />
                                                            </button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end" className="w-48">
                                                            <DropdownMenuItem onClick={() => handleView(proforma.id)}>
                                                                <Eye className="mr-2 h-4 w-4" />
                                                                <span>Ver detalles</span>
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem
                                                                onClick={() => {
                                                                    setSelectedProformaForPrint(proforma);
                                                                    setShowPrintModal(true);
                                                                }}
                                                            >
                                                                <Printer className="mr-2 h-4 w-4" />
                                                                <span>Imprimir</span>
                                                            </DropdownMenuItem>

                                                            {['PENDIENTE', 'BORRADOR'].includes(proforma.estado) && (
                                                                <DropdownMenuItem asChild>
                                                                    <Link href={`/proformas/${proforma.id}/edit`}>
                                                                        <PencilIcon className="mr-2 h-4 w-4" />
                                                                        <span>Editar</span>
                                                                    </Link>
                                                                </DropdownMenuItem>
                                                            )}

                                                            {proforma.estado === 'PENDIENTE' && (
                                                                <>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem
                                                                        onClick={() => handleAction('aprobar', proforma.id)}
                                                                        disabled={isLoading}
                                                                        className="text-emerald-600"
                                                                    >
                                                                        <CheckCircle className="mr-2 h-4 w-4" />
                                                                        <span>Aprobar</span>
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}

                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem asChild>
                                                                <Link href={`/proformas/${proforma.id}/duplicar`}>
                                                                    <Copy className="mr-2 h-4 w-4" />
                                                                    <span>Duplicar</span>
                                                                </Link>
                                                            </DropdownMenuItem>

                                                            {abierta && (
                                                                <>
                                                                    <DropdownMenuItem
                                                                        onClick={() => setAnularState({ proforma, duplicarDespues: false })}
                                                                        disabled={isLoading || anulando}
                                                                        className="text-rose-600"
                                                                    >
                                                                        <XCircle className="mr-2 h-4 w-4" />
                                                                        <span>Anular</span>
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem
                                                                        onClick={() => setAnularState({ proforma, duplicarDespues: true })}
                                                                        disabled={isLoading || anulando}
                                                                        className="text-amber-600"
                                                                    >
                                                                        <RotateCcw className="mr-2 h-4 w-4" />
                                                                        <span>Anular y duplicar</span>
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Paginación */}
                    {proformas.last_page > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-2.5 dark:border-white/[0.07]">
                            <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                {proformas.from}–{proformas.to} de {proformas.total}
                            </span>
                            <div className="flex items-center gap-1">
                                {proformas.links?.map((link, index) => (
                                    <button
                                        key={index}
                                        type="button"
                                        onClick={() => link.url && router.visit(link.url)}
                                        disabled={!link.url}
                                        className={`inline-flex h-7 min-w-7 items-center justify-center rounded-md px-2 text-xs tabular-nums transition disabled:opacity-40 ${
                                            link.active
                                                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 font-semibold text-white shadow-sm shadow-blue-600/25 dark:from-blue-500 dark:to-indigo-500'
                                                : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300'
                                        }`}
                                        dangerouslySetInnerHTML={{ __html: link.label }}
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                </section>

                {showPrintModal && selectedProformaForPrint && (
                    <OutputSelectionModal
                        isOpen={showPrintModal}
                        onClose={() => {
                            setShowPrintModal(false);
                            setSelectedProformaForPrint(null);
                        }}
                        tipoDocumento="proforma"
                        documentoId={selectedProformaForPrint.id}
                        documentoInfo={{
                            numero: selectedProformaForPrint.numero,
                            fecha: selectedProformaForPrint.created_at,
                            monto: selectedProformaForPrint.total,
                        }}
                    />
                )}
            </div>
        </AppLayout>
    );
}
