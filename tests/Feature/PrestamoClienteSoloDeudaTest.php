<?php

use App\Models\AlmacenPrestable;
use App\Models\Cliente;
use App\Models\Prestable;
use App\Models\PrestableStock;
use App\Models\PrestamoCliente;
use App\Models\User;
use App\Services\Prestamos\PrestamoClienteService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;

uses(RefreshDatabase::class);

beforeEach(function () {
    config(['app.key' => 'base64:' . base64_encode(str_repeat('k', 32))]);
    Event::fake([App\Events\PrestamoClienteCreado::class]);
    $this->withoutMiddleware();
    $this->actingAs(User::factory()->create());
    $this->almacen = AlmacenPrestable::create(['nombre' => 'Distribuidora', 'activo' => true]);
    $this->prestable = Prestable::create(['nombre' => 'Canastilla', 'codigo' => 'CAN-T', 'tipo' => 'CANASTILLA', 'capacidad' => 12, 'activo' => true]);
    $this->cliente = Cliente::factory()->create();
    $this->servicio = app(PrestamoClienteService::class);
    $this->conStock = fn (int $vacios) => PrestableStock::create([
        'prestable_id' => $this->prestable->id,
        'almacenes_prestables_id' => $this->almacen->id,
        'cantidad_sin_liquido' => $vacios,
    ]);
    $this->crear = fn (bool $soloDeuda) => $this->postJson('/api/prestamos-cliente', [
        'cliente_id' => $this->cliente->id,
        'almacenes_prestables_id' => $this->almacen->id,
        'es_venta' => false,
        'referencia' => 'ANT-0045',
        'solo_deuda' => $soloDeuda,
        'fecha_prestamo' => '2025-01-10',
        'detalles' => [['prestable_id' => $this->prestable->id, 'cantidad' => 10]],
    ]);
    // [vacíos, deuda del cliente]
    $this->saldo = fn () => array_values(PrestableStock::sole()->only(['cantidad_sin_liquido', 'cantidad_cliente_deudor']));
});

it('descuenta vacíos solo si no es solo deuda, y anular lo revierte exacto', function (bool $soloDeuda, int $vacios) {
    ($this->conStock)(50);
    ($this->crear)($soloDeuda)->assertCreated()->assertJsonPath('data.referencia', 'ANT-0045');
    expect(($this->saldo)())->toBe([$vacios, 10]);

    expect($this->servicio->anularPrestamo(PrestamoCliente::sole()->id, 'prueba'))->not->toBeFalse();
    expect(($this->saldo)())->toBe([50, 0]);
})->with([
    'normal' => [false, 40],
    'solo deuda' => [true, 50],
]);

it('exige vacíos en un préstamo normal pero no en solo deuda, aunque el almacén no tenga stock', function () {
    ($this->crear)(false)->assertStatus(422);
    ($this->crear)(true)->assertCreated();
    expect(($this->saldo)())->toBe([0, 10]);
});

it('solo deuda: la devolución suma vacíos y anular el resto no los toca', function () {
    ($this->conStock)(50);
    ($this->crear)(true)->assertCreated();
    $prestamo = PrestamoCliente::sole();
    $devolucion = $this->servicio->registrarDevolucion([
        'prestamo_cliente_id' => $prestamo->id,
        'fecha_devolucion' => '2025-02-10',
        'detalles' => [[
            'prestamo_cliente_detalle_id' => $prestamo->detalles()->first()->id,
            'cantidad_devuelta' => 4,
        ]],
    ]);
    expect($devolucion)->not->toBeFalse();
    expect(($this->saldo)())->toBe([54, 6]);

    $this->servicio->anularPrestamo($prestamo->id, 'prueba');
    expect(($this->saldo)())->toBe([54, 0]);
});
