<?php

use App\Models\AlmacenPrestable;
use App\Models\Prestable;
use App\Models\PrestableStock;
use App\Models\Proveedor;
use App\Models\User;
use App\Services\Prestamos\PrestamoProveedorService;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->actingAs(User::factory()->create());
    $almacen = AlmacenPrestable::create(['nombre' => 'Distribuidora', 'activo' => true]);
    $prestable = Prestable::create(['nombre' => 'Canastilla', 'codigo' => 'CAN-T', 'tipo' => 'CANASTILLA', 'capacidad' => 12, 'activo' => true]);
    $this->stock = PrestableStock::create([
        'prestable_id' => $prestable->id,
        'almacenes_prestables_id' => $almacen->id,
        'cantidad_sin_liquido' => 50,
    ]);
    $this->servicio = app(PrestamoProveedorService::class);
    $this->crear = fn (bool $soloDeuda) => $this->servicio->crearPrestamo([
        'proveedor_id' => Proveedor::factory()->create()->id,
        'almacenes_prestables_id' => $almacen->id,
        'es_compra' => false,
        'solo_deuda' => $soloDeuda,
        'fecha_prestamo' => '2025-01-10',
        'detalles' => [['prestable_id' => $prestable->id, 'cantidad' => 10]],
    ]);
    // [vacíos, deuda con el proveedor]
    $this->saldo = fn () => array_values($this->stock->refresh()->only(['cantidad_sin_liquido', 'cantidad_proveedor_acreedor']));
});

it('mueve vacíos solo si no es solo deuda, y anular lo revierte exacto', function (bool $soloDeuda, int $vacios) {
    $prestamo = ($this->crear)($soloDeuda);
    expect(($this->saldo)())->toBe([$vacios, 10]);

    expect($this->servicio->anularPrestamo($prestamo->id, 'prueba'))->not->toBeFalse();
    expect(($this->saldo)())->toBe([50, 0]);
})->with([
    'normal' => [false, 60],
    'solo deuda' => [true, 50],
]);

it('solo deuda: devolver entrega vacíos y anular el resto no los toca', function () {
    $prestamo = ($this->crear)(true);
    $devolucion = $this->servicio->registrarDevolucion([
        'prestamo_proveedor_id' => $prestamo->id,
        'fecha_devolucion' => '2025-02-10',
        'detalles' => [[
            'prestamo_proveedor_detalle_id' => $prestamo->detalles()->first()->id,
            'cantidad_devuelta' => 4,
        ]],
    ]);
    expect($devolucion)->not->toBeFalse();
    expect(($this->saldo)())->toBe([46, 6]);

    $this->servicio->anularPrestamo($prestamo->id, 'prueba');
    expect(($this->saldo)())->toBe([46, 0]);
});
