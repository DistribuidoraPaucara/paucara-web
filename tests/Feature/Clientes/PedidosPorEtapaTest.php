<?php

use App\Models\Cliente;
use App\Models\Proforma;
use App\Models\User;
use App\Models\Venta;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

uses(DatabaseTransactions::class);

beforeEach(function () {
    $rol           = Role::firstOrCreate(['name' => 'cliente', 'guard_name' => 'web']);
    $this->dueno   = User::factory()->create(['activo' => true, 'can_access_web' => true, 'can_access_mobile' => true])->assignRole($rol);
    $this->cliente = Cliente::factory()->create(['user_id' => $this->dueno->id]);
    $moneda        = DB::table('monedas')->value('id')
        ?? DB::table('monedas')->insertGetId(['codigo' => 'TST', 'nombre' => 'Prueba', 'simbolo' => 'T', 'created_at' => now(), 'updated_at' => now()]);

    $estado = function (string $tabla, string $codigo, array $mas = []) {
        return DB::table($tabla)->where(['codigo' => $codigo, ...$mas])->value('id')
            ?? DB::table($tabla)->insertGetId(['codigo' => $codigo, 'nombre' => $codigo, ...$mas, 'created_at' => now(), 'updated_at' => now()]);
    };

    // Sin eventos: solo importan las filas
    $this->pedido = fn(string $codigo, ?string $logistico = null, string $documento = 'APROBADO', ?string $visita = null, ?Cliente $de = null) =>
        DB::transaction(function () use ($codigo, $logistico, $documento, $visita, $de, $estado, $moneda) {
            $cliente  = $de ?? $this->cliente;
            $numero   = 'T-' . uniqid();
            $comun    = ['numero' => $numero, 'fecha' => now(), 'subtotal' => 10, 'total' => 10, 'cliente_id' => $cliente->id, 'moneda_id' => $moneda];
            $proforma = Proforma::withoutEvents(fn() => Proforma::forceCreate([
                ...$comun,
                'usuario_creador_id' => $this->dueno->id,
                'estado_proforma_id' => $estado('estados_logistica', $codigo, ['categoria' => 'proforma']),
            ]));
            if ($logistico) {
                $venta = Venta::withoutEvents(fn() => Venta::forceCreate([
                    ...$comun,
                    'usuario_id'          => $this->dueno->id,
                    'proforma_id'         => $proforma->id,
                    'estado_logistico_id' => $estado('estados_logistica', $logistico, ['categoria' => 'venta_logistica']),
                    'estado_documento_id' => $estado('estados_documento', $documento),
                ]));
                if ($visita) {
                    DB::table('entregas_venta_confirmaciones')->insert(['entrega_id' => DB::table('entregas')->insertGetId(['created_at' => now(), 'updated_at' => now()]), 'venta_id' => $venta->id, 'tipo_entrega' => $visita, 'created_at' => now(), 'updated_at' => now()]);
                }
            }

            return $proforma->id;
        });

    // Compra directa: sin pedido ni entrega
    $this->directa = fn() => Venta::withoutEvents(fn() => Venta::forceCreate([
        'numero'              => 'T-' . uniqid(),
        'fecha'               => now(),
        'subtotal'            => 10,
        'total'               => 10,
        'cliente_id'          => $this->cliente->id,
        'moneda_id'           => $moneda,
        'usuario_id'          => $this->dueno->id,
        'estado_logistico_id' => $estado('estados_logistica', 'SIN_ENTREGA', ['categoria' => 'venta_logistica']),
        'estado_documento_id' => $estado('estados_documento', 'APROBADO'),
    ]));
});

