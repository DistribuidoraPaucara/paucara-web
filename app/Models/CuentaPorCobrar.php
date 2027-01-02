<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CuentaPorCobrar extends Model
{
    use HasFactory;

    protected $table = 'cuentas_por_cobrar';

    /**
     * El estado se guarda siempre en mayúscula (PENDIENTE, PARCIAL, PAGADO, ANULADO).
     */
    public function setEstadoAttribute($value): void
    {
        $this->attributes['estado'] = $value === null ? null : mb_strtoupper(trim((string) $value));
    }

    protected $fillable = [
        'venta_id',
        'cliente_id',
        'monto_original',
        'monto_total',
        'monto_pagado',
        'saldo_pendiente',
        'fecha_vencimiento',
        'dias_vencido',
        'estado',
        'referencia_documento',
        'tipo',
        'observaciones',
        'usuario_id',
        'es_migracion',
    ];

    protected function casts(): array
    {
        return [
            'monto_original' => 'decimal:2',
            'saldo_pendiente' => 'decimal:2',
            'fecha_vencimiento' => 'date',
            'dias_vencido' => 'integer',
        ];
    }

    /** Situación para mostrar: anulado, pagado, vencido (con saldo y fecha pasada), parcial o pendiente */
    public function situacion(): string
    {
        $estado = strtoupper((string) $this->estado);

        return match (true) {
            $estado === 'ANULADO' => 'anulado',
            $estado === 'PAGADO' || (float) $this->saldo_pendiente <= 0 => 'pagado',
            $this->fecha_vencimiento && $this->fecha_vencimiento->lt(today()) => 'vencido',
            $estado === 'PARCIAL' => 'parcial',
            default => 'pendiente',
        };
    }

    protected static function booted(): void
    {
        // Aquí y no en cada controlador: se paga y se anula desde la web, la app y comandos
        static::updated(function (self $cuenta) {
            if ($cuenta->wasChanged('saldo_pendiente')) {
                $cuenta->sincronizarPagoDeVenta();
            }
        });
    }

    /** La venta a crédito refleja lo que falta cobrar de su cuenta. */
    private function sincronizarPagoDeVenta(): void
    {
        // Al anular la cuenta el saldo queda en 0, pero nadie pagó
        if ($this->estado === 'ANULADO' || ! $venta = $this->venta()->first()) {
            return;
        }

        $saldo = max(0, (float) $this->saldo_pendiente);
        $venta->update([
            'estado_pago' => match (true) {
                $saldo <= 0 => 'PAGADO',
                $saldo < (float) $this->monto_original => 'PARCIAL',
                default => 'PENDIENTE',
            },
            'monto_pagado' => max(0, round((float) $venta->total - $saldo, 2)),
            'monto_pendiente' => $saldo,
        ]);
    }

    // Relaciones
    public function venta()
    {
        return $this->belongsTo(Venta::class);
    }

    public function cliente()
    {
        return $this->belongsTo(Cliente::class);
    }

    public function pagos()
    {
        return $this->hasMany(Pago::class, 'cuenta_por_cobrar_id');
    }

    public function usuario()
    {
        return $this->belongsTo(User::class, 'usuario_id');
    }

    // ✅ NUEVO: Accessor para calcular días vencido dinámicamente
    protected function diasVencido()
    {
        return $this->attributes['dias_vencido'] ?? $this->calcularDiasVencido();
    }

    public function calcularDiasVencido(): int
    {
        if (!$this->fecha_vencimiento) {
            return 0;
        }

        $hoy = today();
        $diasDiferencia = $hoy->diffInDays($this->fecha_vencimiento, false);

        // Si es negativo, está vencido; si es positivo o cero, aún no vence
        return max(0, -$diasDiferencia);
    }

    /** Todavía se debe algo: ni pagada ni anulada (las anuladas conservan su saldo). */
    public function tieneDeuda(): bool
    {
        return (float) $this->saldo_pendiente > 0
            && in_array(strtoupper((string) $this->estado), ['PENDIENTE', 'PARCIAL'], true);
    }

    /** Días de atraso a hoy. La columna dias_vencido solo se actualiza con un comando. */
    public function diasDeAtraso(): int
    {
        return $this->tieneDeuda() ? $this->calcularDiasVencido() : 0;
    }

    // Scopes
    public function scopeConDeuda($query)
    {
        return $query->where('saldo_pendiente', '>', 0)
            ->whereRaw("UPPER(estado) IN ('PENDIENTE', 'PARCIAL')");
    }

    public function scopeVencidas($query)
    {
        return $query->whereDate('fecha_vencimiento', '<', today());
    }

    public function scopePendientes($query)
    {
        return $query->where('saldo_pendiente', '>', 0);
    }
}
