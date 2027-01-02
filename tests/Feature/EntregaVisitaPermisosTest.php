<?php

use App\Http\Middleware\CheckPlatformAccess;
use App\Models\Cliente;
use App\Models\Entrega;
use App\Models\EntregaVentaConfirmacion;
use App\Models\EstadoDocumento;
use App\Models\EstadoLogistica;
use App\Models\Moneda;
use App\Models\User;
use App\Models\Venta;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Spatie\Permission\Models\Role;

uses(DatabaseTransactions::class);

beforeEach(function () {
    $this->withoutMiddleware(CheckPlatformAccess::class);
    $this->estado = fn(string $codigo, string $categoria = 'venta_logistica') => EstadoLogistica::firstOrCreate(
        ['codigo' => $codigo, 'categoria' => $categoria], ['nombre' => $codigo, 'orden' => 1, 'activo' => true]
    );
    foreach (['SIN_ENTREGA', 'SIN_REPORTE', 'PREPARACION_CARGA', 'EN_TRANSITO', 'ENTREGADO', 'RECHAZADO', 'ANULADA'] as $codigo) {
        ($this->estado)($codigo);
    }
    $this->con = function (string $rol) {
        Role::firstOrCreate(['name' => $rol, 'guard_name' => 'web']);
        $usuario = User::factory()->create(['activo' => true]);
        $usuario->assignRole($rol);

        return $usuario;
    };
    $this->venta = function (string $entregaEn, string $documento = 'APROBADO') {
        $chofer  = User::factory()->create(['activo' => true]);
        $entrega = Entrega::withoutEvents(fn() => Entrega::forceCreate([
            'chofer_id' => $chofer->id, 'fecha_programada' => now(), 'estado_entrega_id' => ($this->estado)($entregaEn, 'entrega')->id,
        ]));

        return Venta::withoutEvents(fn() => Venta::forceCreate([
            'numero' => 'T-' . uniqid(), 'fecha' => now(), 'cliente_id' => Cliente::factory()->create()->id, 'usuario_id' => $chofer->id,
            'moneda_id' => Moneda::firstOrCreate(['codigo' => 'BOB'], ['nombre' => 'Boliviano', 'simbolo' => 'Bs'])->id,
            'entrega_id' => $entrega->id, 'subtotal' => 1, 'total' => 1,
            'estado_documento_id' => EstadoDocumento::firstOrCreate(['codigo' => $documento], ['nombre' => $documento, 'activo' => true])->id,
            'estado_logistico_id' => ($this->estado)('ENTREGADO')->id,
        ]));
    };
    $this->visita = fn(Venta $venta, string $tipo) => EntregaVentaConfirmacion::withoutEvents(fn() => EntregaVentaConfirmacion::forceCreate([
        'entrega_id' => $venta->entrega_id, 'venta_id' => $venta->id, 'tipo_confirmacion' => $tipo, 'confirmado_por' => $venta->usuario_id, 'confirmado_en' => now(),
    ]));
    $this->eliminar = fn(User $quien, EntregaVentaConfirmacion $visita) => $this->actingAs($quien, 'sanctum')
        ->deleteJson("/api/chofer/ventas/{$visita->venta_id}/confirmaciones/{$visita->id}");
});

it('solo deja editar y eliminar a choferes y administradores', function () {
    $visita = ($this->visita)(($this->venta)('EN_TRANSITO'), 'COMPLETA');

    foreach (['preventista', 'cajero', 'cliente'] as $rol) {
        $usuario = ($this->con)($rol);
        ($this->eliminar)($usuario, $visita)->assertForbidden();
        $this->actingAs($usuario, 'sanctum')->putJson("/api/chofer/confirmaciones/{$visita->id}", ['tipo_confirmacion' => 'RECHAZADO'])->assertForbidden();
    }
    expect($visita->fresh()->tipo_confirmacion)->toBe('COMPLETA');

    foreach (['chofer', 'admin', 'Super Admin'] as $rol) {
        $usuario = ($this->con)($rol);
        $this->actingAs($usuario, 'sanctum')->putJson("/api/chofer/confirmaciones/{$visita->id}", ['tipo_confirmacion' => 'RECHAZADO'])->assertOk();
        ($this->eliminar)($usuario, ($this->visita)(($this->venta)('EN_TRANSITO'), 'COMPLETA'))->assertOk()->assertJson(['success' => true]);
    }
});

it('al eliminar deja la venta como estaba antes de la visita', function () {
    $chofer = ($this->con)('chofer');
    $queda  = fn(Venta $venta) => $venta->fresh()->estadoLogistica->only(['codigo', 'categoria']);

    // Queda la visita anterior
    $venta = ($this->venta)('EN_TRANSITO');
    $antes = ($this->visita)($venta, 'RECHAZADO');
    ($this->eliminar)($chofer, ($this->visita)($venta, 'COMPLETA'))->assertOk();
    expect($queda($venta))->toBe(['codigo' => 'RECHAZADO', 'categoria' => 'venta_logistica']);

    // Sin visitas, según su entrega
    ($this->eliminar)($chofer, $antes)->assertOk();
    expect($queda($venta))->toBe(['codigo' => 'EN_TRANSITO', 'categoria' => 'venta_logistica']);

    $cerrada = ($this->venta)('ENTREGADO');
    ($this->eliminar)($chofer, ($this->visita)($cerrada, 'COMPLETA'))->assertOk();
    expect($queda($cerrada)['codigo'])->toBe('SIN_REPORTE');

    // La anulada no cambia
    $anulada = ($this->venta)('EN_TRANSITO', 'ANULADO');
    ($this->eliminar)($chofer, ($this->visita)($anulada, 'COMPLETA'))->assertOk();
    expect($queda($anulada)['codigo'])->toBe('ENTREGADO');
});
