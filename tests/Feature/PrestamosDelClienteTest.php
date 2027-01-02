<?php

use App\Http\Middleware\CheckPlatformAccess;
use App\Models\AlmacenPrestable;
use App\Models\Cliente;
use App\Models\Prestable;
use App\Models\PrestamoCliente;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;

uses(DatabaseTransactions::class);

it('el cliente ve sus préstamos y no los de otro', function () {
    $this->withoutMiddleware(CheckPlatformAccess::class);
    $user    = User::factory()->create(['activo' => true]);
    $cliente = Cliente::factory()->create(['user_id' => $user->id]);
    $otro    = Cliente::factory()->create();
    $almacen = AlmacenPrestable::create(['nombre' => 'Prueba', 'activo' => true]);
    $canasta = Prestable::create(['nombre' => 'Canastilla', 'codigo' => 'CAN-P', 'tipo' => 'CANASTILLA', 'capacidad' => 12, 'activo' => true]);
    foreach ([$cliente, $otro] as $de) {
        $prestamo = PrestamoCliente::withoutEvents(fn() => PrestamoCliente::create([
            'cliente_id' => $de->id, 'almacenes_prestables_id' => $almacen->id, 'es_venta' => false, 'es_evento' => false,
            'estado' => 'ACTIVO', 'fecha_prestamo' => '2026-12-01', 'observaciones' => 'nota interna',
        ]));
        $prestamo->detalles()->create(['prestable_id' => $canasta->id, 'cantidad_prestada' => 10, 'estado' => 'ACTIVO']);
    }

    $this->actingAs($user, 'sanctum');
    $this->getJson("/api/clientes/{$cliente->id}/prestamos")->assertOk()
        ->assertJsonCount(1, 'data.clientes')
        ->assertJsonPath('data.clientes.0.detalles.0.cantidad_prestada', 10)
        ->assertJsonMissing(['observaciones' => 'nota interna']);
    $this->getJson("/api/clientes/{$otro->id}/prestamos")->assertForbidden();
});
