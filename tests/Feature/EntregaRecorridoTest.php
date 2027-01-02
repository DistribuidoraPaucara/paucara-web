<?php

use App\Http\Middleware\CheckPlatformAccess;
use App\Models\Cliente;
use App\Models\DireccionCliente;
use App\Models\Empresa;
use App\Models\Entrega;
use App\Models\EntregaVentaConfirmacion;
use App\Models\EstadoDocumento;
use App\Models\Moneda;
use App\Models\User;
use App\Models\Venta;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

uses(DatabaseTransactions::class);

it('calcula el recorrido desde el almacén a las ventas que faltan', function () {
    $this->withoutMiddleware(CheckPlatformAccess::class);
    Cache::flush();
    Empresa::query()->update(['es_principal' => false]);
    Empresa::withoutEvents(fn() => Empresa::forceCreate([
        'nombre_comercial' => 'Prueba', 'razon_social' => 'Prueba', 'nit' => 'T-1', 'direccion' => 'Calle 1', 'es_principal' => true, 'activo' => true,
        'latitud' => -18.9, 'longitud' => -57.8,
    ]));
    $chofer   = User::factory()->create(['activo' => true]);
    $entrega  = Entrega::withoutEvents(fn() => Entrega::forceCreate(['chofer_id' => $chofer->id, 'fecha_programada' => now()]));
    $cliente  = Cliente::factory()->create();
    $moneda   = Moneda::firstOrCreate(['codigo' => 'BOB'], ['nombre' => 'Boliviano', 'simbolo' => 'Bs']);
    $aprobado = EstadoDocumento::firstOrCreate(['codigo' => 'APROBADO'], ['nombre' => 'Aprobado', 'activo' => true]);
    $anulado  = EstadoDocumento::firstOrCreate(['codigo' => 'ANULADO'], ['nombre' => 'Anulado', 'activo' => true]);
    $venta    = function (float $lat, ?EstadoDocumento $estado = null) use ($entrega, $cliente, $moneda, $aprobado, $chofer) {
        $direccion = DireccionCliente::withoutEvents(fn() => DireccionCliente::forceCreate([
            'cliente_id' => $cliente->id, 'direccion' => 'Calle', 'latitud' => $lat, 'longitud' => -57.7,
        ]));

        return Venta::withoutEvents(fn() => Venta::forceCreate([
            'numero' => 'T-' . uniqid(), 'fecha' => now(), 'cliente_id' => $cliente->id, 'usuario_id' => $chofer->id,
            'moneda_id' => $moneda->id, 'entrega_id' => $entrega->id, 'direccion_cliente_id' => $direccion->id,
            'estado_documento_id' => ($estado ?? $aprobado)->id, 'subtotal' => 1, 'total' => 1,
        ]));
    };
    $a      = $venta(-18.1);
    $b      = $venta(-18.2);
    $juntoB = $venta(-18.2);
    $venta(-18.3, $anulado);
    $visitada = $venta(-18.4);
    EntregaVentaConfirmacion::withoutEvents(fn() => EntregaVentaConfirmacion::forceCreate([
        'entrega_id' => $entrega->id, 'venta_id' => $visitada->id, 'tipo_confirmacion' => 'COMPLETA', 'confirmado_por' => $chofer->id, 'confirmado_en' => now(),
    ]));

    $tramo = fn(int $m) => ['distance' => ['value' => $m], 'duration' => ['value' => 60], 'steps' => [['polyline' => ['points' => "p$m"]]]];
    Http::fake(fn($pedido) => Http::response(['status' => 'OK', 'routes' => [[
        'legs'           => isset($pedido['waypoints']) ? [$tramo(1), $tramo(2), $tramo(3)] : [$tramo(9)],
        'waypoint_order' => isset($pedido['waypoints']) ? [1, 0] : [],
    ]]]));
    $pedir = fn(User $quien, string $extra = '') => $this->actingAs($quien, 'sanctum')->getJson("/api/chofer/entregas/{$entrega->id}/recorrido$extra");

    // Sin la anulada ni la visitada; las del mismo lugar son una parada
    $datos = $pedir($chofer)->assertOk()->json('data');
    $enviado = Http::recorded()[0][0]['waypoints'];
    expect($enviado)->toBe('optimize:true|-18.1,-57.7|-18.2,-57.7')
        ->and($datos['paradas'])->toBe([[$b->id, $juntoB->id], [$a->id]])
        ->and([$datos['distancia_m'], $datos['segundos'], $datos['tramos'], $datos['ida_vuelta']])->toBe([6, 180, ['p1', 'p2', 'p3'], true]);

    expect($this->getJson('/api/chofer/punto-salida')->assertOk()->json('data'))->toBe(['lat' => -18.9, 'lng' => -57.8]);

    // Repetirlo no vuelve a consultar a Google
    $pedir($chofer)->assertOk();
    Http::assertSentCount(1);

    // A una sola venta, aunque ya se haya visitado: solo la ida
    $una = $pedir($chofer, "?venta_id={$visitada->id}")->assertOk()->json('data');
    expect([$una['paradas'], $una['distancia_m'], $una['ida_vuelta']])->toBe([[[$visitada->id]], 9, false]);

    $pedir(User::factory()->create(['activo' => true]))->assertForbidden();
});
