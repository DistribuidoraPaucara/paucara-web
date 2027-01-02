<?php

namespace App\Models;

use App\Models\Traits\GeneratesSequentialCode;
use App\Models\Traits\ManageEstadosLogisticos;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use App\Services\Notifications\ProformaNotificationService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use App\Models\User;

class Proforma extends Model
{
    use HasFactory, GeneratesSequentialCode, ManageEstadosLogisticos;

    protected $fillable = [
        'numero',
        'fecha',
        'fecha_vencimiento',
        'subtotal',
        'descuento',
        'impuesto',
        'total',
        'observaciones',
        'observaciones_rechazo',
        'estado_proforma_id',
        'canal_origen',
        'tipo_entrega',  // NUEVO: DELIVERY o PICKUP
        'politica_pago',  // ✅ NUEVO: CONTRA_ENTREGA, ANTICIPADO_100, MEDIO_MEDIO, CREDITO
        'cliente_id',
        'usuario_creador_id',
        'usuario_aprobador_id',
        'preventista_id',  // ✅ NUEVO (2026-04-06): Preventista asignado a la proforma
        'fecha_aprobacion',
        'moneda_id',
        'requiere_envio',  // ✅ NUEVO (2026-04-06): Indica si requiere envío
        // Solicitud de entrega del cliente
        'fecha_entrega_solicitada',
        'hora_entrega_solicitada',
        'hora_entrega_solicitada_fin',
        'direccion_entrega_solicitada_id',
        // Confirmación de entrega del vendedor
        'fecha_entrega_confirmada',
        'hora_entrega_confirmada',
        'hora_entrega_confirmada_fin',
        'direccion_entrega_confirmada_id',
        // Auditoría de coordinación
        'coordinacion_completada',
        'comentario_coordinacion',
        'coordinacion_actualizada_en',
        'coordinacion_actualizada_por_id',
        'motivo_cambio_entrega',
        // Control de intentos de contacto
        'numero_intentos_contacto',
        'fecha_ultimo_intento',
        'resultado_ultimo_intento',
        // Datos de entrega realizada
        'entregado_en',
        'entregado_a',
        'observaciones_entrega',
    ];

    // ✅ CRÍTICO: Incluir accessors en la serialización para Inertia
    protected $appends = [
        'estado', // Usar el accessor que devuelve estadoLogistica->codigo
    ];

    protected function casts(): array
    {
        return [
            'fecha' => 'date',
            'fecha_vencimiento' => 'date',
            'fecha_aprobacion' => 'datetime',
            'subtotal' => 'decimal:2',
            'descuento' => 'decimal:2',
            'impuesto' => 'decimal:2',
            'total' => 'decimal:2',
            // Solicitud de entrega del cliente
            'fecha_entrega_solicitada' => 'date',
            'hora_entrega_solicitada' => 'string', // 🔧 Cambiar a string para evitar issues con datetime
            'hora_entrega_solicitada_fin' => 'string', // 🔧 Cambiar a string para evitar issues con datetime
            // Confirmación de entrega del vendedor
            'fecha_entrega_confirmada' => 'date',
            'hora_entrega_confirmada' => 'string', // 🔧 Cambiar a string para evitar issues con datetime
            'hora_entrega_confirmada_fin' => 'string', // 🔧 Cambiar a string para evitar issues con datetime
            'coordinacion_completada' => 'boolean',
            // Auditoría de coordinación
            'coordinacion_actualizada_en' => 'datetime',
            'fecha_ultimo_intento' => 'datetime',
            'entregado_en' => 'datetime',
        ];
    }

    /**
     * Accessor para obtener el código del estado actual
     * Permite usar $proforma->estado en lugar de $proforma->estadoLogistica->codigo
     */
    public function getEstadoAttribute()
    {
        return $this->estadoLogistica?->codigo;
    }

    // Estados de la proforma
    const PENDIENTE = 'PENDIENTE';

    const APROBADA = 'APROBADA';

    const RECHAZADA = 'RECHAZADA';

    const CONVERTIDA = 'CONVERTIDA';

    const VENCIDA = 'VENCIDA';

    /** Unidades mínimas por pedido. Un combo cuenta las unidades de su composición. */
    const MINIMO_UNIDADES = 5;

    // Canales de origen
    const CANAL_APP_EXTERNA = 'APP_EXTERNA';

    const CANAL_WEB = 'WEB';

    const CANAL_PRESENCIAL = 'PRESENCIAL';

    // Tipos de entrega
    const TIPO_DELIVERY = 'DELIVERY';

    const TIPO_PICKUP = 'PICKUP';

    // Políticas de pago
    const POLITICA_CONTRA_ENTREGA = 'CONTRA_ENTREGA';

    const POLITICA_ANTICIPADO_100 = 'ANTICIPADO_100';

    const POLITICA_MEDIO_MEDIO = 'MEDIO_MEDIO';

    const POLITICA_CREDITO = 'CREDITO';

