/**
 * Page: Cajas/Index
 *
 * Responsabilidades:
 * ✅ Renderizar página principal de gestión de cajas
 * ✅ Orquestar componentes sub-módulos
 * ✅ Gestionar estado de modales
 * ✅ Pasar datos de cierre a componentes
 *
 * Arquitectura:
 * - Types: Domain entities from /domain/entities/cajas.ts
 * - Utils: Formatting functions from /lib/cajas.utils.tsx
 * - Hook: Business logic from /application/hooks/use-cajas.ts
 * - Components: Sub-components from ./components/
 */

import { useCajas } from '@/application/hooks/use-cajas';
import type { CajasIndexProps } from '@/domain/entities/cajas';
import AppLayout from '@/layouts/app-layout';
import { toNumber } from '@/lib/cajas.utils';
import AperturaCajaModal from '@/presentation/components/AperturaCajaModal';
import CierreCajaModal from '@/presentation/components/CierreCajaModal';
import { OutputSelectionModal, type TipoDocumento } from '@/presentation/components/impresion/OutputSelectionModal';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
} from '@/presentation/components/ui/alert-dialog';
import { Tabs, TabsContent } from '@/presentation/components/ui/tabs';
import { Head, router } from '@inertiajs/react';
import { AlertTriangle, BarChart3, CalendarDays, History, Lock, Printer, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { CajaEstadoCard, EntregasDelDiaCard, HistorialAperturasTable, MovimientosDelDiaTable } from './components';

// Estilo: Enterprise Minimal + Bento + Data-Dense (mismo lenguaje que el dashboard)
const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
const CARD = 'rounded-xl border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#10151c]';
const BTN_GHOST =
    'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#10151c] dark:text-slate-200 dark:hover:bg-white/[0.04]';
const NUM = 'font-mono tabular-nums tracking-tight';

const TABS = [
    { value: 'movimientos', label: 'Movimientos del día', Icon: BarChart3, count: 'movimientos' },
    { value: 'historial', label: 'Historial de cajas', Icon: History, count: 'historial' },
] as const;

interface CierrePendiente {
    id: number;
    caja_nombre?: string;
    fecha_apertura?: string | null;
    fecha_cierre?: string | null;
    monto_real?: number | string | null;
    monto_esperado?: number | string | null;
    diferencia?: number | string | null;
    observaciones?: string | null;
}

const fmtBs = (n: number) => `Bs ${n.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDif = (n: number) => `${n > 0 ? '+' : ''}${fmtBs(n)}`;
const tonoDif = (n: number) =>
    n > 0 ? 'text-emerald-700 dark:text-emerald-300' : n < 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-400 dark:text-slate-500';
const fmtFechaCorta = (f?: string | null) =>
    f ? new Date(f).toLocaleDateString('es-BO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

export default function Index(props: CajasIndexProps) {
    // ✅ DEBUG: Ver todos los props que llegan del backend
    console.log('🔍 [Cajas/Index] Props recibidos del backend:', props);

    // ✅ NUEVO: Mostrar sumatorias detalladas en consola
    useEffect(() => {
        const datosResumen = props.datosResumen;
        if (datosResumen) {
            console.log('═══════════════════════════════════════════════════════════');
            console.log('💰 SUMATORIAS - CAJA DEL DÍA');
            console.log('═══════════════════════════════════════════════════════════');
            console.log('📊 Monto de Apertura:', `Bs. ${datosResumen.montoApertura?.toFixed(2) || '0.00'}`);
            console.log('📈 Total Ventas:', `Bs. ${datosResumen.totalVentas?.toFixed(2) || '0.00'}`);
            console.log('❌ Ventas Anuladas:', `Bs. ${datosResumen.ventasAnuladas?.toFixed(2) || '0.00'}`);
            console.log('🔄 Devoluciones:', `Bs. ${datosResumen.devoluciones?.toFixed(2) || '0.00'}`);
            console.log('💳 Depósitos:', `Bs. ${datosResumen.depositos?.toFixed(2) || '0.00'}`);
            console.log('💸 Gastos:', `Bs. ${datosResumen.sumatorialGastos?.toFixed(2) || '0.00'}`);
            console.log('💼 Pagos de Sueldo:', `Bs. ${datosResumen.sumatorialPagosSueldo?.toFixed(2) || '0.00'}`);
            console.log('🛒 Compras:', `Bs. ${datosResumen.sumatorialCompras?.toFixed(2) || '0.00'}`);
            console.log('───────────────────────────────────────────────────────────');
            console.log('✅ Total de Egresos:', `Bs. ${datosResumen.totalEgresos?.toFixed(2) || '0.00'}`);
            console.log('💵 Efectivo Esperado:', `Bs. ${datosResumen.efectivoEsperado?.toFixed(2) || '0.00'}`);
            console.log('═══════════════════════════════════════════════════════════');
            console.log('📋 Datos Referenciales:', datosResumen.datos_ref);
            console.log('═══════════════════════════════════════════════════════════');
        }
    }, [props.datosResumen]);

    const {
        showAperturaModal,
        showCierreModal,
        handleAbrirModal,
        handleCerrarModalApertura,
        handleAbrirCierreModal,
        handleCerrarModalCierre,
        cajaAbiertaHoy,
        cajas,
    } = useCajas(props);

    const [isConsolidating, setIsConsolidating] = useState(false);
    const [showConsolidateDialog, setShowConsolidateDialog] = useState(false);
    const [outputModal, setOutputModal] = useState<{ isOpen: boolean; printType?: 'cierre' | 'movimientos'; movimientoId?: number }>({
        isOpen: false,
    });

    const { movimientosHoy, totalMovimientos, esVistaAdmin = false, usuarioDestino, historicoAperturas, ventasCreditoTotales } = props;

    // ✅ Usar datos del servidor desde props
    const efectivoEsperadoActual = props.datosResumen?.efectivoEsperado || props.efectivoEsperado;

    // ✅ Título dinámico según contexto
    const titulo = esVistaAdmin ? `Caja de ${usuarioDestino?.name}` : 'Gestión de Cajas';

    // ✅ NUEVO: Contar cajas CERRADAS con estado PENDIENTE (listos para consolidar)
    const cierresPendientes = historicoAperturas?.filter((a: any) => a.estado === 'Cerrada' && a.estado_cierre === 'PENDIENTE').length || 0;

    // ✅ NUEVO: Obtener detalles de cajas CERRADAS PENDIENTE para mostrar en modal
    const cierresPendientesDetalle: CierrePendiente[] =
        historicoAperturas?.filter((a: any) => a.estado === 'Cerrada' && a.estado_cierre === 'PENDIENTE') || [];
    const totalesConsolidar = cierresPendientesDetalle.reduce(
        (t, c) => ({
            real: t.real + Number(c.monto_real || 0),
            esperado: t.esperado + Number(c.monto_esperado || 0),
            diferencia: t.diferencia + Number(c.diferencia || 0),
        }),
        { real: 0, esperado: 0, diferencia: 0 },
    );
    const hoyLargo = (() => {
        const t = new Date().toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long' });
        return t.charAt(0).toUpperCase() + t.slice(1);
    })();
    const [tab, setTab] = useState<(typeof TABS)[number]['value']>('movimientos');

    // ✅ NUEVO: Función para consolidar la caja del usuario
    const handleConsolidarCaja = () => {
        setShowConsolidateDialog(true);
    };

    // ✅ NUEVO: Confirmar consolidación con toast mejorado
    const confirmConsolidar = async () => {
        if (!usuarioDestino?.id) {
            toast.error('Error: Usuario no encontrado');
            return;
        }

        setShowConsolidateDialog(false);
        setIsConsolidating(true);

        const loadingToast = toast.loading('Consolidando cajas...');

        router.post(
            `/cajas/admin/cajas/${usuarioDestino.id}/consolidar`,
            {},
            {
                onSuccess: (page) => {
                    toast.dismiss(loadingToast);
                    setIsConsolidating(false);

                    // Obtener el mensaje desde flash (Inertia lo proporciona en page.props.flash)
                    const successMessage =
                        (page?.props?.flash as any)?.success || `✅ Cajas consolidadas exitosamente\n${cierresPendientes} cierre(s) consolidado(s)`;

                    console.log('Éxito:', successMessage);
                    toast.success(successMessage, {
                        duration: 5000,
                        icon: '✅',
                    });
                },
                onError: (errors: any) => {
                    toast.dismiss(loadingToast);
                    setIsConsolidating(false);

                    let errorMessage = 'Error desconocido al consolidar';

                    // Si hay respuesta del servidor con mensaje específico
                    if (errors?.cierre) {
                        errorMessage = errors.cierre;
                    } else if (errors?.message) {
                        errorMessage = errors.message;
                    } else if (Object.keys(errors).length > 0) {
                        errorMessage = Object.values(errors).join(', ');
                    }

                    console.error('Error consolidando cajas:', errorMessage);
                    toast.error(`❌ Error al consolidar:\n${errorMessage}`, {
                        duration: 5000,
                        icon: '❌',
                    });
                },
            },
        );
    };

    return (
        <AppLayout breadcrumbs={[{ title: 'Mi caja', href: '/#' }]}>
            <Head title={titulo} />

            <div className="flex shrink-0 grow flex-col gap-3 bg-slate-100/70 p-3 md:p-4 dark:bg-[#0a0d12]">
                {/* ===== Estado de la caja (cabecera compacta + KPIs + acciones) ===== */}
                <CajaEstadoCard
                    cajaAbiertaHoy={cajaAbiertaHoy}
                    encabezado={
                        <>
                            {esVistaAdmin && (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                                    <UserRound className="h-3.5 w-3.5" />
                                    <span className="font-medium">{usuarioDestino?.name}</span>
                                    <span className="hidden opacity-70 sm:inline">· {usuarioDestino?.email}</span>
                                </span>
                            )}
                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                                Hoy: <span className="font-medium text-slate-700 dark:text-slate-200">{hoyLargo}</span>
                            </span>
                        </>
                    }
                    totalMovimientos={totalMovimientos}
                    efectivoEsperado={efectivoEsperadoActual}
                    datosActualizados={props.datosResumen}
                    cargandoDatos={false}
                    ventasCreditoTotales={ventasCreditoTotales}
                    desgloseIngresos={props.desgloseIngresos}
                    desgloseEgresos={props.desgloseEgresos}
                    ventasPorTipoPago={props.ventasPorTipoPago}
                    desgloseMovimientos={props.desgloseMovimientos}
                    onAbrirClick={handleAbrirModal}
                    onCerrarClick={handleAbrirCierreModal}
                    onConsolidarClick={handleConsolidarCaja}
                    cierreDatos={cajaAbiertaHoy?.cierre || undefined}
                    esVistaAdmin={esVistaAdmin}
                    cierresPendientes={cierresPendientes}
                    isConsolidating={isConsolidating}
                />

                {/* ===== Ventas de esta caja en entregas (referencial, no afecta la caja) ===== */}
                {cajaAbiertaHoy && <EntregasDelDiaCard key={cajaAbiertaHoy.id} aperturaId={cajaAbiertaHoy.id} efectivoEsperado={props.datosResumen?.efectivoEsperado != null ? Number(props.datosResumen.efectivoEsperado) : undefined} />}

                {/* ===== Detalle: movimientos del día / historial ===== */}
                <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div role="tablist" className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#10151c]">
                            {TABS.map(({ value, label, Icon, count }) => {
                                const activo = tab === value;
                                const n = count === 'movimientos' ? movimientosHoy?.length : historicoAperturas?.length;
                                return (
                                    <button
                                        key={value}
                                        type="button"
                                        role="tab"
                                        aria-selected={activo}
                                        onClick={() => setTab(value)}
                                        className={`inline-flex h-full items-center gap-1.5 rounded px-2.5 text-xs font-medium transition ${
                                            activo
                                                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.04] dark:hover:text-slate-100'
                                        }`}
                                    >
                                        <Icon className="h-3.5 w-3.5" />
                                        {label}
                                        {!!n && (
                                            <span
                                                className={`rounded px-1 text-[10px] font-semibold tabular-nums ${
                                                    activo ? 'bg-white/20 dark:bg-slate-900/15' : 'bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-slate-400'
                                                }`}
                                            >
                                                {n}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {cajaAbiertaHoy && movimientosHoy && movimientosHoy.length > 0 && (
                                <button type="button" onClick={() => setOutputModal({ isOpen: true, printType: 'movimientos' })} className={BTN_GHOST}>
                                    <Printer className="h-3.5 w-3.5 text-slate-400" />
                                    Imprimir movimientos
                                </button>
                            )}
                            {cajaAbiertaHoy?.cierre && (
                                <button type="button" onClick={() => setOutputModal({ isOpen: true, printType: 'cierre' })} className={BTN_GHOST}>
                                    <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                    Imprimir cierre
                                </button>
                            )}
                        </div>
                    </div>

                    <TabsContent value="movimientos">
                        <MovimientosDelDiaTable
                            cajaAbiertaHoy={cajaAbiertaHoy}
                            movimientosHoy={movimientosHoy}
                            efectivoEsperado={efectivoEsperadoActual}
                            ventasPorTipoPago={props.ventasPorTipoPago}
                            ventasPorEstado={props.ventasPorEstado}
                            pagosPorTipoPago={props.pagosPorTipoPago}
                            gastosPorTipoPago={props.gastosPorTipoPago}
                            ventasTotales={props.ventasTotales}
                            ventasAnuladas={props.ventasAnuladas}
                            ventasCredito={props.ventasCredito}
                            sumatorialCompras={props.sumatorialCompras}
                            sumatorialDevoluciones={props.datosResumen?.sumatorialDevoluciones || 0}
                            sumatorialServicio={props.datosResumen?.sumatorialServicio || 0}
                            detallesPagoDesglosado={props.detallesPagoDesglosado}
                            totalDetallesPago={props.totalDetallesPago}
                            cargandoDatos={false}
                        />
                    </TabsContent>

                    <TabsContent value="historial">
                        {props.historicoAperturas ? (
                            <HistorialAperturasTable historicoAperturas={props.historicoAperturas} />
                        ) : (
                            <div className={`${CARD} flex flex-col items-center gap-1 py-10 text-center`}>
                                <History className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                                <p className="text-xs text-slate-500 dark:text-slate-400">No hay historial de cajas disponible</p>
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            </div>

            {/* Modales */}
            <AperturaCajaModal
                show={showAperturaModal}
                onClose={handleCerrarModalApertura}
                cajas={cajas}
                cajaUsuarioId={cajas && cajas.length > 0 ? cajas[0].id : undefined}
            />

            <CierreCajaModal
                show={showCierreModal}
                onClose={handleCerrarModalCierre}
                cajaAbierta={cajaAbiertaHoy}
                montoEsperado={cajaAbiertaHoy ? toNumber(cajaAbiertaHoy.monto_apertura) + toNumber(totalMovimientos) : 0}
            />

            {/* ===== Consolidación de cierres pendientes ===== */}
            <AlertDialog open={showConsolidateDialog} onOpenChange={setShowConsolidateDialog}>
                <AlertDialogContent className="flex max-h-[85vh] max-w-3xl flex-col gap-0 overflow-hidden p-0 dark:border-white/[0.07] dark:bg-[#10151c]">
                    <div className="border-b border-slate-200 px-5 py-4 dark:border-white/[0.07]">
                        <p className={EYEBROW}>Consolidación</p>
                        <AlertDialogTitle className="mt-0.5 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                            Aprobar cierres de {usuarioDestino?.name}
                        </AlertDialogTitle>
                        <AlertDialogDescription className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {usuarioDestino?.email} · aprobado por ti el {new Date().toLocaleDateString('es-BO')} {new Date().toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}
                        </AlertDialogDescription>
                    </div>

                    {/* Totales */}
                    <dl className="grid grid-cols-2 gap-px border-b border-slate-200 bg-slate-200 sm:grid-cols-4 dark:border-white/[0.07] dark:bg-white/[0.07]">
                        {[
                            { label: 'Cierres', valor: String(cierresPendientes), tono: 'text-slate-900 dark:text-slate-100' },
                            { label: 'Contado', valor: fmtBs(totalesConsolidar.real), tono: 'text-slate-900 dark:text-slate-100' },
                            { label: 'Esperado', valor: fmtBs(totalesConsolidar.esperado), tono: 'text-slate-900 dark:text-slate-100' },
                            { label: 'Diferencia', valor: fmtDif(totalesConsolidar.diferencia), tono: tonoDif(totalesConsolidar.diferencia) },
                        ].map((k) => (
                            <div key={k.label} className="bg-white px-5 py-3 dark:bg-[#10151c]">
                                <dt className="text-[10px] tracking-wide text-slate-400 uppercase dark:text-slate-500">{k.label}</dt>
                                <dd className={`mt-0.5 text-base font-semibold ${NUM} ${k.tono}`}>{k.valor}</dd>
                            </div>
                        ))}
                    </dl>

                    {/* Detalle */}
                    <div className="min-h-0 flex-1 overflow-auto">
                        {cierresPendientesDetalle.length === 0 ? (
                            <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">No hay cierres pendientes</p>
                        ) : (
                            <table className="w-full text-xs tabular-nums">
                                <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] tracking-wider text-slate-500 uppercase dark:bg-[#0d1218] dark:text-slate-400">
                                    <tr>
                                        <th className="px-5 py-2 text-left font-medium">Caja</th>
                                        <th className="px-3 py-2 text-left font-medium">Abierta</th>
                                        <th className="px-3 py-2 text-left font-medium">Cerrada</th>
                                        <th className="px-3 py-2 text-right font-medium">Contado</th>
                                        <th className="px-3 py-2 text-right font-medium">Esperado</th>
                                        <th className="px-5 py-2 text-right font-medium">Dif.</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                                    {cierresPendientesDetalle.map((c) => (
                                        <tr key={c.id} className="align-top hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                            <td className="px-5 py-2">
                                                <p className="font-medium text-slate-900 dark:text-slate-100">{c.caja_nombre}</p>
                                                <p className="text-[11px] text-slate-400">#{c.id}</p>
                                                {c.observaciones && <p className="mt-0.5 max-w-[220px] text-[11px] text-slate-500 dark:text-slate-400">{c.observaciones}</p>}
                                            </td>
                                            <td className="px-3 py-2 whitespace-nowrap text-slate-500 dark:text-slate-400">{fmtFechaCorta(c.fecha_apertura)}</td>
                                            <td className="px-3 py-2 whitespace-nowrap text-slate-500 dark:text-slate-400">{fmtFechaCorta(c.fecha_cierre)}</td>
                                            <td className={`px-3 py-2 text-right text-slate-900 dark:text-slate-100 ${NUM}`}>{fmtBs(Number(c.monto_real || 0))}</td>
                                            <td className={`px-3 py-2 text-right text-slate-500 dark:text-slate-400 ${NUM}`}>{fmtBs(Number(c.monto_esperado || 0))}</td>
                                            <td className={`px-5 py-2 text-right font-semibold ${NUM} ${tonoDif(Number(c.diferencia || 0))}`}>
                                                {fmtDif(Number(c.diferencia || 0))}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 dark:border-white/[0.07]">
                        <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                            Se aprobarán todos los cierres pendientes. No se puede deshacer.
                        </p>
                        <div className="ml-auto flex gap-2">
                            <AlertDialogCancel disabled={isConsolidating} className="mt-0 h-8 text-xs">
                                Cancelar
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={confirmConsolidar}
                                disabled={isConsolidating || cierresPendientes === 0}
                                className="h-8 bg-emerald-600 text-xs hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-400"
                            >
                                {isConsolidating ? 'Consolidando…' : `Consolidar ${cierresPendientes} cierre(s)`}
                            </AlertDialogAction>
                        </div>
                    </div>
                </AlertDialogContent>
            </AlertDialog>

            {/* ✅ Modal de selección de formato/acción para impresión */}
            {cajaAbiertaHoy && (
                <OutputSelectionModal
                    isOpen={outputModal.isOpen}
                    onClose={() => setOutputModal({ isOpen: false })}
                    documentoId={outputModal.movimientoId || cajaAbiertaHoy.id}
                    tipoDocumento={outputModal.movimientoId ? ('movimiento' as TipoDocumento) : ('caja' as TipoDocumento)}
                    printType={outputModal.printType}
                    documentoInfo={
                        outputModal.movimientoId
                            ? {
                                  numero: `Movimiento #${outputModal.movimientoId}`,
                                  fecha: new Date().toLocaleDateString('es-ES'),
                              }
                            : undefined
                    }
                />
            )}

            {/* ✅ NUEVO: Toaster para notificaciones */}
            <Toaster position="top-right" reverseOrder={false} gutter={8} />
        </AppLayout>
    );
}
