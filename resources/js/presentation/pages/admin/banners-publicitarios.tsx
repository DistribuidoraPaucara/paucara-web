/**
 * Página de Banners Publicitarios
 * Vista administrativa para gestionar banners publicitarios
 */

import AppLayout from '@/layouts/app-layout';
import { ProductoPromocionInput } from '@/presentation/components/notificaciones/ProductoPromocionInput';
import { Button } from '@/presentation/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/presentation/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/presentation/components/ui/select';
import { type BreadcrumbItem } from '@/types';
import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    Calendar,
    CalendarCheck,
    Check,
    ChevronRight,
    Edit2,
    Eye,
    EyeOff,
    Image as ImageIcon,
    Loader2,
    Megaphone,
    Package,
    Plus,
    RotateCcw,
    Search,
    Trash2,
    Upload,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-toastify';

interface BannerPublicitario {
    id: number;
    titulo: string;
    descripcion: string | null;
    imagen: string;
    nombre_archivo: string;
    url_imagen: string;
    fecha_inicio: string | null;
    fecha_fin: string | null;
    activo: boolean;
    orden: number;
    estado_vigencia: 'vigente' | 'proximo' | 'vencido' | 'inactivo';
    esta_vigente: boolean;
    producto_id: number | null;
    tipo_precio_id: number | null;
    promocion: { producto_id: number; nombre: string; es_combo: boolean; precio: number | null; tipo_precio: string | null } | null;
    created_at: string;
    updated_at: string;
}

interface BannersPageProps {
    banners: {
        data: BannerPublicitario[];
        current_page: number;
        last_page: number;
        total: number;
        per_page: number;
    };
    estadisticas: {
        total: number;
        activos: number;
        inactivos: number;
        vigentes: number;
    };
    filters?: {
        search?: string;
        estado?: string;
        vigencia?: string;
    };
}