it('filtra y cuenta las compras del cliente por etapa', function () {
    $p        = $this->pedido;
    $esperado = [
        'por_aprobar'  => [],
        'preparando'   => [$p('CONVERTIDA', 'SIN_ENTREGA'), $p('CONVERTIDA', 'PREPARACION_CARGA')],
        'por_retirar'  => [$p('CONVERTIDA', 'PENDIENTE_RETIRO')],
        'en_transito'  => [$p('CONVERTIDA', 'EN_TRANSITO'), $p('CONVERTIDA', 'SIN_REPORTE')],
        'entregado'    => [$p('CONVERTIDA', 'ENTREGADO'), $p('CONVERTIDA', 'SIN_REPORTE', visita: 'COMPLETA')],
        'con_problema' => [$p('CONVERTIDA', 'ENTREGADO', 'ANULADO')],
    ];
    $p('PENDIENTE');                                                        // todavía no es compra
    $p('CONVERTIDA', 'EN_TRANSITO', de: Cliente::factory()->create()); // de otro
    ($this->directa)();                                                     // solo sale en Todas

    Sanctum::actingAs($this->dueno);
    foreach ($esperado as $etapa => $pedidos) {
        $lista = $this->getJson("/api/ventas?todas_fechas=1&etapa={$etapa}")->assertOk()->json('data');
        expect(collect($lista)->pluck('proforma_id')->sort()->values()->all())->toBe($pedidos);
    }

    // Atrasadas: de ayer y sin terminar. La entregada y la anulada no cuentan
    $ayer = [$esperado['en_transito'][0], $esperado['entregado'][0], $esperado['con_problema'][0]];
    Proforma::whereKey($ayer)->update(['fecha_entrega_solicitada' => today()->subDay()]);
    $this->getJson('/api/ventas?todas_fechas=1&etapa=atrasados')->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.proforma_id', $ayer[0]);

    $this->getJson('/api/ventas?todas_fechas=1')->assertOk()
        ->assertJsonPath('total', 9)
        ->assertJsonPath('por_etapa', [...array_map('count', $esperado), 'atrasados' => 1]);
});

it('filtra y cuenta los pedidos del cliente por etapa', function () {
    $p        = $this->pedido;
    $esperado = [
        'por_aprobar'  => [$p('PENDIENTE')],
        'preparando'   => [$p('CONVERTIDA', 'SIN_ENTREGA'), $p('CONVERTIDA', 'PREPARACION_CARGA'), $p('CONVERTIDA', 'SIN_ENTREGA', visita: 'CON_NOVEDAD')],
        'por_retirar'  => [$p('CONVERTIDA', 'PENDIENTE_RETIRO')],
        'en_transito'  => [$p('CONVERTIDA', 'EN_TRANSITO'), $p('CONVERTIDA', 'SIN_REPORTE')],
        'entregado'    => [$p('CONVERTIDA', 'ENTREGADO'), $p('CONVERTIDA', 'SIN_REPORTE', visita: 'COMPLETA')],
        'con_problema' => [$p('RECHAZADA'), $p('CONVERTIDA', 'ENTREGADO', 'ANULADO'), $p('CONVERTIDA', 'RECHAZADO')],
    ];
    $p('PENDIENTE', de: Cliente::factory()->create()); // de otro: no cuenta

    Sanctum::actingAs($this->dueno);
    foreach ($esperado as $etapa => $ids) {
        $lista = $this->getJson("/api/proformas?etapa={$etapa}")->assertOk()->json('data');
        expect(collect($lista)->pluck('id')->sort()->values()->all())->toBe($ids);
    }

    // Con esto la tarjeta dice "Entregado", igual que el filtro
    $recibidos = $this->getJson('/api/proformas?etapa=entregado')->json('data');
    expect(collect($recibidos)->pluck('venta.confirmaciones.*.tipo_entrega')->flatten()->all())
        ->toBe(['COMPLETA']);

    // Lo que pide el resumen del pedido para avisar de los previos
    Proforma::whereKey($esperado['por_aprobar'][0])->update(['fecha_entrega_solicitada' => today()->addDay()]);
    Proforma::whereKey($esperado['por_retirar'][0])->update(['fecha_entrega_solicitada' => today()->subDay()]);
    $previos = $this->getJson("/api/proformas?per_page=50&cliente_id={$this->cliente->id}&fecha_entrega_solicitada_desde=" . today()->toDateString())
        ->assertOk()->json('data');
    expect(collect($previos)->pluck('id'))->toContain($esperado['por_aprobar'][0])
        ->not->toContain($esperado['por_retirar'][0]);

    // Atrasados: de ayer y sin terminar. Los entregados y rechazados no cuentan
    Proforma::whereKey([$esperado['entregado'][0], $esperado['con_problema'][0]])->update(['fecha_entrega_solicitada' => today()->subDay()]);
    $this->getJson('/api/proformas?etapa=atrasados')->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $esperado['por_retirar'][0]);

    $stats = $this->getJson('/api/proformas/estadisticas')->assertOk()->json('data');
    expect($stats['por_etapa'])->toBe(array_map('count', $esperado))
        ->and($stats['total'])->toBe(12)
        ->and($stats['atrasados'])->toBe(1);

    $this->getJson('/api/proformas?etapa=inventada')->assertUnprocessable();
});
