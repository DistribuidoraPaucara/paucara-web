<?php

use App\Models\Cliente;
use App\Models\Proforma;
use App\Models\User;
use App\Services\Notifications\DatabaseNotificationService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Spatie\Permission\Models\Role;

uses(DatabaseTransactions::class);

beforeEach(function () {
    Http::fake();
    $this->con = function (string $rol) {
        Role::firstOrCreate(['name' => $rol, 'guard_name' => 'web']);

        return User::factory()->create(['activo' => true, 'can_access_web' => true, 'can_access_mobile' => true])->assignRole($rol);
    };
    $estado = fn(string $codigo) => DB::table('estados_logistica')->where(['codigo' => $codigo, 'categoria' => 'proforma'])->value('id')
        ?? DB::table('estados_logistica')->insertGetId(['codigo' => $codigo, 'nombre' => $codigo, 'categoria' => 'proforma', 'created_at' => now(), 'updated_at' => now()]);
    // Proforma::rechazar() usa el 3
    DB::table('estados_logistica')->updateOrInsert(['id' => 3], ['codigo' => 'RECHAZADA', 'nombre' => 'Rechazada', 'categoria' => 'proforma']);
    $moneda = DB::table('monedas')->value('id')
        ?? DB::table('monedas')->insertGetId(['codigo' => 'TST', 'nombre' => 'Prueba', 'simbolo' => 'T', 'created_at' => now(), 'updated_at' => now()]);

    $this->dueno   = ($this->con)('cliente');
    $this->cliente = Cliente::factory()->create(['user_id' => $this->dueno->id]);
    $this->pedido  = fn(string $codigo = 'PENDIENTE') => Proforma::withoutEvents(fn() => Proforma::forceCreate([
        'numero' => 'T-' . uniqid(), 'fecha' => now(), 'subtotal' => 10, 'total' => 10, 'cliente_id' => $this->cliente->id, 'moneda_id' => $moneda,
        'usuario_creador_id' => $this->dueno->id, 'estado_proforma_id' => $estado($codigo),
    ]));
    $this->anular = fn(User $quien, Proforma $pedido) => $this->actingAs($quien, 'sanctum')
        ->postJson("/api/proformas/{$pedido->id}/rechazar", ['comentario' => 'Me equivoqué']);
});

it('el cliente anula su pedido y se entera la empresa, no él', function () {
    $preventista = ($this->con)('preventista');
    $avisados    = [];
    $this->mock(DatabaseNotificationService::class)->shouldReceive('create')->andReturnUsing(function ($ids, $tipo, $datos) use (&$avisados) {
        $avisados = $ids;

        return true;
    });
    $pedido = ($this->pedido)();

    ($this->anular)($this->dueno, $pedido)->assertOk();
    $pedido = $pedido->fresh();
    expect($pedido->estado)->toBe('RECHAZADA')
        ->and($pedido->observaciones_rechazo)->toBe('Anulado por el cliente: Me equivoqué')
        ->and($avisados)->toContain($preventista->id)->not->toContain($this->dueno->id);

    // Una vez anulado no se repite
    ($this->anular)($this->dueno, $pedido)->assertStatus(400);
});

it('preventistas y administradores rechazan', function (string $rol) {
    $pedido = ($this->pedido)();
    ($this->anular)(($this->con)($rol), $pedido)->assertOk();
    expect($pedido->fresh()->observaciones_rechazo)->toBe('Me equivoqué');
})->with(['preventista', 'admin', 'Super Admin']);

it('nadie más puede, ni otro cliente', function () {
    $pedido = ($this->pedido)();
    $otro   = ($this->con)('cliente');
    Cliente::factory()->create(['user_id' => $otro->id]);
    foreach ([$otro, ($this->con)('cliente'), ($this->con)('chofer'), ($this->con)('cajero')] as $quien) {
        ($this->anular)($quien, $pedido)->assertForbidden();
    }
    expect($pedido->fresh()->estado)->toBe('PENDIENTE');
});

it('un pedido que ya es venta no se anula', function () {
    ($this->anular)($this->dueno, ($this->pedido)('CONVERTIDA'))->assertStatus(400);
});
