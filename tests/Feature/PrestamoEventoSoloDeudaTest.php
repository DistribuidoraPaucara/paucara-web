<?php

use App\Models\AlmacenPrestable;
use App\Models\Cliente;
use App\Models\Prestable;
use App\Models\PrestableStock;
use App\Models\PrestamoEvento;
use App\Models\User;
use App\Services\Prestamos\PrestamoEventoService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;

uses(RefreshDatabase::class);

beforeEach(function () {
    config(['app.key' => 'base64:' . base64_encode(str_repeat('k', 32))]);
    Event::fake([App\Events\PrestamoEventoCreado::class]);
    $this->withoutMiddleware();
    $this->actingAs(User::factory()->create());
    $this->almacen = AlmacenPrestable::create(['nombre' => 'Distribuidora', 'activo' => true]);
    $this->prestable = Prestable::create(['nombre' => 'Canastilla', 'codigo' => 'CAN-T', 'tipo' => 'CANASTILLA', 'capacidad' => 12, 'activo' => true]);
    Cliente::factory()->create(['id' => 51]); // el servicio usa este cliente fijo (EVENTOS)
    $this->servicio = app(PrestamoEventoService::class);
    $this->conStock = fn (int $vacios) => PrestableStock::create([
        'prestable_id' => $this->prestable->id,
        'almacenes_prestables_id' => $this->almacen->id,
        'cantidad_disponible' => 50,
        'cantidad_sin_liquido' => $vacios,
    ]);
    $this->crear = fn (bool $soloDeuda) => $this->postJson('/api/prestamos-evento', [
        'nombre_evento' => 'Boda',
        'almacenes_prestables_id' => $this->almacen->id,
        'referencia' => 'ANT-0045',
        'solo_deuda' => $soloDeuda,
        'fecha_prestamo' => '2025-01-10',
        'detalles' => [['prestable_id' => $this->prestable->id, 'cantidad' => 10]],
    ]);
    // [vacíos, deuda del evento]
    $this->saldo = fn () => array_values(PrestableStock::sole()->only(['cantidad_sin_liquido', 'cantidad_evento_deudor']));
});

it('descuenta vacíos solo si no es solo deuda, y anular lo revierte exacto', function (bool $soloDeuda, int $vacios) {
    ($this->conStock)(50);
    ($this->crear)($soloDeuda)->assertCreated()->assertJsonPath('data.referencia', 'ANT-0045');
    expect(($this->saldo)())->toBe([$vacios, 10]);

    expect($this->servicio->anularPrestamo(PrestamoEvento::sole()->id, 'prueba'))->not->toBeFalse();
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
    $prestamo = PrestamoEvento::sole();
    $devolucion = $this->servicio->registrarDevolucion([
        'prestamo_evento_id' => $prestamo->id,
        'fecha_devolucion' => '2025-02-10',
        'detalles' => [[
            'prestamo_evento_detalle_id' => $prestamo->detalles()->first()->id,
            'cantidad_devuelta' => 4,
        ]],
    ]);
    expect($devolucion)->not->toBeFalse();
    expect(($this->saldo)())->toBe([54, 6]);

    $this->servicio->anularPrestamo($prestamo->id, 'prueba');
    expect(($this->saldo)())->toBe([54, 0]);
});

it('el buscador del listado encuentra por referencia', function () {
    ($this->crear)(true)->assertCreated();
    PrestamoEvento::query()->update(['chofer_id' => auth()->id()]); // quien no es admin solo ve los suyos
    $this->getJson('/api/prestamos-evento?buscar=ant-0045')->assertOk()->assertJsonPath('data.total', 1);
    $this->getJson('/api/prestamos-evento?buscar=otra')->assertOk()->assertJsonPath('data.total', 0);
});

it('avisa cuando hay llenos pero faltan vacíos, también con reparto por almacén', function () {
    ($this->conStock)(5); // 50 llenos, 5 vacíos
    ($this->crear)(false)->assertStatus(422)
        ->assertJsonPath('message', 'Canastilla (Distribuidora): vacíos insuficientes. Hay 5, solicitado: 10');

    $repartir = fn (int $cantidad) => $this->postJson('/api/prestamos-evento', [
        'nombre_evento' => 'Boda',
        'fecha_prestamo' => '2025-01-10',
        'detalles' => [[
            'prestable_id' => $this->prestable->id,
            'cantidad' => $cantidad,
            'almacenes' => [['almacenes_prestables_id' => $this->almacen->id, 'cantidad' => $cantidad]],
        ]],
    ]);
    $repartir(6)->assertStatus(422);
    $repartir(5)->assertCreated(); // sin almacén general
    expect(($this->saldo)())->toBe([0, 5]);
});

it('no exige llenos para prestar vacíos', function () {
    ($this->conStock)(50)->update(['cantidad_disponible' => 0]);
    ($this->crear)(false)->assertCreated();
    expect(($this->saldo)())->toBe([40, 10]);
});