    // Relaciones
    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class);
    }

    public function usuarioCreador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuario_creador_id');
    }

    public function usuarioAprobador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuario_aprobador_id');
    }

    public function coordinacionActualizadaPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'coordinacion_actualizada_por_id');
    }

    public function moneda(): BelongsTo
    {
        return $this->belongsTo(Moneda::class);
    }

    /**
     * Dirección de entrega solicitada por el cliente
     */
    public function direccionSolicitada(): BelongsTo
    {
        return $this->belongsTo(DireccionCliente::class, 'direccion_entrega_solicitada_id');
    }

    /**
     * Dirección de entrega confirmada por el vendedor
     */
    public function direccionConfirmada(): BelongsTo
    {
        return $this->belongsTo(DireccionCliente::class, 'direccion_entrega_confirmada_id');
    }

    public function detalles(): HasMany
    {
        return $this->hasMany(DetalleProforma::class);
    }

    /**
     * Unidades que cuentan para el mínimo del pedido (misma regla que la app):
     * - Producto simple: su cantidad.
     * - Combo: suma de las cantidades de sus componentes incluidos × cantidad de combos.
     *   Usa la selección guardada (combo_items_seleccionados); si no la hay, la
     *   composición obligatoria del combo.
     */
    public function unidadesParaMinimo(): int
    {
        $this->loadMissing('detalles.producto.comboItems');

        return (int) $this->detalles->sum(function ($detalle) {
            $cantidad = (int) $detalle->cantidad;
            $producto = $detalle->producto;

            if (! $producto?->es_combo) {
                return $cantidad;
            }

            $seleccion = collect($detalle->combo_items_seleccionados ?? [])
                ->filter(fn ($i) => ($i['incluido'] ?? true) !== false);

            $porCombo = $seleccion->isNotEmpty()
                ? $seleccion->sum(fn ($i) => (float) ($i['cantidad'] ?? 1))
                : $producto->comboItems->where('es_obligatorio', true)->sum('cantidad');

            // Un combo sin composición conocida cuenta como 1 unidad
            return (int) round(max(1, $porCombo) * $cantidad);
        });
    }

    public function venta(): HasOne
    {
        return $this->hasOne(Venta::class);
    }

    public function reservas(): HasMany
    {
        return $this->hasMany(ReservaProforma::class);
    }

    public function reservasActivas(): HasMany
    {
        return $this->reservas()->activas();
    }

    public function entrega(): HasOne
    {
        return $this->hasOne(Entrega::class);
    }

    /**
     * ✅ NUEVO: Relación con el preventista asignado a la proforma
     */
    public function preventista(): BelongsTo
    {
        return $this->belongsTo(User::class, 'preventista_id');
    }

    /**
     * Id del preventista que pasa a la venta: el asignado o quien la creó, si
     * tienen el rol.
     */
    public function preventistaParaVenta(): ?int
    {
        foreach ([$this->preventista, $this->usuarioCreador] as $usuario) {
            if ($usuario?->hasRole('preventista')) {
                return $usuario->id;
            }
        }

        return null;
    }

    /** Ids de los usuarios con rol preventista. */
    public static function idsPreventistas(): array
    {
        return User::whereHas('roles', fn($q) => $q->where('name', 'preventista'))->pluck('id')->all();
    }

    /**
     * Las proformas cuyo preventista es $userId, con la misma regla que
     * preventistasDe(): el asignado y, si no hay, el creador.
     */
    public function scopeDelPreventista($query, int $userId)
    {
        $ids = self::idsPreventistas();
        if (! in_array($userId, $ids, true)) {
            return $query->whereRaw('1 = 0');
        }

        return $query->where(fn($q) => $q->where('preventista_id', $userId)
                ->orWhere(fn($q) => $q->where('usuario_creador_id', $userId)
                        ->where(fn($q) => $q->whereNull('preventista_id')->orWhereNotIn('preventista_id', $ids))));
    }

    /** Por dónde va el pedido para el cliente, en orden. */
    public const ETAPAS = ['por_aprobar', 'preparando', 'por_retirar', 'en_transito', 'entregado', 'con_problema'];

    /**
     * proforma_id y etapa de cada pedido, juntando su estado con el de su venta.
     * Misma regla que EstadoCliente (estado_cliente.dart) en la app: si cambia
     * una, cambiar la otra. La parte de la venta está en Venta::SQL_ETAPA.
     */
    public static function etapas(): \Illuminate\Database\Query\Builder
    {
        return DB::table('proformas as p')
            ->leftJoin('estados_logistica as ep', 'ep.id', '=', 'p.estado_proforma_id')
            // Una por pedido: unos pocos tienen dos
            ->leftJoinSub(
                DB::table('ventas')->whereNotNull('proforma_id')->orderBy('proforma_id')->orderBy('id')
                    ->selectRaw('DISTINCT ON (proforma_id) id, proforma_id, entrega_id, estado_logistico_id, estado_documento_id'),
                'v',
                'v.proforma_id',
                '=',
                'p.id'
            )
            ->leftJoin('estados_logistica as el', 'el.id', '=', 'v.estado_logistico_id')
            ->leftJoin('estados_documento as ed', 'ed.id', '=', 'v.estado_documento_id')
            ->selectRaw("p.id as proforma_id, CASE
                WHEN v.id IS NULL THEN CASE
                    WHEN ep.codigo IN ('RECHAZADA', 'VENCIDA') THEN 'con_problema'
                    WHEN ep.codigo IN ('APROBADA', 'CONVERTIDA') THEN 'preparando'
                    ELSE 'por_aprobar' END
                ELSE " . Venta::SQL_ETAPA . " END as etapa");
    }

    /** Las que van por $etapa (una de ETAPAS). */
    public function scopeEnEtapa($query, string $etapa)
    {
        return $query->whereIn('proformas.id', DB::query()
                ->fromSub(self::etapas(), 'e')
                ->where('etapa', $etapa)
                ->select('proforma_id'));
    }

    /** Las que debían entregarse antes de hoy y siguen abiertas. */
    public function scopeAtrasadas($query)
    {
        return $query->whereDate('proformas.fecha_entrega_solicitada', '<', today())
            ->whereIn('proformas.id', DB::query()
                    ->fromSub(self::etapas(), 'e')
                    ->whereNotIn('etapa', ['entregado', 'con_problema'])
                    ->select('proforma_id'));
    }

    /** Las que hizo el propio cliente desde su cuenta. */
    public function scopeCreadasPorCliente($query)
    {
        return $query->whereExists(fn($q) => $q->selectRaw('1')->from('clientes')
                ->whereColumn('clientes.id', 'proformas.cliente_id')
                ->whereColumn('clientes.user_id', 'proformas.usuario_creador_id'));
    }

    /**
     * Preventista de cada proforma: el asignado y, si no hay, quien la creó si
     * es preventista. Lo que pide el propio cliente no tiene, aunque el cliente
     * tenga uno: igual que en la web y en preventistaParaVenta().
     *
     * Creador y preventista pueden ser distintos: en caja registran pedidos de otro.
     *
     * El asignado solo vale si tiene el rol: hay proformas antiguas que
     * guardaron el id del empleado, que como usuario es otra persona.
     *
     * @param  iterable<Proforma>  $proformas
     * @return array<int, array{id: int, name: string}|null>  por id de proforma
     */
    public static function preventistasDe(iterable $proformas): array
    {
        $proformas    = collect($proformas);
        $preventistas = User::whereIn('id', self::idsPreventistas())->pluck('name', 'id');

        return $proformas->mapWithKeys(function ($proforma) use ($preventistas) {
            foreach ([$proforma->preventista_id, $proforma->usuario_creador_id] as $id) {
                if ($id && $preventistas->has($id)) {
                    return [$proforma->id => ['id' => $id, 'name' => $preventistas[$id]]];
                }
            }

            return [$proforma->id => null];
        })->all();
    }

    /**
     * Relación con el estado logístico (FK)
     */
    public function estadoLogistica(): BelongsTo
    {
        return $this->belongsTo(EstadoLogistica::class, 'estado_proforma_id')
            ->where('categoria', 'proforma');  // ✅ NUEVO: Filtrar por categoría 'proforma'
    }

    // Métodos de utilidad
    public function puedeAprobarse(): bool
    {
        // Solo verificar el estado, no la fecha de vencimiento
        // Si está vencida, se extenderá automáticamente al aprobar
        return $this->estado === self::PENDIENTE;
    }

    public function puedeRechazarse(): bool
    {
        return $this->estado === self::PENDIENTE;
    }

    /**
     * Anular = rechazar una proforma que todavía no se convirtió en venta.
     * Se permite en BORRADOR, PENDIENTE, APROBADA y VENCIDA.
     */
    public function puedeAnularse(): bool
    {
        return in_array($this->estado, ['BORRADOR', self::PENDIENTE, self::APROBADA, self::VENCIDA], true)
            && ! $this->venta()->exists();
    }

    /** Con esto empieza el motivo cuando lo anuló el cliente y no la empresa. La app lo busca igual (Pedido). */
    public const ANULADO_POR_CLIENTE = 'Anulado por el cliente: ';

    /** El cliente anula su propio pedido; el preventista y los administradores rechazan cualquiera. */
    public function puedeAnularlaUsuario(?User $usuario): bool
    {
        return self::rechazaPedidos($usuario)
            || ($usuario?->tieneRolCliente() && $usuario->cliente && $usuario->cliente->id === $this->cliente_id);
    }

    public function anuladaPorCliente(): bool
    {
        return str_starts_with((string) $this->observaciones_rechazo, self::ANULADO_POR_CLIENTE);
    }

    private static function rechazaPedidos(?User $usuario): bool
    {
        return (bool) $usuario?->hasAnyRole(['preventista', 'admin', 'Super Admin']);
    }

    public function puedeConvertirseAVenta(): bool
    {
        return $this->estado === self::APROBADA && ! $this->venta;
    }

    public function estaVencida(): bool
    {
        return $this->fecha_vencimiento && $this->fecha_vencimiento->isPast();
    }

    public function tieneReservas(): bool
    {
        return $this->reservas()->exists();
    }

    public function esDeAppExterna(): bool
    {
        return $this->canal_origen === self::CANAL_APP_EXTERNA;
    }

    public function esPickup(): bool
    {
        return $this->tipo_entrega === self::TIPO_PICKUP;
    }

    public function esDelivery(): bool
    {
        return $this->tipo_entrega === self::TIPO_DELIVERY;
    }

    public function requiereDireccion(): bool
    {
        return $this->esDelivery();
    }

    // ✅ Helpers para política de pago
    public function esContraEntrega(): bool
    {
        return $this->politica_pago === self::POLITICA_CONTRA_ENTREGA;
    }

    public function esAnticipadoCompleto(): bool
    {
        return $this->politica_pago === self::POLITICA_ANTICIPADO_100;
    }

    public function esMedioMedio(): bool
    {
        return $this->politica_pago === self::POLITICA_MEDIO_MEDIO;
    }

    public function solicitaCredito(): bool
    {
        return $this->politica_pago === self::POLITICA_CREDITO;
    }

    public function validarPoliticaPago(): bool
    {
        // Si solicita crédito, validar que cliente tenga permisos
        if ($this->solicitaCredito() && !$this->cliente?->puede_tener_credito) {
            throw new \Exception(
                "Cliente '{$this->cliente?->nombre}' no tiene permisos para solicitar crédito"
            );
        }
        return true;
    }

    /**
     * Generar número de proforma con protección contra race conditions
     * ✅ CONSOLIDADO: Usa GeneratesSequentialCode trait
     * Formato: PRO + FECHA + SECUENCIAL
     * Ejemplo: PRO20250000001
     */
    public static function generarNumeroProforma(): string
    {
        return static::generateSequentialCode('PRO', 'numero', true, 'Ymd', 6);
    }

    // Scopes
    public function scopePendientes($query)
    {
        return $query->where('estado_proforma_id', 1); // ID del estado PENDIENTE
    }

    public function scopeAprobadas($query)
    {
        return $query->where('estado_proforma_id', 2); // ID del estado APROBADA
    }

    public function scopeDeAppExterna($query)
    {
        return $query->where('canal_origen', self::CANAL_APP_EXTERNA);
    }

    public function scopeVigentes($query)
    {
        return $query->where(function ($q) {
            $q->whereNull('fecha_vencimiento')
                ->orWhere('fecha_vencimiento', '>=', now()->toDateString());
        });
    }

    // Aprobar proforma
    public function aprobar(User $usuario, ?string $observaciones = null): bool
    {
        if (! $this->puedeAprobarse()) {
            return false;
        }

        // Si la proforma está vencida, extender automáticamente 7 días desde ahora
        $updateData = [
            'estado_proforma_id' => 2, // ID = 2 para APROBADA
            'usuario_aprobador_id' => $usuario->id,
            'fecha_aprobacion' => now(),
            'observaciones' => $observaciones ?? $this->observaciones,
        ];

        // Auto-extender si está vencida
        if ($this->estaVencida()) {
            $updateData['fecha_vencimiento'] = now()->addDays(7);
        }

        $this->update($updateData);

        // ✅ Disparar evento para notificaciones
        // El evento ProformaAprobada dispara el listener SendProformaApprovedNotification
        // que utiliza ProformaNotificationService para enviar notificaciones
        event(new \App\Events\ProformaAprobada($this->fresh()));

        return true;
    }

    // Rechazar proforma
    public function rechazar(User $usuario, string $motivo): bool
    {
        if (! $this->puedeAnularse()) {
            return false;
        }

        if ($usuario->tieneRolCliente() && ! self::rechazaPedidos($usuario)) {
            $motivo = self::ANULADO_POR_CLIENTE . $motivo;
        }

        // ✅ LIBERAR RESERVAS DE STOCK cuando se rechaza
        // Usar el servicio de distribución para liberar todas las reservas de forma consistente
        try {
            $distribucionService = new \App\Services\Reservas\ReservaDistribucionService();
            $resultado = $distribucionService->liberarTodasLasReservas($this, "Proforma rechazada: {$motivo}");

            if ($resultado['success']) {
                \Illuminate\Support\Facades\Log::info('✅ Reservas liberadas exitosamente por rechazo de proforma', [
                    'proforma_id' => $this->id,
                    'proforma_numero' => $this->numero,
                    'reservas_liberadas' => $resultado['reservas_liberadas'],
                    'cantidad_total_liberada' => $resultado['cantidad_liberada'],
                    'motivo' => $motivo,
                ]);
            } else {
                \Illuminate\Support\Facades\Log::error('❌ Error liberando reservas en rechazo de proforma', [
                    'proforma_id' => $this->id,
                    'error' => $resultado['error'],
                ]);
            }
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error('❌ Error crítico al liberar reservas', [
                'proforma_id' => $this->id,
                'error' => $e->getMessage(),
            ]);
            // No lanzar excepción: solo registrar en log para no bloquear el rechazo
        }

        // ✅ REFACTORIZADO (2026-03-27): Usar updateQuietly() para NO disparar el observer
        // Las reservas ya fueron liberadas explícitamente arriba (línea anterior)
        // Esto previene que el observer intente liberar nuevamente con método antiguo
        $this->updateQuietly([
            'estado_proforma_id' => 3, // ID = 3 para RECHAZADA
            'usuario_aprobador_id' => $usuario->id,
            'fecha_aprobacion' => now(),
            'observaciones_rechazo' => $motivo,
        ]);
        \App\Services\BitacoraService::actualizado($this);

        // ✅ Disparar evento para notificaciones
        try {
            event(new \App\Events\ProformaRechazada($this->fresh(), $motivo));
        } catch (\Exception $broadcastError) {
            \Illuminate\Support\Facades\Log::warning('⚠️  Error al emitir evento de rechazo (no crítico)', [
                'proforma_id' => $this->id,
                'error' => $broadcastError->getMessage(),
            ]);
        }

        return true;
    }

    // Extender fecha de vencimiento
    public function extenderVencimiento(int $dias = 7): bool
    {
        // Permitir extensión solo si está PENDIENTE o APROBADA
        if (!in_array($this->estado, [self::PENDIENTE, self::APROBADA])) {
            return false;
        }

        // Si ya está vencida, extender desde ahora
        // Si no, extender desde la fecha actual de vencimiento
        $fechaBase = $this->estaVencida() ? now() : $this->fecha_vencimiento;

        $this->update([
            'fecha_vencimiento' => $fechaBase->addDays($dias),
        ]);

        return true;
    }

    // Marcar como convertida
    public function marcarComoConvertida(): bool
    {
        // ✅ ACTUALIZADO: Aceptar tanto APROBADA como PENDIENTE
        // PENDIENTE puede ocurrir cuando se convierte directo sin paso de aprobación
        if (!in_array($this->estado, [self::APROBADA, self::PENDIENTE])) {
            return false;
        }

        // ✅ REFACTORIZADO (2026-03-27): Usar updateQuietly() para NO disparar el observer
        // El consumo de reservas se maneja explícitamente en el controller/service
        // Esto previene doble consumo si el observer intenta consumir nuevamente
        $this->updateQuietly(['estado_proforma_id' => 4]); // ID = 4 para CONVERTIDA
        \App\Services\BitacoraService::actualizado($this);

        return true;
    }

    /**
     * Gestión de reservas de stock
     */
    /**
     * Reservar stock para la proforma con protección contra race conditions
     *
     * ✅ ACTUALIZADO: Ya no maneja su propia transacción (la maneja el caller)
     * Si se llama desde ProformaService::crear(), la transacción ya está activa
     * Si se llama desde otro lugar, el caller debe manejar la transacción
     */
    public function reservarStock(): bool
    {
        // Si ya tiene reservas activas, no hacer nada
        if ($this->reservasActivas()->count() > 0) {
            \Illuminate\Support\Facades\Log::info('Proforma ya tiene reservas activas', [
                'proforma_id' => $this->id,
            ]);
            return true;
        }

        // ✅ USAR SERVICIO DE DISTRIBUCIÓN PARA RESERVAR STOCK (FIFO automático)
        try {
            $stockService = new \App\Services\Stock\StockService();
            $distribucionService = new \App\Services\Reservas\ReservaDistribucionService();

            // ✅ COMBOS: Convertir detalles a array para expandir combos (OPCIÓN 2 - solo componentes)
            $detallesArray = $this->detalles->map(fn($d) => [
                'producto_id' => $d->producto_id,
                'cantidad' => $d->cantidad,
                'combo_items_seleccionados' => $d->combo_items_seleccionados, // Pasar items si existen
            ])->toArray();

            // Expandir combos a sus componentes
            $detallesExpandidos = $stockService->expandirCombos($detallesArray);

            foreach ($detallesExpandidos as $detalle) {
                $productoId = $detalle['producto_id'];
                $cantidad = $detalle['cantidad'];

                // Usar el servicio para distribuir automáticamente entre lotes
                // El servicio obtiene el almacén internamente de la empresa del usuario autenticado

                // ✅ NUEVO (2026-06-09): Asegurar que fecha_vencimiento sea un datetime válido
                // Si está casteado como 'date', convertir a datetime end-of-day
                $fechaVencimientoConHora = \Carbon\Carbon::parse($this->fecha_vencimiento)
                    ->endOfDay();  // Asignar al final del día (23:59:59)

                \Illuminate\Support\Facades\Log::info('📅 Reservando stock con fecha de vencimiento', [
                    'proforma_id' => $this->id,
                    'proforma_numero' => $this->numero,
                    'producto_id' => $productoId,
                    'fecha_vencimiento_original' => $this->fecha_vencimiento?->format('Y-m-d H:i:s'),
                    'fecha_vencimiento_con_hora' => $fechaVencimientoConHora->format('Y-m-d H:i:s'),
                    'fecha_expiracion_iso8601' => $fechaVencimientoConHora->toIso8601String(),
                ]);

                $resultado = $distribucionService->distribuirReserva(
                    $this,
                    $productoId,
                    $cantidad,
                    $fechaVencimientoConHora
                );

                // Validar resultado
                if (!$resultado['success']) {
                    \Illuminate\Support\Facades\Log::warning('Stock insuficiente para reservar producto', [
                        'proforma_id' => $this->id,
                        'producto_id' => $productoId,
                        'cantidad_requerida' => $cantidad,
                        'error' => $resultado['error'],
                    ]);
                    throw new \Exception($resultado['error']);
                }

                \Illuminate\Support\Facades\Log::info('✅ Producto reservado con distribución FIFO', [
                    'proforma_id' => $this->id,
                    'producto_id' => $productoId,
                    'cantidad_solicitada' => $cantidad,
                    'cantidad_reservada' => $resultado['resumen']['cantidad_reservada'],
                    'cantidad_lotes' => $resultado['resumen']['cantidad_lotes'],
                ]);
            }

            \Illuminate\Support\Facades\Log::info('✅ Stock reservado completamente para proforma (FIFO)', [
                'proforma_id' => $this->id,
                'numero' => $this->numero,
                'numero_detalles' => $this->detalles->count(),
            ]);

            return true;

        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error('❌ Error al reservar stock para proforma', [
                'proforma_id' => $this->id,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            // ✅ No hacer rollback aquí, dejar que $this->transaction() del caller lo maneje
            throw $e;
        }
    }

    /**
     * Liberar todas las reservas activas de la proforma
     *
     * IMPORTANTE: Este método debe llamarse dentro de una transacción DB
     * Devuelve las cantidades reservadas a cantidad_disponible
     *
     * @return bool True si se liberaron reservas exitosamente
     */
    public function liberarReservas(): bool
    {
        $reservasActivas = $this->reservasActivas()->get();

        if ($reservasActivas->isEmpty()) {
            \Illuminate\Support\Facades\Log::info('No hay reservas activas para liberar', [
                'proforma_id' => $this->id,
                'numero' => $this->numero,
            ]);
            return true; // No hay nada que hacer, pero no es un error
        }

        $reservasLiberadas = 0;
        $errores = [];

        foreach ($reservasActivas as $reserva) {
            try {
                if ($reserva->liberar()) {
                    $reservasLiberadas++;
                } else {
                    $errores[] = "Reserva ID {$reserva->id} no pudo liberarse";
                }
            } catch (\Exception $e) {
                $errores[] = "Reserva ID {$reserva->id}: {$e->getMessage()}";

                \Illuminate\Support\Facades\Log::error('Error al liberar reserva', [
                    'proforma_id' => $this->id,
                    'reserva_id' => $reserva->id,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        \Illuminate\Support\Facades\Log::info('Reservas liberadas', [
            'proforma_id' => $this->id,
            'numero' => $this->numero,
            'reservas_liberadas' => $reservasLiberadas,
            'errores' => count($errores),
        ]);

        return $reservasLiberadas > 0;
    }

    /**
     * Consumir todas las reservas activas de la proforma
     *
     * IMPORTANTE: Este método debe llamarse dentro de una transacción DB
     * Consume las reservas en orden, reduciendo la cantidad física del stock
     *
     * @throws \Exception Si alguna reserva falla al consumirse
     * @return bool True si todas las reservas se consumieron exitosamente
     */
    public function consumirReservas(?string $numeroVenta = null): bool
    {
        // Validación: Debe tener reservas activas
        $reservasActivas = $this->reservasActivas()->get();

        if ($reservasActivas->isEmpty()) {
            \Illuminate\Support\Facades\Log::warning('Intento de consumir reservas en proforma sin reservas activas', [
                'proforma_id' => $this->id,
                'numero' => $this->numero,
            ]);
            return false;
        }

        // Validación: Las reservas NO deben estar expiradas
        if ($this->tieneReservasExpiradas()) {
            $reservasExpiradas = $this->reservas()->expiradas()->count();

            \Illuminate\Support\Facades\Log::error('Intento de consumir reservas expiradas', [
                'proforma_id' => $this->id,
                'numero' => $this->numero,
                'reservas_expiradas' => $reservasExpiradas,
            ]);

            throw new \App\Exceptions\Proforma\ReservasExpirasException(
                $this->id,
                $reservasExpiradas,
                'No se pueden consumir reservas expiradas. Por favor, renueva las reservas primero.'
            );
        }

        $reservasConsumidas = 0;
        $errores = [];

        foreach ($reservasActivas as $reserva) {
            try {
                if (!$reserva->consumir($numeroVenta)) {
                    $errores[] = "Reserva ID {$reserva->id} falló al consumirse";

                    \Illuminate\Support\Facades\Log::error('Fallo al consumir reserva individual', [
                        'proforma_id' => $this->id,
                        'reserva_id' => $reserva->id,
                        'stock_producto_id' => $reserva->stock_producto_id,
                        'cantidad_reservada' => $reserva->cantidad_reservada,
                    ]);
                } else {
                    $reservasConsumidas++;
                }
            } catch (\Exception $e) {
                $errores[] = "Reserva ID {$reserva->id}: {$e->getMessage()}";

                \Illuminate\Support\Facades\Log::error('Excepción al consumir reserva', [
                    'proforma_id' => $this->id,
                    'reserva_id' => $reserva->id,
                    'error' => $e->getMessage(),
                    'trace' => $e->getTraceAsString(),
                ]);
            }
        }

        // Si alguna reserva falló, lanzar excepción
        if (!empty($errores)) {
            throw new \Exception('Error al consumir reservas: ' . implode('; ', $errores));
        }

        \Illuminate\Support\Facades\Log::info('Todas las reservas consumidas exitosamente', [
            'proforma_id' => $this->id,
            'numero' => $this->numero,
            'reservas_consumidas' => $reservasConsumidas,
            'numero_venta' => $numeroVenta,
        ]);

        return true;
    }

    public function extenderReservas(int $horas = 24): bool
    {
        $nuevaFechaExpiracion = now()->addHours($horas);

        foreach ($this->reservasActivas()->get() as $reserva) {
            $reserva->update(['fecha_expiracion' => $nuevaFechaExpiracion]);
        }

        return true;
    }

    public function tieneReservasExpiradas(): bool
    {
        // ✅ Usar exists() en lugar de count() > 0 (más eficiente)
        // exists() detiene la query tan pronto encuentra un registro
        // count() debe contar todos
        return $this->reservas()->expiradas()->exists();
    }

    /**
     * Renovar reservas expiradas de esta proforma
     *
     * Flujo:
     * 1. Busca todas las reservas expiradas
     * 2. Las libera (devuelve stock a disponible)
     * 3. Crea nuevas reservas con nueva fecha de expiración (7 días)
     * 4. Retorna true si todo fue exitoso
     *
     * @return bool
     * @throws \Exception
     */
    public function renovarReservas(): bool
    {
        \Illuminate\Support\Facades\Log::info('🔄 [Proforma] Iniciando renovación de reservas', [
            'proforma_id' => $this->id,
            'numero' => $this->numero,
        ]);

        // ✅ MEJORADO: Usar transacción para garantizar consistencia
        return \Illuminate\Support\Facades\DB::transaction(function () {
            try {
                // 1. Obtener las reservas expiradas
                $reservasExpiradas = $this->reservas()->expiradas()->get();

                if ($reservasExpiradas->isEmpty()) {
                    \Illuminate\Support\Facades\Log::warning('⚠️ No hay reservas expiradas para renovar', [
                        'proforma_id' => $this->id,
                    ]);
                    return false;
                }

                $nuevaFechaVencimiento = now()->addDays(7); // Renovar por 7 días
                $reservasRenovadas = 0;

                // 2. Procesar cada reserva expirada
                foreach ($reservasExpiradas as $reservaVieja) {
                    // Paso 1: Marcar la reserva vieja como LIBERADA
                    // Esto devuelve el stock a disponible automáticamente
                    $reservaVieja->update(['estado' => ReservaProforma::LIBERADA]);

                    \Illuminate\Support\Facades\Log::info('✅ Reserva antigua liberada', [
                        'reserva_vieja_id' => $reservaVieja->id,
                        'stock_producto_id' => $reservaVieja->stock_producto_id,
                    ]);

                    // Paso 2: Crear nueva reserva con fecha extendida
                    // El stock ya está disponible, simplemente creamos la nueva reserva
                    $nuevaReserva = ReservaProforma::create([
                        'proforma_id' => $this->id,
                        'stock_producto_id' => $reservaVieja->stock_producto_id,
                        'cantidad_reservada' => $reservaVieja->cantidad_reservada,
                        'fecha_reserva' => now(),
                        'fecha_expiracion' => $nuevaFechaVencimiento,
                        'estado' => ReservaProforma::ACTIVA,
                    ]);

                    $reservasRenovadas++;

                    \Illuminate\Support\Facades\Log::info('✅ Nueva reserva creada', [
                        'reserva_vieja_id' => $reservaVieja->id,
                        'reserva_nueva_id' => $nuevaReserva->id,
                        'stock_producto_id' => $reservaVieja->stock_producto_id,
                        'cantidad' => $reservaVieja->cantidad_reservada,
                        'nueva_fecha_vencimiento' => $nuevaFechaVencimiento,
                    ]);
                }

                // 3. Validar que se renovaron todas las reservas
                if ($reservasRenovadas === 0) {
                    throw new \Exception("No se pudo renovar ninguna reserva");
                }

                \Illuminate\Support\Facades\Log::info('✅ Renovación de reservas completada', [
                    'proforma_id' => $this->id,
                    'numero' => $this->numero,
                    'reservas_renovadas' => $reservasRenovadas,
                    'nueva_fecha_vencimiento' => $nuevaFechaVencimiento->toIso8601String(),
                ]);

                return true;

            } catch (\Exception $e) {
                \Illuminate\Support\Facades\Log::error('❌ Error al renovar reservas', [
                    'proforma_id' => $this->id,
                    'error' => $e->getMessage(),
                    'trace' => $e->getTraceAsString(),
                ]);
                // ✅ La transacción hará rollback automáticamente
                throw $e;
            }
        });
    }

    public function verificarDisponibilidadStock(): array
    {
        $disponibilidad = [];

        // 🔧 Obtener el almacén de la empresa del usuario autenticado
        $user = auth()->user();
        $almacenId = $user?->empresa?->almacen_id;

        foreach ($this->detalles as $detalle) {
            // 🔧 Filtrar por almacén_id si está disponible
            $query = StockProducto::where('producto_id', $detalle->producto_id);

            if ($almacenId) {
                $query->where('almacen_id', $almacenId);
            }

            $stockTotal = $query->sum('cantidad_disponible');

            $disponibilidad[] = [
                'producto_id' => $detalle->producto_id,
                'producto_nombre' => $detalle->producto->nombre,
                'cantidad_requerida' => $detalle->cantidad,
                'cantidad_disponible' => $stockTotal,
                'disponible' => $stockTotal >= $detalle->cantidad,
                'almacen_id' => $almacenId,  // Para debugging
            ];
        }

        return $disponibilidad;
    }

    /**
     * Validar integridad de datos antes de convertir a venta
     *
     * Verifica que todos los requisitos para la conversión estén cumplidos
     * y que los datos sean consistentes
     *
     * @throws \Exception Si la validación falla
     * @return array Resultado de las validaciones
     */
    public function validarIntegridadParaConversion(): array
    {
        $errores = [];
        $advertencias = [];

        // 1. Validar estado de la proforma
        if (!$this->puedeConvertirseAVenta()) {
            $errores[] = "Estado inválido: {$this->estado}. Debe ser APROBADA.";
        }

        // 2. Validar que no tenga venta asociada
        if ($this->venta) {
            $errores[] = "La proforma ya tiene una venta asociada (Venta #{$this->venta->numero})";
        }

        // 3. Validar detalles
        if ($this->detalles->isEmpty()) {
            $errores[] = "La proforma no tiene detalles";
        }

        // 4. Validar cliente
        if (!$this->cliente) {
            $errores[] = "La proforma no tiene cliente asociado";
        } elseif (!$this->cliente->activo) {
            $advertencias[] = "El cliente está inactivo";
        }

        // 5. Validar moneda
        if (!$this->moneda) {
            $errores[] = "La proforma no tiene moneda asociada";
        }

        // 6. Validar totales
        if ($this->total <= 0) {
            $errores[] = "El total de la proforma debe ser mayor a 0";
        }

        // Validar que subtotal + impuesto = total
        $totalCalculado = $this->subtotal + $this->impuesto - ($this->descuento ?? 0);
        if (abs($totalCalculado - $this->total) > 0.01) {
            $advertencias[] = "Los totales no coinciden (calculado: {$totalCalculado}, registrado: {$this->total})";
        }

        // 7. Validar reservas
        $reservasActivas = $this->reservasActivas()->count();
        if ($reservasActivas === 0) {
            $errores[] = "No hay reservas de stock activas";
        }

        // 8. Validar que las reservas NO estén expiradas
        if ($this->tieneReservasExpiradas()) {
            $errores[] = "Las reservas de stock han expirado";
        }

        // 9. Validar disponibilidad actual de stock
        $disponibilidad = $this->verificarDisponibilidadStock();
        $stockInsuficiente = array_filter($disponibilidad, fn($item) => !$item['disponible']);

        if (!empty($stockInsuficiente)) {
            foreach ($stockInsuficiente as $item) {
                $errores[] = "Stock insuficiente para {$item['producto_nombre']}: requerido {$item['cantidad_requerida']}, disponible {$item['cantidad_disponible']}";
            }
        }

        // 10. Validar que cada detalle tenga producto activo
        foreach ($this->detalles as $detalle) {
            if (!$detalle->producto) {
                $errores[] = "Detalle ID {$detalle->id} no tiene producto asociado";
            } elseif (!$detalle->producto->activo) {
                $advertencias[] = "Producto {$detalle->producto->nombre} está inactivo";
            }

            if ($detalle->cantidad <= 0) {
                $errores[] = "Cantidad inválida en detalle ID {$detalle->id}";
            }

            if ($detalle->precio_unitario <= 0) {
                $errores[] = "Precio inválido en detalle ID {$detalle->id}";
            }
        }

        // 11. Validar fecha de vencimiento
        if ($this->estaVencida()) {
            $advertencias[] = "La proforma ha vencido (fecha vencimiento: {$this->fecha_vencimiento})";
        }

        return [
            'valido' => empty($errores),
            'errores' => $errores,
            'advertencias' => $advertencias,
            'puede_convertir' => empty($errores),
            'validaciones' => [
                'estado' => $this->puedeConvertirseAVenta(),
                'sin_venta' => !$this->venta,
                'tiene_detalles' => !$this->detalles->isEmpty(),
                'tiene_cliente' => (bool) $this->cliente,
                'tiene_reservas' => $reservasActivas > 0,
                'reservas_vigentes' => !$this->tieneReservasExpiradas(),
                'stock_disponible' => empty($stockInsuficiente),
            ],
        ];
    }
}
