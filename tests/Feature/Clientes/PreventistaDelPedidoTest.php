<?php

use App\Models\Cliente;
use App\Models\Empleado;
use App\Models\Proforma;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Role;

uses(DatabaseTransactions::class);

it('un pedido hecho por el cliente no tiene preventista, aunque el cliente tenga uno', function () {
    $usuario = fn(string $rol) => User::factory()->create()
        ->assignRole(Role::firstOrCreate(['name' => $rol, 'guard_name' => 'web']));
    [$fernando, $otro, $dueno] = [$usuario('preventista'), $usuario('preventista'), $usuario('cliente')];

    $empleado = Empleado::withoutEvents(fn() => Empleado::forceCreate([
        'user_id' => $fernando->id, 'codigo_empleado' => 'T-1', 'ci' => 'T-1', 'fecha_ingreso' => today(), 'estado' => 'activo',
    ]));
    $cliente = Cliente::factory()->create(['user_id' => $dueno->id, 'preventista_id' => $empleado->id]);
    $moneda  = DB::table('monedas')->value('id')
        ?? DB::table('monedas')->insertGetId(['codigo' => 'TST', 'nombre' => 'Prueba', 'simbolo' => 'T', 'created_at' => now(), 'updated_at' => now()]);
    $estado = DB::table('estados_logistica')->where(['codigo' => 'PENDIENTE', 'categoria' => 'proforma'])->value('id')
        ?? DB::table('estados_logistica')->insertGetId(['codigo' => 'PENDIENTE', 'nombre' => 'Pendiente', 'categoria' => 'proforma', 'created_at' => now(), 'updated_at' => now()]);
    $pedido = fn(User $creador, ?User $asignado = null) => Proforma::withoutEvents(fn() => Proforma::forceCreate([
        'numero' => 'T-' . uniqid(), 'fecha' => now(), 'subtotal' => 10, 'total' => 10, 'moneda_id' => $moneda,
        'cliente_id' => $cliente->id, 'usuario_creador_id' => $creador->id, 'preventista_id' => $asignado?->id,
        'estado_proforma_id' => $estado,
    ]));

    $delCliente = $pedido($dueno);
    $creado     = $pedido($fernando);
    $asignado   = $pedido($dueno, $fernando);
    $deOtro     = $pedido($fernando, $otro);

    $nombres = Proforma::preventistasDe([$delCliente, $creado, $asignado, $deOtro]);
    expect($nombres[$delCliente->id])->toBeNull()
        ->and($nombres[$creado->id]['id'])->toBe($fernando->id)
        ->and($nombres[$asignado->id]['id'])->toBe($fernando->id)
        ->and($nombres[$deOtro->id]['id'])->toBe($otro->id);

    // El filtro por preventista trae los mismos
    $filtrados = fn(User $u) => Proforma::where('cliente_id', $cliente->id)->delPreventista($u->id)->orderBy('id')->pluck('id')->all();
    expect($filtrados($fernando))->toBe([$creado->id, $asignado->id])
        ->and($filtrados($otro))->toBe([$deOtro->id])
        ->and($filtrados($dueno))->toBe([]);
});
