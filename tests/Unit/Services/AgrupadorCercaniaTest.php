<?php

use App\Services\Logistica\AgrupadorCercania;

$almacen = [-18.968231, -57.798904];

test('junta las cercanas entre sí y visita primero el grupo más próximo al almacén', function () use ($almacen) {
    $grupos = (new AgrupadorCercania)->agrupar([
        1 => ['lat' => -19.0067, 'lng' => -57.7290], // Puerto Quijarro
        2 => ['lat' => -18.9640, 'lng' => -57.8000], // Puerto Suárez
        3 => ['lat' => -19.0070, 'lng' => -57.7300], // Puerto Quijarro
        4 => ['lat' => -18.9640, 'lng' => -57.8000], // Mismo lugar que la 2
    ], ...$almacen);

    expect($grupos)->toBe([[2, 4], [3, 1]]);
});

test('un punto alejado queda en su propio grupo y sin puntos no hay grupos', function () use ($almacen) {
    $agrupador = new AgrupadorCercania;

    expect($agrupador->agrupar([], ...$almacen))->toBe([])
        ->and($agrupador->agrupar([
            1 => ['lat' => -18.9640, 'lng' => -57.8000],
            2 => ['lat' => -18.3300, 'lng' => -59.7600], // Roboré
        ], ...$almacen))->toBe([[1], [2]]);
});
