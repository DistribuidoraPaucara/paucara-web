import AvisoDiaBloqueado from '@/presentation/components/entregas/AvisoDiaBloqueado';
import { usePoliticasPago } from '@/application/hooks/use-politicas-pago';
import type { CoordinacionData } from '@/application/hooks/use-proforma-actions';
import type { PaymentData, Proforma } from '@/domain/entities/proformas';
import { Button } from '@/presentation/components/ui/button';
import { Label } from '@/presentation/components/ui/label';
import { AlertCircle, Banknote, CheckCircle2, CreditCard, Loader2, RefreshCw, Send, Split, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';

interface TipoPago {
    id: number;
    codigo: string;
    nombre: string;
    activo: boolean;
}

interface ApprovalPaymentFormProps {
    proforma: Proforma;
    coordinacion: CoordinacionData;
    onCoordinacionChange: (data: CoordinacionData) => void;
    onSubmit: () => void;
    onCancel: () => void;
    isSubmitting: boolean;
    // Props para manejar reservas expiradas
    errorState?: {
        code?: string;
        message?: string;
        reservasExpiradas?: number;
    } | null;
    onRenovarReservas?: () => void;
    isRenovando?: boolean;
    /** Peticiones de la página que también deben terminar antes de aprobar (p. ej. verificación de reservas) */
    cargandoExterno?: boolean;
}

export function ApprovalPaymentForm({
    proforma,
    coordinacion,
    onCoordinacionChange,
    onSubmit,
    onCancel,
    isSubmitting,
    errorState = null,
    onRenovarReservas,
    isRenovando = false,
    cargandoExterno = false,
}: ApprovalPaymentFormProps) {
    const [tiposPago, setTiposPago] = useState<TipoPago[]>([]);
    const [loadingTiposPago, setLoadingTiposPago] = useState(true);
    const [payment, setPayment] = useState<PaymentData>({
        con_pago: false,
        politica_pago: proforma.politica_pago || 'CONTRA_ENTREGA', // ✅ NUEVO: Usar politica_pago de proforma
        monto_pagado: 0,
    });

    // ✅ NUEVO: Estado para datos de crédito del cliente
    const [clienteConCredito, setClienteConCredito] = useState(proforma.cliente);
    const [loadingCliente, setLoadingCliente] = useState<boolean>(!!proforma.cliente?.id);

    // ✅ NUEVO (2026-06-09): Estado para resumen de crédito
    const [resumenCredito, setResumenCredito] = useState<any>(null);
    const [loadingResumenCredito, setLoadingResumenCredito] = useState(true);

    // ✅ NUEVO: Estado para advertencia de fecha comprometida diferente a solicitada
    const [userConfirmedDateWarning, setUserConfirmedDateWarning] = useState(false);
    // ✅ NUEVO: Estado para mostrar cargando después de confirmar fecha
    const [isLoadingAfterConfirm, setIsLoadingAfterConfirm] = useState(false);

    // ✅ NUEVO: Hook para obtener políticas de pago disponibles (desde API)
    const {
        loading: loadingPoliticas,
        politicasDisponibles,
        puedeUsarPolitica,
        calcularMinimo,
        validarMonto,
        getMensajeCreditoNoDisponible,
    } = usePoliticasPago({
        cliente: clienteConCredito,
    });

    // ✅ NUEVO: Helper para detectar si la fecha comprometida es diferente a la solicitada
    const fechaSolicitada = proforma.fecha_entrega_solicitada?.split('T')[0];
    const fechaComprometida = (
        coordinacion.fecha_entrega_confirmada ||
        (() => {
            const hoy = new Date();
            const year = hoy.getFullYear();
            const month = String(hoy.getMonth() + 1).padStart(2, '0');
            const day = String(hoy.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        })()
    ).split('T')[0];

    const fechasDiferentes = fechaSolicitada !== fechaComprometida;

    // ✅ NUEVO: Handler para botón de aprobación con advertencia de fecha
    const handleApprobalWithDateWarning = () => {
        if (fechasDiferentes && !userConfirmedDateWarning) {
            // Primera vez: mostrar advertencia y estado de cargando
            setIsLoadingAfterConfirm(true);
            setUserConfirmedDateWarning(true);
        } else {
            // Segunda vez o fechas iguales: ejecutar aprobación
            setIsLoadingAfterConfirm(false); // Resetear antes de enviar
            onSubmit();
        }
    };

    // Cargar tipos de pago al montar el componente
    useEffect(() => {
        fetch('/api/tipos-pago')
            .then((res) => res.json())
            .then((data) => {
                setTiposPago(data.data || []);

                // ✅ MEJORADO: Establecer tipo de pago coherente con política
                // Si la política es CREDITO, usar CREDITO tipo de pago
                // Si no, usar EFECTIVO como default
                let defaultTipo;

                if (proforma.politica_pago === 'CREDITO') {
                    defaultTipo = data.data?.find((t: TipoPago) => t.codigo === 'CREDITO' && t.activo);
                    console.log('%c💳 Política es CREDITO, usando tipo CREDITO por defecto:', 'color: blue;');
                } else {
                    const efectivo = data.data?.find((t: TipoPago) => t.codigo === 'EFECTIVO' && t.activo);
                    defaultTipo = efectivo || data.data?.find((t: TipoPago) => t.activo);
                }

                if (defaultTipo) {
                    console.log('%c💰 Tipo de pago por defecto:', 'color: green;', {
                        codigo: defaultTipo.codigo,
                        nombre: defaultTipo.nombre,
                    });
                    setPayment((prev) => ({ ...prev, tipo_pago_id: defaultTipo.id }));
                }
            })
            .catch((error) => {
                console.error('Error al cargar tipos de pago:', error);
                // Fallback a opciones básicas si el endpoint falla
                setTiposPago([
                    { id: 1, codigo: 'EFECTIVO', nombre: 'Efectivo', activo: true },
                    { id: 2, codigo: 'TRANSFERENCIA', nombre: 'Transferencia', activo: true },
                ]);
                // ✅ MEJORADO: Establecer default coherente en fallback también
                const defaultId = proforma.politica_pago === 'CREDITO' ? 3 : 1; // 3 sería CREDITO si existiera
                setPayment((prev) => ({ ...prev, tipo_pago_id: proforma.politica_pago === 'CREDITO' ? undefined : 1 }));
            })
            .finally(() => setLoadingTiposPago(false));
    }, [proforma.politica_pago]);

    // ✅ NUEVO: Cargar cliente completo SIEMPRE (no solo si es CRÉDITO)
    // Esto es necesario para filtrar tipos de pago según puede_tener_credito
    useEffect(() => {
        if (proforma.cliente?.id) {
            console.log('%c📊 Cargando datos completos del cliente:', 'color: green;', {
                cliente_id: proforma.cliente.id,
                cliente_nombre: proforma.cliente.nombre,
            });

            setLoadingCliente(true);
            fetch(`/api/clientes/${proforma.cliente.id}`)
                .then((res) => res.json())
                .then((data) => {
                    if (data.data) {
                        // Convertir limite_credito a número si viene como string
                        const clienteActualizado = {
                            ...data.data,
                            limite_credito: parseFloat(data.data.limite_credito || '0'),
                        };

                        // Actualizar el estado con el cliente completo
                        setClienteConCredito(clienteActualizado);

                        console.log('%c✅ Cliente cargado completamente:', 'color: green;', {
                            puede_tener_credito: clienteActualizado.puede_tener_credito,
                            credito_utilizado: clienteActualizado.credito_utilizado,
                            saldo_credito: clienteActualizado.saldo_credito,
                            limite_credito: clienteActualizado.limite_credito,
                        });
                    }
                })
                .catch((error) => {
                    console.error('❌ Error al cargar datos del cliente:', error);
                })
                .finally(() => setLoadingCliente(false));
        } else {
            setLoadingCliente(false);
        }
    }, [proforma.cliente?.id]);

    // ✅ NUEVO (2026-06-09): Cargar resumen de crédito del cliente
    useEffect(() => {
        if (proforma.politica_pago === 'CREDITO' && proforma.id) {
            setLoadingResumenCredito(true);
            fetch(`/proformas/${proforma.id}/resumen-credito`)
                .then((res) => res.json())
                .then((data) => {
                    if (data.success && data.data) {
                        setResumenCredito(data.data);
                        console.log('%c📊 Resumen de crédito cargado:', 'color: blue;', data.data);
                    }
                })
                .catch((error) => {
                    console.error('❌ Error al cargar resumen de crédito:', error);
                })
                .finally(() => setLoadingResumenCredito(false));
        } else {
            setLoadingResumenCredito(false);
        }
    }, [proforma.id, proforma.politica_pago]);

    // ✅ NUEVO: Filtrar tipos de pago según permisos del cliente
    useEffect(() => {
        if (tiposPago.length > 0) {
            const puedeCredito = clienteConCredito?.puede_tener_credito === true;

            const tiposFiltrados = tiposPago.filter((tipo) => {
                // Si es tipo de pago CRÉDITO, solo mostrarlo si el cliente puede tener crédito
                if (tipo.codigo === 'CREDITO') {
                    console.log('%c💳 Filtrando tipo CRÉDITO:', 'color: orange;', {
                        puede_tener_credito: puedeCredito,
                        mostrar: puedeCredito,
                    });
                    return puedeCredito;
                }
                // Los demás tipos siempre están disponibles
                return true;
            });

            console.log('%c📊 Tipos de pago filtrados:', 'color: green;', {
                total: tiposPago.length,
                filtrados: tiposFiltrados.length,
                tipos: tiposFiltrados.map((t) => t.codigo),
            });

            // Solo actualizar si hay cambios
            if (tiposFiltrados.length !== tiposPago.length) {
                setTiposPago(tiposFiltrados);

                // ✅ NUEVO: Si el cliente NO puede tener crédito y la política seleccionada es CRÉDITO,
                // cambiar a CONTRA_ENTREGA
                if (!puedeCredito && payment.politica_pago === 'CREDITO') {
                    console.log('%c⚠️ Cliente sin permiso de crédito, cambiando política a CONTRA_ENTREGA:', 'color: red;');
                    setPayment((prev) => ({
                        ...prev,
                        politica_pago: 'CONTRA_ENTREGA',
                        monto_pagado: 0,
                    }));
                }
            }
        }
    }, [clienteConCredito?.puede_tener_credito, payment.politica_pago]);

    // Actualizar estado de coordinación cuando cambie el pago
    useEffect(() => {
        // 🔍 DEBUG
        console.log('%c🔄 ApprovalPaymentForm - Actualizando coordinacion con payment:', 'color: blue;');
        console.log('payment state:', payment);
        console.log('con_pago:', payment.con_pago);

        onCoordinacionChange({
            ...coordinacion,
            payment,
        });
    }, [payment, onCoordinacionChange]);

    // ✅ MEJORADO: Calcular monto mínimo usando el hook
    const getMinimumPayment = (): number => {
        return calcularMinimo(payment.politica_pago as any, proforma.subtotal);
    };

    // ✅ MEJORADO: Manejo de cambio de tipo de pago con sincronización a política
    const handleTipoPagoChange = (tipoPagoIdStr: string) => {
        const tipoPagoId = parseInt(tipoPagoIdStr) || undefined;
        const tipoSeleccionado = tiposPago.find((t) => t.id === tipoPagoId);

        setPayment((prev) => {
            const nuevoPayment = { ...prev, tipo_pago_id: tipoPagoId };

            // Si el tipo de pago seleccionado es CREDITO, sincronizar politica_pago a CREDITO
            if (tipoSeleccionado?.codigo === 'CREDITO') {
                console.log('%c🔄 Tipo de pago cambiado a CREDITO, sincronizando política de pago a CREDITO:', 'color: green;');
                nuevoPayment.politica_pago = 'CREDITO' as any;
                nuevoPayment.monto_pagado = 0;
            } else {
                // Si se selecciona cualquier otro método de pago, cambiar política a CONTRA_ENTREGA
                console.log(
                    '%c🔄 Tipo de pago cambiado a',
                    'color: blue;',
                    tipoSeleccionado?.nombre,
                    '- sincronizando política de pago a CONTRA_ENTREGA',
                );
                nuevoPayment.politica_pago = 'CONTRA_ENTREGA' as any;
                nuevoPayment.monto_pagado = 0;
            }

            return nuevoPayment;
        });
    };

    // ✅ MEJORADO: Manejo de cambio de política con sincronización a tipo de pago
    const handlePolicyChange = (policy: string) => {
        // Validar si el cliente puede usar esta política
        if (!puedeUsarPolitica(policy as any)) {
            const mensajeCredito = getMensajeCreditoNoDisponible();
            if (policy === 'CREDITO' && mensajeCredito) {
                alert(mensajeCredito);
            }
            return;
        }

        setPayment((prev) => {
            const nuevoPayment = {
                ...prev,
                politica_pago: policy as any,
                // Resetear monto si es contra entrega o crédito
                monto_pagado: policy === 'CONTRA_ENTREGA' || policy === 'CREDITO' ? 0 : prev.monto_pagado,
            };

            // Si la política seleccionada es CREDITO, sincronizar tipo_pago a CREDITO
            if (policy === 'CREDITO') {
                const creditoTipo = tiposPago.find((t) => t.codigo === 'CREDITO');
                if (creditoTipo) {
                    console.log('%c🔄 Política de pago cambiada a CREDITO, sincronizando tipo de pago:', 'color: green;');
                    nuevoPayment.tipo_pago_id = creditoTipo.id;
                }
            }

            return nuevoPayment;
        });
    };

    // Validar si el formulario de pago es válido
    const isPaymentValid = (): boolean => {
        // Si no hay pago, es válido
        if (!payment.con_pago) return true;

        // Si hay pago, debe haber tipo_pago_id
        if (!payment.tipo_pago_id) return false;

        // Validar monto según política
        const minPayment = getMinimumPayment();
        if (payment.monto_pagado === undefined || payment.monto_pagado < minPayment) {
            return false;
        }

        // No puede exceder el total
        if (payment.monto_pagado > proforma.total) {
            return false;
        }

        return true;
    };

    // Formatear moneda
    const formatCurrency = (value: number): string => {
        return new Intl.NumberFormat('es-BO', {
            style: 'currency',
            currency: 'BOB',
            minimumFractionDigits: 2,
        }).format(value);
    };

    // Mapear código de pago a ícono
    const getPaymentIcon = (codigo: string) => {
        const iconProps = { className: 'w-4 h-4' };
        switch (codigo) {
            case 'EFECTIVO':
                return <Banknote {...iconProps} />;
            case 'TRANSFERENCIA':
                return <Send {...iconProps} />;
            case 'CREDITO':
                return <CreditCard {...iconProps} />;
            case 'TARJETA':
                return <CreditCard {...iconProps} />;
            default:
                return null;
        }
    };

    // Mapear política de pago a ícono
    const getPolicyIcon = (policy: string) => {
        const iconProps = { className: 'w-4 h-4' };
        switch (policy) {
            case 'CONTRA_ENTREGA':
                return <Truck {...iconProps} />;
            case 'MEDIO_MEDIO':
                return <Split {...iconProps} />;
            case 'ANTICIPADO_100':
                return <CheckCircle2 {...iconProps} />;
            default:
                return null;
        }
    };

    /* ---------------- Presentación ---------------- */
    const EYEBROW = 'text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400';
    const INPUT =
        'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-slate-100 dark:focus:ring-slate-100';

    const fmtFechaLarga = (f?: string) => {
        if (!f) return null;
        const [y, m, d] = f.split('T')[0].split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    };

    const tiposDisponibles = tiposPago.filter(
        (t) => t.activo && (t.codigo !== 'CREDITO' || clienteConCredito?.puede_tener_credito === true),
    );

    const esCredito = proforma.politica_pago === 'CREDITO' || payment.politica_pago === 'CREDITO';
    const credito = (clienteConCredito ?? {}) as { limite_credito?: number | string; credito_utilizado?: number | string; saldo_credito?: number | string };
    const limite = parseFloat(String(credito.limite_credito ?? '0')) || 0;
    const utilizado = Number(credito.credito_utilizado ?? 0);
    const disponible = Number(credito.saldo_credito ?? 0);
    const usoPct = limite > 0 ? Math.min(100, (utilizado / limite) * 100) : 0;
    const sinLimite = limite <= 0; // Límite 0 = crédito sin límite
    const creditoInsuficiente = !sinLimite && disponible < proforma.total;

    const horaSolicitada = proforma.hora_entrega_solicitada?.substring(0, 5);
    const horaSolicitadaFin = proforma.hora_entrega_solicitada_fin?.substring(0, 5);

    const actualizarEntrega = (cambios: Partial<CoordinacionData>) => {
        onCoordinacionChange({ ...coordinacion, ...cambios });
        // Si cambia la fecha, la advertencia debe volver a confirmarse
        if ('fecha_entrega_confirmada' in cambios) {
            setUserConfirmedDateWarning(false);
            setIsLoadingAfterConfirm(false);
        }
    };

    const usarSolicitado = () =>
        actualizarEntrega({
            fecha_entrega_confirmada: fechaSolicitada || coordinacion.fecha_entrega_confirmada,
            hora_entrega_confirmada: horaSolicitada || coordinacion.hora_entrega_confirmada,
            hora_entrega_confirmada_fin: horaSolicitadaFin || coordinacion.hora_entrega_confirmada_fin,
        });

    // El botón Aprobar se habilita solo cuando terminaron todas las peticiones del modal
    const cargandoDatos = loadingTiposPago || loadingCliente || loadingPoliticas || loadingResumenCredito || cargandoExterno;
    const bloqueado = isSubmitting || isRenovando || errorState?.code === 'RESERVAS_EXPIRADAS';
    const pendienteConfirmarFecha = fechasDiferentes && userConfirmedDateWarning;

    return (
        <div className="flex max-h-[90vh] flex-col">
            {/* ===== Encabezado ===== */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 pr-12 dark:border-slate-800">
                <div className="min-w-0">
                    <p className={EYEBROW}>Aprobar proforma</p>
                    <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 dark:text-slate-100">{proforma.numero || `#${proforma.id}`}</p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{proforma.cliente?.nombre}</p>
                </div>
                <div className="text-right">
                    <p className={EYEBROW}>Total</p>
                    <p className="text-xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-100">{formatCurrency(proforma.total)}</p>
                </div>
            </div>

            {/* ===== Cuerpo ===== */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
                {errorState?.code === 'RESERVAS_EXPIRADAS' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 dark:border-amber-900/60 dark:bg-amber-950/30">
                        <div className="flex items-start gap-2">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                            <p className="text-xs text-amber-900 dark:text-amber-200">
                                <span className="font-semibold">{errorState.reservasExpiradas} reserva(s) expiradas.</span> Renuévalas para continuar.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={onRenovarReservas}
                            disabled={isRenovando || isSubmitting}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-medium text-white transition hover:bg-slate-700 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${isRenovando ? 'animate-spin' : ''}`} />
                            {isRenovando ? 'Renovando…' : 'Renovar reservas'}
                        </button>
                    </div>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                    {/* ===== Entrega ===== */}
                    <section className="rounded-xl border border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                                <Truck className="h-4 w-4 text-slate-400" />
                                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Entrega</h3>
                            </div>
                            {fechaSolicitada && (
                                <button
                                    type="button"
                                    onClick={usarSolicitado}
                                    disabled={isSubmitting}
                                    className="text-[11px] font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline dark:text-slate-300 dark:hover:text-slate-100"
                                >
                                    Usar lo solicitado
                                </button>
                            )}
                        </div>

                        <div className="space-y-4 p-4">
                            {/* Solicitado (lectura) */}
                            <div>
                                <p className={EYEBROW}>El cliente solicitó</p>
                                <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                                    {fmtFechaLarga(proforma.fecha_entrega_solicitada) ?? <span className="text-slate-400">Sin fecha</span>}
                                    {horaSolicitada && (
                                        <span className="ml-1.5 text-slate-500 dark:text-slate-400">
                                            · {horaSolicitada}
                                            {horaSolicitadaFin ? ` – ${horaSolicitadaFin}` : ''}
                                        </span>
                                    )}
                                </p>
                            </div>

                            {/* Comprometido (editable) */}
                            <div className="space-y-3">
                                <p className={EYEBROW}>Nos comprometemos a entregar</p>
                                <div>
                                    <Label htmlFor="fecha_entrega_comprometida" className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                                        Fecha *
                                    </Label>
                                    <input
                                        type="date"
                                        id="fecha_entrega_comprometida"
                                        value={coordinacion.fecha_entrega_confirmada}
                                        onChange={(e) => actualizarEntrega({ fecha_entrega_confirmada: e.target.value })}
                                        disabled={isSubmitting}
                                        className={INPUT}
                                    />
                                    {proforma.tipo_entrega !== 'PICKUP' && (
                                        <AvisoDiaBloqueado
                                            fecha={coordinacion.fecha_entrega_confirmada}
                                            onCambiar={(fecha) => actualizarEntrega({ fecha_entrega_confirmada: fecha })}
                                        />
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <Label htmlFor="hora_entrega_comprometida" className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                                            Desde *
                                        </Label>
                                        <input
                                            type="time"
                                            id="hora_entrega_comprometida"
                                            value={coordinacion.hora_entrega_confirmada}
                                            onChange={(e) => actualizarEntrega({ hora_entrega_confirmada: e.target.value })}
                                            disabled={isSubmitting}
                                            className={INPUT}
                                        />
                                    </div>
                                    <div>
                                        <Label htmlFor="hora_entrega_fin" className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                                            Hasta <span className="text-slate-400">(opcional)</span>
                                        </Label>
                                        <input
                                            type="time"
                                            id="hora_entrega_fin"
                                            value={coordinacion.hora_entrega_confirmada_fin}
                                            onChange={(e) => actualizarEntrega({ hora_entrega_confirmada_fin: e.target.value })}
                                            disabled={isSubmitting}
                                            className={INPUT}
                                        />
                                    </div>
                                </div>

                                {fechasDiferentes && (
                                    <p className="flex items-start gap-1.5 rounded-md bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                                        <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
                                        La fecha comprometida es distinta a la solicitada por el cliente.
                                    </p>
                                )}
                            </div>

                            {coordinacion.comentario_coordinacion && (
                                <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                                    <p className={EYEBROW}>Comentario</p>
                                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{coordinacion.comentario_coordinacion}</p>
                                </div>
                            )}
                        </div>
                    </section>

                    {/* ===== Pago ===== */}
                    <section className="rounded-xl border border-slate-200 dark:border-slate-800">
                        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                            <Banknote className="h-4 w-4 text-slate-400" />
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Pago</h3>
                        </div>

                        <div className="space-y-4 p-4">
                            <div>
                                <p className={EYEBROW}>Método de pago *</p>
                                {loadingTiposPago ? (
                                    <div className="mt-2 grid grid-cols-2 gap-2">
                                        {[1, 2, 3, 4].map((i) => (
                                            <div key={i} className="h-11 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
                                        ))}
                                    </div>
                                ) : (
                                    <div role="radiogroup" aria-label="Método de pago" className="mt-2 grid grid-cols-2 gap-2">
                                        {tiposDisponibles.map((tipo) => {
                                            const activo = payment.tipo_pago_id === tipo.id;
                                            return (
                                                <button
                                                    key={tipo.id}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={activo}
                                                    disabled={isSubmitting}
                                                    onClick={() => handleTipoPagoChange(String(tipo.id))}
                                                    className={`flex h-11 items-center gap-2 rounded-lg border px-3 text-left text-xs font-medium transition ${
                                                        activo
                                                            ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                                                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                                                    }`}
                                                >
                                                    <span className={activo ? '' : 'text-slate-400'}>{getPaymentIcon(tipo.codigo) ?? <Banknote className="h-4 w-4" />}</span>
                                                    <span className="truncate">{tipo.nombre}</span>
                                                    {activo && <CheckCircle2 className="ml-auto h-3.5 w-3.5 shrink-0" />}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {esCredito && (
                                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                                    <div className="flex items-center justify-between">
                                        <p className={EYEBROW}>Crédito del cliente</p>
                                        <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">{sinLimite ? 'Sin límite' : `${usoPct.toFixed(0)}% usado`}</span>
                                    </div>
                                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                        <div
                                            className={`h-full rounded-full ${usoPct >= 90 ? 'bg-rose-500' : usoPct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                            style={{ width: `${usoPct}%` }}
                                        />
                                    </div>
                                    <dl className="mt-3 grid grid-cols-3 gap-2 text-xs tabular-nums">
                                        <div>
                                            <dt className="text-[10px] uppercase tracking-wide text-slate-400">Límite</dt>
                                            <dd className="font-medium text-slate-900 dark:text-slate-100">{sinLimite ? 'Sin límite' : formatCurrency(limite)}</dd>
                                        </div>
                                        <div>
                                            <dt className="text-[10px] uppercase tracking-wide text-slate-400">Utilizado</dt>
                                            <dd className="font-medium text-slate-900 dark:text-slate-100">{formatCurrency(utilizado)}</dd>
                                        </div>
                                        <div>
                                            <dt className="text-[10px] uppercase tracking-wide text-slate-400">Disponible</dt>
                                            <dd className={`font-semibold ${creditoInsuficiente ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                                {sinLimite ? 'Sin límite' : formatCurrency(disponible)}
                                            </dd>
                                        </div>
                                    </dl>
                                    {creditoInsuficiente && (
                                        <p className="mt-3 flex items-start gap-1.5 rounded-md bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                                            <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
                                            Crédito insuficiente: faltan {formatCurrency(proforma.total - disponible)}.
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                                <span className="text-slate-500 dark:text-slate-400">Total a cobrar</span>
                                <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{formatCurrency(proforma.total)}</span>
                            </div>
                        </div>
                    </section>
                </div>
            </div>

            {/* ===== Pie ===== */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="min-h-[16px] text-[11px]">
                    {pendienteConfirmarFecha && (
                        <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                            <AlertCircle className="h-3.5 w-3.5" />
                            Se aprobará con entrega el {fmtFechaLarga(fechaComprometida)}. Pulsa de nuevo para confirmar.
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            setUserConfirmedDateWarning(false);
                            setIsLoadingAfterConfirm(false);
                            onCancel();
                        }}
                        disabled={bloqueado}
                    >
                        Cancelar
                    </Button>
                    <Button
                        size="sm"
                        onClick={handleApprobalWithDateWarning}
                        disabled={bloqueado || cargandoDatos || !isPaymentValid()}
                        title={cargandoDatos ? 'Cargando datos del cliente, pagos y reservas…' : undefined}
                        className={`min-w-[140px] text-white ${pendienteConfirmarFecha ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
                    >
                        {isSubmitting ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                {payment.con_pago ? 'Aprobando y convirtiendo…' : 'Aprobando…'}
                            </>
                        ) : cargandoDatos ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Cargando datos…
                            </>
                        ) : pendienteConfirmarFecha ? (
                            payment.con_pago ? 'Confirmar y convertir a venta' : 'Confirmar aprobación'
                        ) : payment.con_pago ? (
                            'Aprobar y convertir a venta'
                        ) : (
                            <>
                                <CheckCircle2 className="mr-1.5 h-4 w-4" />
                                Aprobar
                            </>
                        )}
                    </Button>
                </div>
            </div>
        </div>
    );
}
