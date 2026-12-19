<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AjusteStockPrestable extends Model
{
    use HasFactory;

    protected $table = 'ajustes_stock_prestables';

    protected $fillable = [
        'prestable_id',
        'prestable_stock_id',
        'almacenes_prestables_id',
        'usuario_id',
        'cantidad_disponible_antes',
        'cantidad_en_prestamo_cliente_antes',
        'cantidad_en_prestamo_proveedor_antes',
        'cantidad_vendida_antes',
        'cantidad_disponible_despues',
        'cantidad_en_prestamo_cliente_despues',
        'cantidad_en_prestamo_proveedor_despues',
        'cantidad_vendida_despues',
        'valores_antes',
        'valores_despues',
        'motivo',
        'comentarios',
        'tipo_ajuste',
        'ip_usuario',
        'user_agent',
    ];

    protected $casts = [
        'valores_antes' => 'array',
        'valores_despues' => 'array',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    // ==================== RELACIONES ====================

    /**
     * Prestable asociado al ajuste
     */
    public function prestable(): BelongsTo
    {
        return $this->belongsTo(Prestable::class);
    }

    /**
     * Stock del prestable que fue ajustado
     */
    public function prestableStock(): BelongsTo
    {
        return $this->belongsTo(PrestableStock::class);
    }

    /**
     * Almacén de prestables donde ocurrió el ajuste
     */
    public function almacenPrestable(): BelongsTo
    {
        return $this->belongsTo(AlmacenPrestable::class, 'almacenes_prestables_id');
    }

    /**
     * Usuario que realizó el ajuste
     */
    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    // ==================== GETTERS ====================

    /**
     * Calcular cambio total
     */
    public function getTotalAnteriorAttribute(): int
    {
        return $this->cantidad_disponible_antes +
               $this->cantidad_en_prestamo_cliente_antes +
               $this->cantidad_en_prestamo_proveedor_antes +
               $this->cantidad_vendida_antes;
    }

    /**
     * Calcular total después del ajuste
     */
    public function getTotalDespuesAttribute(): int
    {
        return $this->cantidad_disponible_despues +
               $this->cantidad_en_prestamo_cliente_despues +
               $this->cantidad_en_prestamo_proveedor_despues +
               $this->cantidad_vendida_despues;
    }

    /**
     * Cambio total en el inventario
     */
    public function getCambioTotalAttribute(): int
    {
        return $this->total_despues - $this->total_anterior;
    }

    /**
     * Cambios por categoría
     */
    public function getCambiosAttribute(): array
    {
        return [
            'disponible' => $this->cantidad_disponible_despues - $this->cantidad_disponible_antes,
            'prestamo_cliente' => $this->cantidad_en_prestamo_cliente_despues - $this->cantidad_en_prestamo_cliente_antes,
            'prestamo_proveedor' => $this->cantidad_en_prestamo_proveedor_despues - $this->cantidad_en_prestamo_proveedor_antes,
            'vendida' => $this->cantidad_vendida_despues - $this->cantidad_vendida_antes,
        ];
    }

    // ==================== DETALLE POR COLUMNA ====================

    /** Grupo y etiqueta de cada columna de prestable_stock (en orden de presentación) */
    public const ETIQUETAS = [
        'cantidad_disponible' => ['En almacén', 'Disponible (con líquido)'],
        'cantidad_sin_liquido' => ['En almacén', 'Sin líquido (vacíos)'],
        'cantidad_cliente_deudor' => ['Clientes', 'Prestado'],
        'cantidad_cliente_devuelto' => ['Clientes', 'Devuelto'],
        'cantidad_cliente_dañada' => ['Clientes', 'Dañada'],
        'cantidad_evento_deudor' => ['Eventos', 'Prestado'],
        'cantidad_evento_devuelto' => ['Eventos', 'Devuelto'],
        'cantidad_evento_dañada' => ['Eventos', 'Dañada'],
        'cantidad_proveedor_acreedor' => ['Proveedores', 'Por devolver'],
        'cantidad_proveedor_devuelto' => ['Proveedores', 'Devuelto'],
        'cantidad_proveedor_dañada' => ['Proveedores', 'Dañada'],
    ];

    /** Ajustes previos a la foto completa: solo se guardaban estas tres columnas */
    private const COLUMNAS_LEGADO = [
        'cantidad_disponible' => ['cantidad_disponible_antes', 'cantidad_disponible_despues'],
        'cantidad_cliente_deudor' => ['cantidad_en_prestamo_cliente_antes', 'cantidad_en_prestamo_cliente_despues'],
        'cantidad_proveedor_acreedor' => ['cantidad_en_prestamo_proveedor_antes', 'cantidad_en_prestamo_proveedor_despues'],
    ];

    public function tieneDetalleCompleto(): bool
    {
        return is_array($this->valores_antes) && is_array($this->valores_despues);
    }

    /**
     * Filas antes/después por columna.
     * Con foto completa devuelve las 11 columnas; en ajustes antiguos, solo las 3 que se registraban.
     *
     * @return array<int, array{campo: string, grupo: string, etiqueta: string, antes: int, despues: int, cambio: int}>
     */
    public function filasDetalle(): array
    {
        $filas = [];
        foreach (self::ETIQUETAS as $campo => [$grupo, $etiqueta]) {
            if ($this->tieneDetalleCompleto()) {
                $antes = (int) ($this->valores_antes[$campo] ?? 0);
                $despues = (int) ($this->valores_despues[$campo] ?? 0);
            } elseif (isset(self::COLUMNAS_LEGADO[$campo])) {
                [$colAntes, $colDespues] = self::COLUMNAS_LEGADO[$campo];
                $antes = (int) $this->{$colAntes};
                $despues = (int) $this->{$colDespues};
            } else {
                continue;
            }
            $filas[] = compact('campo', 'grupo', 'etiqueta', 'antes', 'despues') + ['cambio' => $despues - $antes];
        }

        return $filas;
    }
}
