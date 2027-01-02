<?php

use App\Models\AperturaCaja;
use App\Models\Caja;
use App\Models\Cliente;
use App\Models\CuentaPorCobrar;
use App\Models\EstadoDocumento;
use App\Models\Moneda;
use App\Models\Pago;
use App\Models\TipoOperacionCaja;
use App\Models\TipoPago;
use App\Models\User;
use App\Models\Venta;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

beforeEach(function () {
    Http::fake();
    config(['websocket.enabled' => true]);
    $usuario = User::factory()->create(['activo' => true, 'can_access_web' => true]);
    $this->actingAs($usuario);
    $cliente = Cliente::forceCreate(['nombre' => 'Cliente de prueba']);

    $this->venta = Venta::forceCreate([
        'numero' => 'VEN-CREDITO', 'fecha' => now(), 'subtotal' => 100, 'total' => 100,
        'cliente_id' => $cliente->id, 'usuario_id' => $usuario->id, 'requiere_envio' => true,
        'moneda_id' => Moneda::firstOrCreate(['codigo' => 'BOB'], ['nombre' => 'Boliviano', 'simbolo' => 'Bs'])->id,
        'estado_documento_id' => EstadoDocumento::firstOrCreate(['codigo' => 'APROBADO'], ['nombre' => 'APROBADO', 'activo' => true])->id,
        'estado_pago' => 'PENDIENTE', 'monto_pagado' => 0, 'monto_pendiente' => 100,
    ]);
    $this->cuenta = CuentaPorCobrar::create([
        'venta_id' => $this->venta->id, 'cliente_id' => $cliente->id, 'monto_original' => 100,
        'monto_pagado' => 0, 'saldo_pendiente' => 100, 'fecha_vencimiento' => now()->addDays(7), 'estado' => 'PENDIENTE',
    ]);
});

function pagoDeVenta(Venta $venta): array
{
    $venta = $venta->fresh();

    return [$venta->estado_pago, (float) $venta->monto_pagado, (float) $venta->monto_pendiente];
}

it('la venta sigue los pagos y anulaciones de su cuenta', function () {
    $this->cuenta->update(['saldo_pendiente' => 60, 'estado' => 'PARCIAL']);
    expect(pagoDeVenta($this->venta))->toBe(['PARCIAL', 40.0, 60.0]);

    $this->cuenta->update(['saldo_pendiente' => 0, 'estado' => 'PAGADO']);
    expect(pagoDeVenta($this->venta))->toBe(['PAGADO', 100.0, 0.0]);

    $this->cuenta->update(['saldo_pendiente' => 100, 'estado' => 'PENDIENTE']);
    expect(pagoDeVenta($this->venta))->toBe(['PENDIENTE', 0.0, 100.0]);
});

it('avisa a la app al crear la venta y al pagarla', function () {
    $avisos = fn () => Http::recorded(fn ($peticion) => ($peticion['event'] ?? null) === 'venta.actualizada')->count();
    expect($avisos())->toBe(1);

    $this->cuenta->update(['saldo_pendiente' => 60, 'estado' => 'PARCIAL']);
    expect($avisos())->toBe(2);
});

it('anular la cuenta no marca la venta como pagada', function () {
    $this->cuenta->update(['saldo_pendiente' => 0, 'estado' => 'ANULADO']);
    expect(pagoDeVenta($this->venta))->toBe(['PENDIENTE', 0.0, 100.0]);
});

it('pagar y anular desde la web actualiza la venta', function () {
    Gate::before(fn () => true);
    $caja = Caja::forceCreate(['nombre' => 'Caja', 'user_id' => auth()->id(), 'activa' => true]);
    AperturaCaja::forceCreate(['caja_id' => $caja->id, 'user_id' => auth()->id(), 'fecha' => now(), 'monto_apertura' => 0]);
    foreach (['PAGO', 'ANULACION'] as $codigo) {
        TipoOperacionCaja::firstOrCreate(['codigo' => $codigo], ['nombre' => $codigo]);
    }
    $pago = [
        'tipo_pago_id' => TipoPago::firstOrCreate(['codigo' => 'EFECTIVO'], ['nombre' => 'Efectivo'])->id,
        'fecha_pago' => today()->toDateString(), 'numero_recibo' => null, 'numero_transferencia' => null, 'numero_cheque' => null,
    ];

    $this->postJson(route('cuentas-por-cobrar.registrar-pago', $this->cuenta), [...$pago, 'monto' => 40])->assertOk();
    expect(pagoDeVenta($this->venta))->toBe(['PARCIAL', 40.0, 60.0]);

    $this->postJson(route('cuentas-por-cobrar.registrar-pagos', $this->cuenta), [
        'pagos' => [[...$pago, 'monto' => 50], [...$pago, 'monto' => 10]],
    ])->assertOk();
    expect(pagoDeVenta($this->venta))->toBe(['PAGADO', 100.0, 0.0]);

    $this->postJson(route('cuentas-por-cobrar.anular-pago', [$this->cuenta, Pago::where('monto', 40)->sole()]))->assertOk();
    expect(pagoDeVenta($this->venta))->toBe(['PARCIAL', 60.0, 40.0]);
});