export default function BannersPublicitariosPage({ banners, estadisticas, filters = {} }: BannersPageProps) {
    const [busqueda, setBusqueda] = useState(filters.search || '');
    const [estado, setEstado] = useState(filters.estado || '');
    const [vigencia, setVigencia] = useState(filters.vigencia || '');
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [bannerEditar, setBannerEditar] = useState<BannerPublicitario | null>(null);
    const [formData, setFormData] = useState({
        titulo: '',
        descripcion: '',
        imagen: null as File | null,
        fecha_inicio: '',
        fecha_fin: '',
        activo: true,
        orden: 0,
        producto_id: null as number | null,
        tipo_precio_id: null as number | null,
    });
    const [previewImagen, setPreviewImagen] = useState<string | null>(null);
    const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
    const [bannerAEliminar, setBannerAEliminar] = useState<number | null>(null);
    const [guardando, setGuardando] = useState(false);

    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Admin', href: '/admin' },
        { title: 'Banners publicitarios', href: '/admin/banners-publicitarios' },
    ];

    const handleFiltrar = () => {
        const params = new URLSearchParams();
        if (busqueda) params.append('search', busqueda);
        if (estado) params.append('estado', estado);
        if (vigencia) params.append('vigencia', vigencia);

        const url = `/admin/banners-publicitarios${params.toString() ? '?' + params.toString() : ''}`;
        window.location.href = url;
    };

    const handleLimpiarFiltros = () => {
        setBusqueda('');
        setEstado('');
        setVigencia('');
        window.location.href = '/admin/banners-publicitarios';
    };

    const handleAbrirFormulario = (banner?: BannerPublicitario) => {
        if (banner) {
            setBannerEditar(banner);
            setFormData({
                titulo: banner.titulo,
                descripcion: banner.descripcion || '',
                imagen: null,
                fecha_inicio: banner.fecha_inicio ? banner.fecha_inicio.slice(0, 10) : '',
                fecha_fin: banner.fecha_fin ? banner.fecha_fin.slice(0, 10) : '',
                activo: banner.activo,
                orden: banner.orden,
                producto_id: banner.producto_id ?? null,
                tipo_precio_id: banner.tipo_precio_id ?? null,
            });
            setPreviewImagen(banner.url_imagen);
        } else {
            setBannerEditar(null);
            setFormData({
                titulo: '',
                descripcion: '',
                imagen: null,
                fecha_inicio: '',
                fecha_fin: '',
                activo: true,
                orden: 0,
                producto_id: null,
                tipo_precio_id: null,
            });
            setPreviewImagen(null);
        }
        setIsFormOpen(true);
    };

    const handleImagenChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setFormData({ ...formData, imagen: file });
            const reader = new FileReader();
            reader.onload = (event) => {
                setPreviewImagen(event.target?.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleGuardar = async () => {
        if (!formData.titulo.trim()) {
            toast.error('El título es requerido');
            return;
        }
        if (!bannerEditar && !formData.imagen) {
            toast.error('Sube una imagen para el banner');
            return;
        }
        if (formData.fecha_inicio && formData.fecha_fin && formData.fecha_fin < formData.fecha_inicio) {
            toast.error('La fecha de fin no puede ser anterior a la de inicio');
            return;
        }

        setGuardando(true);
        try {
            const formDataMultipart = new FormData();
            formDataMultipart.append('titulo', formData.titulo);
            formDataMultipart.append('descripcion', formData.descripcion);
            if (formData.imagen) {
                formDataMultipart.append('imagen', formData.imagen);
            }
            formDataMultipart.append('fecha_inicio', formData.fecha_inicio);
            formDataMultipart.append('fecha_fin', formData.fecha_fin);
            formDataMultipart.append('activo', formData.activo ? '1' : '0');
            formDataMultipart.append('orden', String(formData.orden));
            // Vacío = sin producto vinculado
            formDataMultipart.append('producto_id', formData.producto_id ? String(formData.producto_id) : '');
            formDataMultipart.append('tipo_precio_id', formData.producto_id && formData.tipo_precio_id ? String(formData.tipo_precio_id) : '');

            if (bannerEditar) {
                const response = await axios.post(`/admin/banners-publicitarios/${bannerEditar.id}`, formDataMultipart, {
                    headers: {
                        'Content-Type': 'multipart/form-data',
                    },
                });

                if (response.data.success) {
                    toast.success(response.data.message || 'Banner actualizado correctamente');
                    setIsFormOpen(false);
                    router.reload();
                } else {
                    toast.error(response.data.message || 'No se pudo actualizar el banner');
                }
            } else {
                const response = await axios.post('/admin/banners-publicitarios', formDataMultipart, {
                    headers: {
                        'Content-Type': 'multipart/form-data',
                    },
                });

                if (response.data.success) {
                    toast.success(response.data.message || 'Banner creado correctamente');
                    setIsFormOpen(false);
                    router.reload();
                } else {
                    toast.error(response.data.message || 'No se pudo crear el banner');
                }
            }
        } catch (error: any) {
            console.error('Error al guardar banner:', error);
            const errorMessage =
                error.response?.data?.message ||
                error.response?.data?.errors?.[Object.keys(error.response?.data?.errors || {})[0]]?.[0] ||
                error.message ||
                'Error desconocido';
            toast.error('Error al guardar: ' + errorMessage);
        } finally {
            setGuardando(false);
        }
    };

    const handleToggleActivo = async (banner: BannerPublicitario) => {
        try {
            const response = await axios.patch(`/admin/banners-publicitarios/${banner.id}/toggle`);

            if (response.data.success) {
                toast.success(response.data.message || 'Estado actualizado');
                router.reload();
            } else {
                toast.error(response.data.message || 'No se pudo cambiar el estado');
            }
        } catch (error: any) {
            console.error('Error al cambiar estado:', error);
            toast.error('Error al cambiar estado: ' + (error.response?.data?.message || error.message));
        }
    };

    const handleEliminar = (bannerId: number) => {
        setBannerAEliminar(bannerId);
        setIsConfirmDeleteOpen(true);
    };

    const handleConfirmarEliminar = async () => {
        if (bannerAEliminar === null) return;

        setGuardando(true);
        try {
            const response = await axios.delete(`/admin/banners-publicitarios/${bannerAEliminar}`);

            if (response.data.success) {
                toast.success(response.data.message || 'Banner eliminado correctamente');
                setIsConfirmDeleteOpen(false);
                setBannerAEliminar(null);
                router.reload();
            } else {
                toast.error(response.data.message || 'No se pudo eliminar el banner');
            }
        } catch (error: any) {
            console.error('Error al eliminar banner:', error);
            toast.error('Error al eliminar: ' + (error.response?.data?.message || error.message));
        } finally {
            setGuardando(false);
        }
    };

    // Fechas "YYYY-MM-DD" (o ISO) sin corrimiento de zona horaria
    const aFecha = (fecha: string) => {
        const [y, m, d] = fecha.slice(0, 10).split('-').map(Number);
        return new Date(y, m - 1, d);
    };
    const formatearFecha = (fecha: string) => aFecha(fecha).toLocaleDateString('es-BO', { day: 'numeric', month: 'short', year: 'numeric' });
    const diasHasta = (fecha: string) => {
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        return Math.round((aFecha(fecha).getTime() - hoy.getTime()) / 86400000);
    };

    const bannersFiltrados = banners.data;
    const hayFiltros = Boolean(busqueda || estado || vigencia);
    const bannerBorrar = banners.data.find((b) => b.id === bannerAEliminar) ?? null;

    const KPIS = [
        {
            label: 'Total',
            valor: estadisticas.total,
            nota: 'banners',
            Icono: ImageIcon,
            acento: '#3b82f6',
            texto: 'text-blue-700 dark:text-blue-300',
            chip: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
        },
        {
            label: 'Activos',
            valor: estadisticas.activos,
            nota: 'visibles en la app',
            Icono: Eye,
            acento: '#10b981',
            texto: 'text-emerald-700 dark:text-emerald-300',
            chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
        },
        {
            label: 'Inactivos',
            valor: estadisticas.inactivos,
            nota: 'ocultos',
            Icono: EyeOff,
            acento: '#94a3b8',
            texto: 'text-slate-600 dark:text-slate-300',
            chip: 'bg-slate-100 text-slate-600 dark:bg-slate-700/50 dark:text-slate-300',
        },
        {
            label: 'Vigentes',
            valor: estadisticas.vigentes,
            nota: 'en fecha hoy',
            Icono: CalendarCheck,
            acento: '#0ea5e9',
            texto: 'text-sky-700 dark:text-sky-300',
            chip: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
        },
    ];

    const INPUT =
        'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-slate-100 dark:focus:border-blue-400';
    const LABEL = 'mb-1 block text-sm font-medium text-slate-900 dark:text-slate-100';
    const NUM = 'font-mono tabular-nums tracking-tight';

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Banners Publicitarios" />

            <div className="space-y-3 p-3">
                {/* Header compacto */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-fuchsia-500 to-violet-600 text-white shadow-sm">
                            <Megaphone className="h-4 w-4" />
                        </span>
                        <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Banners publicitarios</h1>
                        <span className="hidden text-sm text-slate-500 md:inline dark:text-slate-400">
                            · se muestran a los clientes en la app móvil
                        </span>
                    </div>
                    <Button size="sm" onClick={() => handleAbrirFormulario()} className="h-8 gap-1.5 bg-blue-600 text-white hover:bg-blue-700">
                        <Plus className="h-4 w-4" />
                        Nuevo banner
                    </Button>
                </div>

                {/* KPIs: tira bento */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                    {KPIS.map((k) => (
                        <div
                            key={k.label}
                            className="flex items-center gap-3 bg-white px-3 py-2.5 dark:bg-slate-900"
                            style={{ boxShadow: `inset 0 2px 0 0 ${k.acento}` }}
                        >
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${k.chip}`}>
                                <k.Icono className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                                <p className="text-[11px] font-medium tracking-wider text-slate-500 uppercase dark:text-slate-400">{k.label}</p>
                                <p className={`text-lg leading-tight font-semibold ${NUM} ${k.texto}`}>{k.valor}</p>
                                <p className="text-[11px] text-slate-400">{k.nota}</p>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Filtros */}
                <div className="rounded-lg border border-t-2 border-slate-200 border-t-blue-500 bg-white p-3 dark:border-slate-800 dark:border-t-blue-500 dark:bg-slate-900">
                    <div className="grid grid-cols-2 items-end gap-2 md:grid-cols-6">
                        <div className="relative col-span-2 md:col-span-3">
                            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Buscar</label>
                            <Search className="pointer-events-none absolute bottom-2.5 left-2.5 h-4 w-4 text-slate-400" />
                            <input
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleFiltrar()}
                                placeholder="Título o descripción…"
                                className={`${INPUT} pl-8`}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Estado</label>
                            <Select value={estado || 'todos-estado'} onValueChange={(value) => setEstado(value === 'todos-estado' ? '' : value)}>
                                <SelectTrigger className="h-9 text-sm dark:border-white/[0.1] dark:bg-white/[0.03]">
                                    <SelectValue placeholder="Estado" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="todos-estado">Todos</SelectItem>
                                    <SelectItem value="activo">Activo</SelectItem>
                                    <SelectItem value="inactivo">Inactivo</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Vigencia</label>
                            <Select
                                value={vigencia || 'todos-vigencia'}
                                onValueChange={(value) => setVigencia(value === 'todos-vigencia' ? '' : value)}
                            >
                                <SelectTrigger className="h-9 text-sm dark:border-white/[0.1] dark:bg-white/[0.03]">
                                    <SelectValue placeholder="Vigencia" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="todos-vigencia">Todas</SelectItem>
                                    <SelectItem value="vigente">Vigente</SelectItem>
                                    <SelectItem value="proximo">Próximo</SelectItem>
                                    <SelectItem value="vencido">Vencido</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="col-span-2 flex gap-2 md:col-span-1">
                            <Button onClick={handleFiltrar} className="h-9 flex-1 gap-1.5 bg-blue-600 text-white hover:bg-blue-700">
                                <Search className="h-4 w-4" /> Filtrar
                            </Button>
                            <Button
                                variant="outline"
                                onClick={handleLimpiarFiltros}
                                disabled={!hayFiltros}
                                title="Limpiar filtros"
                                className="h-9 w-9 shrink-0 p-0 text-slate-500 hover:text-blue-700"
                            >
                                <RotateCcw className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Lista */}
                <div className="overflow-hidden rounded-lg border border-t-2 border-slate-200 border-t-violet-500 bg-white dark:border-slate-800 dark:border-t-violet-500 dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-blue-100 bg-blue-50/80 px-3 py-2 text-[11px] font-semibold tracking-wider text-blue-900/70 uppercase dark:border-slate-800 dark:bg-[#0e1620] dark:text-slate-400">
                        <span>Banner</span>
                        <span className="tracking-normal normal-case">
                            <span className={`font-semibold text-slate-900 dark:text-white ${NUM}`}>{banners.total}</span> en total
                        </span>
                    </div>
                    {bannersFiltrados.length === 0 ? (
                        <div className="py-12 text-center">
                            <AlertCircle className="mx-auto mb-3 h-10 w-10 text-slate-300" />
                            <p className="text-sm text-slate-500 dark:text-slate-400">No hay banners que coincidan con los filtros</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {bannersFiltrados.map((banner) => {
                                const v = VIGENCIA[banner.estado_vigencia] ?? VIGENCIA.inactivo;
                                const diasFin = banner.fecha_fin ? diasHasta(banner.fecha_fin) : null;
                                const diasInicio = banner.fecha_inicio ? diasHasta(banner.fecha_inicio) : null;
                                const aviso =
                                    banner.estado_vigencia === 'vigente' && diasFin !== null && diasFin <= 7
                                        ? {
                                              texto: diasFin === 0 ? 'Vence hoy' : `Vence en ${diasFin} ${diasFin === 1 ? 'día' : 'días'}`,
                                              clase: 'text-amber-600 dark:text-amber-400',
                                          }
                                        : banner.estado_vigencia === 'proximo' && diasInicio !== null
                                          ? {
                                                texto: `Empieza en ${diasInicio} ${diasInicio === 1 ? 'día' : 'días'}`,
                                                clase: 'text-sky-600 dark:text-sky-400',
                                            }
                                          : banner.estado_vigencia === 'vencido' && diasFin !== null
                                            ? {
                                                  texto: `Venció hace ${-diasFin} ${diasFin === -1 ? 'día' : 'días'}`,
                                                  clase: 'text-rose-600 dark:text-rose-400',
                                              }
                                            : null;
                                return (
                                    <div
                                        key={banner.id}
                                        className={`group flex items-center gap-4 px-3 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/40 ${banner.activo ? '' : 'opacity-60'}`}
                                        style={{ boxShadow: `inset 3px 0 0 0 ${v.franja}` }}
                                    >
                                        {/* Miniatura 16:9 */}
                                        <button
                                            type="button"
                                            onClick={() => handleAbrirFormulario(banner)}
                                            className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
                                            title="Editar banner"
                                        >
                                            <img src={banner.url_imagen} alt={banner.titulo} className="h-full w-full object-cover" />
                                            <span
                                                className={`absolute top-1 left-1 rounded bg-indigo-600/90 px-1.5 text-[10px] font-semibold text-white ${NUM}`}
                                                title="Orden"
                                            >
                                                #{banner.orden}
                                            </span>
                                        </button>

                                        {/* Contenido */}
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="truncate font-semibold text-slate-900 dark:text-white">{banner.titulo}</h3>
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${v.pill}`}
                                                >
                                                    <span className={`h-1.5 w-1.5 rounded-full ${v.punto}`} />
                                                    {v.label}
                                                </span>
                                                {!banner.activo && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-400/30 ring-inset dark:bg-slate-800 dark:text-slate-300">
                                                        <EyeOff className="h-3 w-3" /> Oculto
                                                    </span>
                                                )}
                                            </div>
                                            {banner.descripcion && (
                                                <p className="mt-0.5 line-clamp-1 text-sm text-slate-500 dark:text-slate-400">{banner.descripcion}</p>
                                            )}
                                            {banner.promocion && (
                                                <span className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200 ring-inset dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30">
                                                    <Package className="h-3 w-3 shrink-0" />
                                                    <span className="truncate">
                                                        {banner.promocion.es_combo ? 'Combo: ' : ''}
                                                        {banner.promocion.nombre}
                                                    </span>
                                                    {banner.promocion.precio !== null && (
                                                        <span className={`shrink-0 font-semibold ${NUM}`}>
                                                            · Bs {banner.promocion.precio.toFixed(2)}
                                                        </span>
                                                    )}
                                                </span>
                                            )}
                                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                <span className="inline-flex items-center gap-1">
                                                    <Calendar className="h-3.5 w-3.5 text-violet-500" />
                                                    {banner.fecha_inicio ? formatearFecha(banner.fecha_inicio) : 'Sin inicio'}
                                                    <ChevronRight className="h-3 w-3 text-slate-300" />
                                                    {banner.fecha_fin ? formatearFecha(banner.fecha_fin) : 'Sin fin'}
                                                </span>
                                                {aviso && <span className={`font-medium ${aviso.clase}`}>{aviso.texto}</span>}
                                                <span className="text-slate-400">Creado {formatearFecha(banner.created_at)}</span>
                                            </div>
                                        </div>

                                        {/* Acciones */}
                                        <div className="flex shrink-0 items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => handleToggleActivo(banner)}
                                                title={banner.activo ? 'Ocultar en la app' : 'Mostrar en la app'}
                                                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition ${
                                                    banner.activo
                                                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 ring-inset hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300'
                                                        : 'bg-slate-100 text-slate-600 ring-1 ring-slate-400/30 ring-inset hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                                                }`}
                                            >
                                                {banner.activo ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                                                <span className="hidden sm:inline">{banner.activo ? 'Visible' : 'Oculto'}</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleAbrirFormulario(banner)}
                                                title="Editar"
                                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-blue-600 hover:bg-blue-50 dark:border-slate-700 dark:text-blue-400 dark:hover:bg-blue-500/10"
                                            >
                                                <Edit2 className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleEliminar(banner.id)}
                                                title="Eliminar"
                                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    {banners.last_page > 1 && (
                        <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                            <span>
                                Página <span className={`font-medium text-slate-900 dark:text-white ${NUM}`}>{banners.current_page}</span> de{' '}
                                <span className={NUM}>{banners.last_page}</span>
                            </span>
                            <div className="flex gap-1">
                                {Array.from({ length: banners.last_page }, (_, i) => i + 1).map((n) => (
                                    <button
                                        key={n}
                                        type="button"
                                        onClick={() => router.get('/admin/banners-publicitarios', { ...filters, page: n }, { preserveScroll: true })}
                                        className={`h-7 min-w-7 rounded-md px-2 ${NUM} ${n === banners.current_page ? 'bg-blue-600 font-semibold text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                    >
                                        {n}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Dialog - Crear/Editar Banner (formato cierre de caja) */}
            <Dialog open={isFormOpen} onOpenChange={(o) => !guardando && setIsFormOpen(o)}>
                <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[860px] dark:border-white/[0.07] dark:bg-[#10151c]">
                    <DialogHeader className="border-b border-slate-200 px-6 py-4 text-left dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
                                <Megaphone className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                                <DialogTitle className="text-base font-semibold tracking-tight">
                                    {bannerEditar ? `Editar banner · ${bannerEditar.titulo}` : 'Nuevo banner'}
                                </DialogTitle>
                                <DialogDescription className="mt-0.5 text-xs">
                                    {bannerEditar ? 'Actualiza la imagen, las fechas o la visibilidad' : 'Se mostrará a los clientes en la app móvil'}
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>

                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleGuardar();
                        }}
                        className="flex flex-1 flex-col overflow-hidden"
                    >
                        <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-5">
                            {/* Izquierda: imagen */}
                            <div className="space-y-3 bg-slate-50/70 px-6 py-5 md:col-span-3 dark:bg-white/[0.02]">
                                <p className="text-[11px] font-semibold tracking-wider text-violet-700 uppercase dark:text-violet-400">
                                    Imagen {!bannerEditar && <span className="text-rose-600">*</span>}
                                </p>
                                <label className="group relative flex aspect-video w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-white text-slate-500 transition hover:border-violet-400 hover:text-violet-600 dark:border-white/[0.12] dark:bg-[#10151c]">
                                    {previewImagen ? (
                                        <>
                                            <img src={previewImagen} alt="Vista previa" className="h-full w-full object-cover" />
                                            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-black/55 py-1.5 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                                                <Upload className="h-3.5 w-3.5" /> Cambiar imagen
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <Upload className="mb-1 h-7 w-7" />
                                            <span className="text-sm font-medium">Haz clic para subir una imagen</span>
                                            <span className="text-xs text-slate-400">Formato horizontal (16:9) recomendado</span>
                                        </>
                                    )}
                                    <input type="file" accept="image/*" onChange={handleImagenChange} className="hidden" />
                                </label>
                                {formData.imagen && (
                                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                        {formData.imagen.name} · <span className={NUM}>{(formData.imagen.size / 1024).toFixed(0)} KB</span>
                                    </p>
                                )}
                                {/* Vista previa en la app */}
                                <div className="rounded-xl border border-dashed border-slate-300 px-4 py-2.5 dark:border-white/[0.1]">
                                    <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                        Así lo verá el cliente
                                    </p>
                                    <p className="mt-1 truncate font-semibold text-slate-900 dark:text-slate-100">
                                        {formData.titulo || 'Título del banner'}
                                    </p>
                                    <p className="line-clamp-2 text-sm text-slate-500 dark:text-slate-400">
                                        {formData.descripcion || 'Descripción opcional'}
                                    </p>
                                </div>
                            </div>

                            {/* Derecha: datos */}
                            <div className="flex flex-col gap-4 border-t border-slate-200 px-6 py-5 md:col-span-2 md:border-t-0 md:border-l dark:border-white/[0.07]">
                                <div>
                                    <label className={LABEL}>
                                        Título <span className="text-rose-600">*</span>
                                    </label>
                                    <input
                                        value={formData.titulo}
                                        onChange={(e) => setFormData({ ...formData, titulo: e.target.value })}
                                        placeholder="Ej: Promoción de verano"
                                        autoFocus
                                        className={INPUT}
                                    />
                                </div>
                                <div>
                                    <label className={LABEL}>Descripción</label>
                                    <textarea
                                        value={formData.descripcion}
                                        onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                                        placeholder="Detalles adicionales…"
                                        rows={3}
                                        className={`${INPUT} h-auto resize-none py-2`}
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className={`${LABEL} flex items-center gap-1.5`}>
                                            <span className="h-1.5 w-1.5 rounded-full bg-violet-500" /> Desde
                                        </label>
                                        <input
                                            type="date"
                                            value={formData.fecha_inicio}
                                            onChange={(e) => setFormData({ ...formData, fecha_inicio: e.target.value })}
                                            className={INPUT}
                                        />
                                    </div>
                                    <div>
                                        <label className={`${LABEL} flex items-center gap-1.5`}>
                                            <span className="h-1.5 w-1.5 rounded-full bg-violet-500" /> Hasta
                                        </label>
                                        <input
                                            type="date"
                                            value={formData.fecha_fin}
                                            min={formData.fecha_inicio || undefined}
                                            onChange={(e) => setFormData({ ...formData, fecha_fin: e.target.value })}
                                            className={INPUT}
                                        />
                                    </div>
                                </div>
                                {!formData.fecha_inicio && !formData.fecha_fin && (
                                    <p className="-mt-2 text-xs text-slate-400">Sin fechas, el banner se muestra siempre que esté visible.</p>
                                )}
                                <div>
                                    <label className={LABEL}>
                                        Producto o combo <span className="font-normal text-slate-400 normal-case">(opcional)</span>
                                    </label>
                                    <ProductoPromocionInput
                                        productoId={formData.producto_id}
                                        tipoPrecioId={formData.tipo_precio_id}
                                        onChange={(cambios) => setFormData((prev) => ({ ...prev, ...cambios }))}
                                        usaImagen={false}
                                        onUsarDatos={(datos) =>
                                            setFormData((prev) => ({ ...prev, titulo: datos.titulo.slice(0, 200), descripcion: datos.descripcion }))
                                        }
                                    />
                                </div>

                                <div className="grid grid-cols-2 items-end gap-3">
                                    <div>
                                        <label className={LABEL}>Orden</label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={formData.orden}
                                            onChange={(e) => setFormData({ ...formData, orden: parseInt(e.target.value) || 0 })}
                                            className={`${INPUT} text-right ${NUM}`}
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={formData.activo}
                                        onClick={() => setFormData({ ...formData, activo: !formData.activo })}
                                        className={`flex h-9 items-center justify-between gap-2 rounded-md border px-2.5 text-sm font-medium transition ${
                                            formData.activo
                                                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300'
                                                : 'border-slate-200 bg-white text-slate-500 dark:border-white/[0.1] dark:bg-transparent dark:text-slate-400'
                                        }`}
                                    >
                                        {formData.activo ? 'Visible' : 'Oculto'}
                                        <span
                                            className={`relative h-5 w-9 rounded-full transition ${formData.activo ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                                        >
                                            <span
                                                className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${formData.activo ? 'left-[18px]' : 'left-0.5'}`}
                                            />
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-white px-6 py-3 dark:border-white/[0.07] dark:bg-[#10151c]">
                            <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">
                                Los banners con menor <strong>orden</strong> aparecen primero.
                            </p>
                            <div className="ml-auto flex gap-2">
                                <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)} disabled={guardando}>
                                    Cancelar
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={guardando}
                                    className="gap-1.5 bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400"
                                >
                                    {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                                    {guardando ? 'Guardando…' : bannerEditar ? 'Guardar cambios' : 'Crear banner'}
                                </Button>
                            </div>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Dialog - Confirmar Eliminación */}
            <Dialog open={isConfirmDeleteOpen} onOpenChange={(o) => !guardando && setIsConfirmDeleteOpen(o)}>
                <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md dark:border-white/[0.07] dark:bg-[#10151c]">
                    <DialogHeader className="border-b border-slate-200 px-5 py-4 text-left dark:border-white/[0.07]">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
                                <Trash2 className="h-5 w-5" />
                            </div>
                            <div>
                                <DialogTitle className="text-base font-semibold">Eliminar banner</DialogTitle>
                                <DialogDescription className="text-xs">Esta acción no se puede deshacer.</DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    {bannerBorrar && (
                        <div className="flex items-center gap-3 px-5 py-4">
                            <img
                                src={bannerBorrar.url_imagen}
                                alt={bannerBorrar.titulo}
                                className="aspect-video w-28 shrink-0 rounded-md border border-slate-200 object-cover dark:border-slate-700"
                            />
                            <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900 dark:text-white">{bannerBorrar.titulo}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Dejará de mostrarse en la app y se borrará su imagen.</p>
                            </div>
                        </div>
                    )}
                    <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-white/[0.07]">
                        <Button variant="outline" onClick={() => setIsConfirmDeleteOpen(false)} disabled={guardando}>
                            Cancelar
                        </Button>
                        <Button onClick={handleConfirmarEliminar} disabled={guardando} className="gap-1.5 bg-rose-600 text-white hover:bg-rose-700">
                            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            Eliminar
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}

/** Vigencia: vigente verde, próximo celeste, vencido rosa, inactivo gris */
const VIGENCIA: Record<string, { label: string; pill: string; punto: string; franja: string }> = {
    vigente: {
        label: 'Vigente',
        pill: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
        punto: 'bg-emerald-500',
        franja: '#10b981',
    },
    proximo: {
        label: 'Próximo',
        pill: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/30',
        punto: 'bg-sky-500',
        franja: '#0ea5e9',
    },
    vencido: {
        label: 'Vencido',
        pill: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/30',
        punto: 'bg-rose-500',
        franja: '#f43f5e',
    },
    inactivo: {
        label: 'Inactivo',
        pill: 'bg-slate-100 text-slate-600 ring-slate-400/30 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
        punto: 'bg-slate-400',
        franja: '#94a3b8',
    },
};
