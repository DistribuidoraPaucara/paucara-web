<?php

use App\Services\RutaOptimizer;

$almacen = ['lat' => -18.968231, 'lon' => -57.798904];
$entregas = [
    ['id' => 1, 'cliente_id' => 1, 'lat' => -19.0067, 'lon' => -57.7290, 'peso' => 10], // Puerto Quijarro
    ['id' => 2, 'cliente_id' => 2, 'lat' => -18.9640, 'lon' => -57.8000, 'peso' => 10], // Puerto Suárez
];

test('la ruta sale del almacén, va primero a lo más cercano y regresa', function () use ($almacen, $entregas) {
    $resultado = (new RutaOptimizer($almacen))->obtenerRutaOptimizada($entregas, 1000);

    expect(array_column($resultado['ruta'], 'entrega_id'))->toBe([2, 1])
        ->and($resultado['ruta'][0]['distancia_anterior'])->toBeLessThan(1)
        ->and($resultado['distancia_regreso'])->toBeGreaterThan(7)->toBeLessThan(10)
        ->and($resultado['distancia_total'])->toBeLessThan(20);
});

test('sin ubicación del almacén no inventa un punto de salida', function () use ($entregas) {
    $resultado = (new RutaOptimizer([]))->obtenerRutaOptimizada($entregas, 1000);

    expect($resultado['ruta'][0]['distancia_anterior'])->toEqual(0)
        ->and($resultado['distancia_regreso'])->toEqual(0)
        ->and($resultado['distancia_total'])->toBeLessThan(10);
});
