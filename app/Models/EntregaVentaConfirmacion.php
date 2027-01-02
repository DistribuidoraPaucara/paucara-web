<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EntregaVentaConfirmacion extends Model
{
    protected $table = 'entregas_venta_confirmaciones';

    protected $fillable = [
        'entrega_id',
        'venta_id',
        'tipo_entrega',        // ✅ COMPLETA o CON_NOVEDAD
        'tuvo_problema',       // ✅ Flag para reportes
        'firma_digital_url',
        'fotos',
        'observaciones_logistica',
        'tienda_abierta',
        'cliente_presente',
        'motivo_rechazo',
        // ✅ FASE 1: Confirmación de Pago (SIMPLE - Single pago)
        'estado_pago',
        'monto_recibido',
        'tipo_pago_id',
        'motivo_no_pago',
        // ✅ FASE 2: Foto de comprobante
        'foto_comprobante',
        'confirmado_por',
        'confirmado_en',
        // ✅ FASE 3: Múltiples Formas de Pago (2026-02-12)
        'desglose_pagos',           // JSON array de pagos
        'total_dinero_recibido',    // Total de dinero recibido
        'monto_pendiente',          // Dinero pendiente si fue pago parcial o crédito
        'tipo_confirmacion',        // ✅ REFACTORIZADO: COMPLETA, RECHAZADO, CLIENTE_CERRADO, DEVOLUCION_PARCIAL, NO_CONTACTADO
        // ✅ FASE 4: Devoluciones Parciales (2026-02-15)
        'productos_devueltos',      // JSON array de productos rechazados
        'monto_devuelto',           // Total del monto devuelto
        'monto_aceptado',           // Total del monto aceptado
        'tipo_novedad',             // ⚠️ DEPRECADO: usar tipo_confirmacion en su lugar
    ];

    protected $casts = [
        'fotos' => 'array',                         // Convertir JSON a array
        'tienda_abierta' => 'boolean',
        'cliente_presente' => 'boolean',
        'tuvo_problema' => 'boolean',               // ✅ NUEVO: Cast boolean
        'confirmado_en' => 'datetime',
        'monto_recibido' => 'decimal:2',            // ✅ Dinero recibido con 2 decimales
        // ✅ NUEVA 2026-02-12: Casts para múltiples formas de pago
        'desglose_pagos' => 'array',                // JSON array → PHP array
        'total_dinero_recibido' => 'decimal:2',     // Total dinero recibido
        'monto_pendiente' => 'decimal:2',           // Dinero pendiente
        // ✅ NUEVA 2026-02-15: Casts para devoluciones parciales
        'productos_devueltos' => 'array',           // JSON array → PHP array
        'monto_devuelto' => 'decimal:2',            // Total devuelto con 2 decimales
        'monto_aceptado' => 'decimal:2',            // Total aceptado con 2 decimales
    ];

    // ===== VALIDACIÓN =====

    protected static function booting(): void
    {
        static::creating(function ($model) {
            if (empty($model->entrega_id)) {
                throw new \Exception(
                    'No se puede crear una confirmación de entrega sin entrega_id. ' .
                    'Las entregas se crean después de confirmar la venta.'
                );
            }
        });
    }

    // ===== RELACIONES =====

    /**
     * La entrega asociada
     */
    public function entrega(): BelongsTo
    {
        return $this->belongsTo(Entrega::class);
    }

    /**
     * La venta asociada
     */
    public function venta(): BelongsTo
    {
        return $this->belongsTo(Venta::class);
    }

    /**
     * ✅ El usuario (chofer) que confirmó
     */
    public function confirmadoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'confirmado_por');
    }

    /**
     * ✅ FASE 1: Tipo de pago usado
     */
    public function tipoPago(): BelongsTo
    {
        return $this->belongsTo(TipoPago::class, 'tipo_pago_id');
    }

    // ===== HELPERS =====

    /**
     * ¿Es entrega completa?
     */
    public function esCompleta(): bool
    {
        return $this->tipo_entrega === 'COMPLETA' && $this->tipo_confirmacion === 'COMPLETA';
    }

    /**
     * ¿Fue rechazada?
     */
    public function fueRechazada(): bool
    {
        return $this->tipo_confirmacion === 'RECHAZADO';
    }

    /**
     * ¿Cliente cerrado?
     */
    public function esClienteCerrado(): bool
    {
        return $this->tipo_confirmacion === 'CLIENTE_CERRADO';
    }

    /**
     * ¿Devolución parcial?
     */
    public function esDevolucionParcial(): bool
    {
        return $this->tipo_confirmacion === 'DEVOLUCION_PARCIAL';
    }

    /**
     * ¿No contactado?
     */
    public function esNoContactado(): bool
    {
        return $this->tipo_confirmacion === 'NO_CONTACTADO';
    }

    /**
     * Obtener descripción legible de la confirmación
     */
    public function obtenerDescripcionConfirmacion(): string
    {
        return match ($this->tipo_confirmacion) {
            'COMPLETA' => '✅ Completa',
            'RECHAZADO' => '⚠️ Con Novedad → Rechazado',
            'CLIENTE_CERRADO' => '⚠️ Con Novedad → Cliente Cerrado',
            'DEVOLUCION_PARCIAL' => '⚠️ Con Novedad → Devolución Parcial',
            'NO_CONTACTADO' => '⚠️ Con Novedad → No Contactado',
            default => 'Desconocido',
        };
    }

    /**
     * ¿Fue entregada exitosamente? (método legacy)
     */
    public function fueEntregada(): bool
    {
        return $this->confirmado_en !== null && $this->tipo_confirmacion === 'COMPLETA';
    }

    /**
     * ⚠️ DEPRECADO: Obtener descripción legible del rechazo
     * Usar obtenerDescripcionConfirmacion() en su lugar
     */
    public function obtenerDescripcionRechazo(): string
    {
        return match ($this->motivo_rechazo) {
            'TIENDA_CERRADA' => '🏪 Tienda Cerrada',
            'CLIENTE_AUSENTE' => '👤 Cliente Ausente',
            'CLIENTE_RECHAZA' => '🚫 Cliente Rechaza',
            'DIRECCION_INCORRECTA' => '📍 Dirección Incorrecta',
            'CLIENTE_NO_IDENTIFICADO' => '🆔 Cliente No Identificado',
            'OTRO' => '❓ Otro Motivo',
            default => 'Desconocido',
        };
    }

    /**
     * Contar fotos asociadas
     */
    public function contarFotos(): int
    {
        return is_array($this->fotos) ? count($this->fotos) : 0;
    }

    /**
     * ✅ NUEVA 2026-02-12: Obtener cantidad de métodos de pago usados
     */
    public function contarMetodosPago(): int
    {
        return is_array($this->desglose_pagos) ? count($this->desglose_pagos) : 0;
    }

    /**
     * ✅ NUEVA 2026-02-12: ¿Fue pagado completamente?
     */
    public function fuePagadoCompletamente(): bool
    {
        return $this->estado_pago === 'PAGADO';
    }

    /**
     * ✅ NUEVA 2026-02-12: ¿Fue pago parcial?
     */
    public function fuePagoParcial(): bool
    {
        return $this->estado_pago === 'PARCIAL';
    }

    /**
     * ✅ NUEVA 2026-02-12: ¿Fue a crédito total?
     */
    public function fueCredito(): bool
    {
        return $this->estado_pago === 'CREDITO';
    }

    /**
     * ✅ NUEVA 2026-02-12: Obtener descripción del estado de pago
     */
    public function obtenerDescripcionEstadoPago(): string
    {
        return match ($this->estado_pago) {
            'PAGADO' => '✅ Pagado Completamente',
            'PARCIAL' => '⚠️ Pago Parcial',
            'CREDITO' => '💳 Crédito Total',
            'NO_PAGADO' => '❌ No Pagado',
            default => 'Desconocido',
        };
    }

    /**
     * ✅ NUEVA 2026-02-12: Obtener desglose de pagos formateado
     * @return array Array de pagos con formato legible
     */
    public function obtenerDesglosPagosFormateado(): array
    {
        if (!is_array($this->desglose_pagos)) {
            return [];
        }

        return collect($this->desglose_pagos)->map(function ($pago) {
            return [
                'tipo' => $pago['tipo_pago_nombre'] ?? 'Desconocido',
                'monto' => $pago['monto'] ?? 0,
                'referencia' => $pago['referencia'] ?? null,
                'montoFormato' => '$' . number_format($pago['monto'] ?? 0, 2),
            ];
        })->toArray();
    }

    /**
     * ✅ NUEVA 2026-02-15: ¿Hubo devolución parcial?
     */
    public function tuvoDevolucionParcial(): bool
    {
        return is_array($this->productos_devueltos) && count($this->productos_devueltos) > 0;
    }

    /**
     * ✅ NUEVA 2026-02-15: Contar productos devueltos
     */
    public function contarProductosDevueltos(): int
    {
        return is_array($this->productos_devueltos) ? count($this->productos_devueltos) : 0;
    }

    /**
     * ✅ NUEVA 2026-02-15: Obtener productos devueltos formateados
     */
    public function obtenerProductosDevueltosFormateado(): array
    {
        if (!is_array($this->productos_devueltos)) {
            return [];
        }

        return collect($this->productos_devueltos)->map(function ($producto) {
            return [
                'nombre' => $producto['producto_nombre'] ?? 'Desconocido',
                'cantidad' => $producto['cantidad'] ?? 0,
                'precio_unitario' => $producto['precio_unitario'] ?? 0,
                'subtotal' => $producto['subtotal'] ?? 0,
                'subtotalFormato' => '$' . number_format($producto['subtotal'] ?? 0, 2),
            ];
        })->toArray();
    }

    /** Solo choferes y administradores corrigen o eliminan lo registrado en una visita. */
    public static function puedeGestionar(?User $usuario): bool
    {
        return (bool) $usuario?->hasAnyRole(['chofer', 'admin', 'Super Admin']);
    }

    /** Estado logístico en que deja a la venta el resultado de esta visita. */
    public function codigoEstadoVenta(): string
    {
        // Las visitas antiguas guardaban CON_NOVEDAD y el motivo real en tipo_novedad
        $tipo = $this->tipo_confirmacion === 'CON_NOVEDAD' ? $this->tipo_novedad : $this->tipo_confirmacion;

        return match ($tipo) {
            'COMPLETA' => 'ENTREGADO',
            'RECHAZADO', 'DEVOLUCION_PARCIAL', 'CLIENTE_CERRADO' => $tipo,
            default => 'EN_TRANSITO',
        };
    }

    /** Confirmaciones en las que el cliente no recibió ningún producto. */
    public const TIPOS_SIN_ENTREGA = ['RECHAZADO', 'CLIENTE_CERRADO', 'NO_CONTACTADO'];

    /**
     * ¿El cliente recibió productos? En CON_NOVEDAD el motivo real está en tipo_novedad.
     */
    public function entregoProductos(): bool
    {
        $tipo = $this->tipo_confirmacion === 'CON_NOVEDAD' ? $this->tipo_novedad : $this->tipo_confirmacion;

        return ! in_array($tipo, self::TIPOS_SIN_ENTREGA, true);
    }

    /**
     * Cantidades devueltas agrupadas por producto_id.
     *
     * La lista manda aunque la confirmación diga COMPLETA: en los datos reales siempre
     * cuadra con monto_devuelto. Algunas filas antiguas la guardaron como texto JSON.
     *
     * @return array<int, float>
     */
    public function cantidadesDevueltasPorProducto(): array
    {
        $lista = $this->productos_devueltos;

        if (is_string($lista)) {
            $lista = json_decode($lista, true);
        }

        return collect(is_array($lista) ? $lista : [])
            ->groupBy('producto_id')
            ->map(fn ($items) => (float) $items->sum('cantidad'))
            ->all();
    }

    /**
     * Dinero recibido agrupado por tipo de pago, según desglose_pagos.
     *
     * @return array<int, array{tipo_pago_id: int|null, tipo_pago: string, monto: float}>
     */
    public function montosPorTipoPago(): array
    {
        $desglose = $this->desglose_pagos;

        if (is_string($desglose)) {
            $desglose = json_decode($desglose, true);
        }

        return collect(is_array($desglose) ? $desglose : [])
            ->groupBy(fn ($pago) => $pago['tipo_pago_id'] ?? $pago['tipo_pago_nombre'] ?? 'sin_tipo')
            ->map(fn ($pagos) => [
                'tipo_pago_id' => $pagos->first()['tipo_pago_id'] ?? null,
                'tipo_pago'    => $pagos->first()['tipo_pago_nombre'] ?? 'Sin especificar',
                'monto'        => round((float) $pagos->sum('monto'), 2),
            ])
            ->values()
            ->all();
    }

    /**
     * Dinero registrado por el chofer separado en efectivo / transferencia (QR) / otros.
     * Usa desglose_pagos; si no hay, el monto recibido con el tipo de pago de la confirmación.
     *
     * @return array{efectivo: float, transferencia: float, otros: float}
     */
    public function montosPorMedio(): array
    {
        static $nombresTipo = null;
        $nombresTipo ??= TipoPago::pluck('nombre', 'id');

        $pagos = $this->montosPorTipoPago();
        if (! $pagos) {
            $recibido = (float) ($this->total_dinero_recibido ?? $this->monto_recibido ?? 0);
            $pagos = $recibido > 0 ? [['tipo_pago_id' => $this->tipo_pago_id, 'tipo_pago' => null, 'monto' => $recibido]] : [];
        }

        $montos = ['efectivo' => 0.0, 'transferencia' => 0.0, 'otros' => 0.0];
        foreach ($pagos as $pago) {
            $nombre = mb_strtoupper(($pago['tipo_pago'] ?? null) ?: ($nombresTipo[$pago['tipo_pago_id'] ?? 0] ?? ''));
            $clave = str_contains($nombre, 'EFECTIVO') ? 'efectivo'
                : (str_contains($nombre, 'TRANSF') || str_contains($nombre, 'QR') ? 'transferencia' : 'otros');
            $montos[$clave] += (float) $pago['monto'];
        }

        return array_map(fn ($v) => round($v, 2), $montos);
    }

    /**
     * ✅ NUEVA 2026-02-15: Obtener porcentaje devuelto
     */
    public function obtenerPorcentajeDevuelto(): float
    {
        if (!$this->venta || $this->venta->total == 0) {
            return 0;
        }

        return round(($this->monto_devuelto / $this->venta->total) * 100, 2);
    }
}
