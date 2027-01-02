<?php

use App\Http\Middleware\CheckPlatformAccess;
use App\Models\Cliente;
use App\Models\Entrega;
use App\Models\EstadoDocumento;
use App\Models\Moneda;
use App\Models\User;
use App\Models\Venta;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Spatie\Permission\Models\Role;

uses(DatabaseTransactions::class);

it('el preventista ve solo las entregas que llevan alguna de sus ventas', function () {
    $this->withoutMiddleware(CheckPlatformAccess::class);
    $chofer  = User::factory()->create(['activo' => true]);
    $sinRol  = User::factory()->create(['activo' => true]);
    $preventista = User::factory()->create(['activo' => true]);
    $preventista->assignRole(Role::firstOrCreate(['name' => 'preventista', 'guard_name' => 'web']));

    $cliente = Cliente::factory()->create();
    $moneda  = Moneda::firstOrCreate(['codigo' => 'BOB'], ['nombre' => 'Boliviano', 'simbolo' => 'Bs']);
    $estado  = EstadoDocumento::firstOrCreate(['codigo' => 'APROBADO'], ['nombre' => 'Aprobado', 'activo' => true]);
    $entregaCon = function (User ...$vendedores) use ($chofer, $cliente, $moneda, $estado) {
        $entrega = Entrega::withoutEvents(fn() => Entrega::forceCreate(['chofer_id' => $chofer->id, 'fecha_programada' => now()]));
        foreach ($vendedores as $vendedor) {
            Venta::withoutEvents(fn() => Venta::forceCreate([
                'numero' => 'T-' . uniqid(), 'fecha' => now(), 'cliente_id' => $cliente->id, 'usuario_id' => $chofer->id,
                'preventista_id' => $vendedor->id, 'moneda_id' => $moneda->id, 'entrega_id' => $entrega->id,
                'estado_documento_id' => $estado->id, 'subtotal' => 1, 'total' => 1,
            ]));
        }

        return $entrega->id;
    };
    $suya  = $entregaCon($preventista, $preventista, $sinRol);
    $ajena = $entregaCon($sinRol);

    $lista = fn(User $quien, string $filtros = '') => collect($this->actingAs($quien, 'sanctum')
        ->getJson("/api/chofer/trabajos$filtros")->assertOk()->json('data'))->pluck('id')->sort()->values()->all();

    expect($lista($preventista))->toBe([$suya])
        // Los demás filtros siguen acotando
        ->and($lista($preventista, "?entrega_id=$ajena"))->toBe([])
        ->and($lista($chofer))->toBe([$suya, $ajena])
        ->and($lista($sinRol))->toBe([]);

    $this->actingAs($preventista, 'sanctum');
    $this->getJson("/api/chofer/entregas/$suya")->assertOk()->assertJsonPath('data.solo_lectura', true);
    $this->getJson("/api/chofer/entregas/$ajena")->assertForbidden();
    $this->getJson("/api/chofer/entregas/$ajena/recorrido")->assertForbidden();
    $this->actingAs($chofer, 'sanctum');
    $this->getJson("/api/chofer/entregas/$suya")->assertOk()->assertJsonPath('data.solo_lectura', false);
});
