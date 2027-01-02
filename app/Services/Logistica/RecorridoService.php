<?php

namespace App\Services\Logistica;

use App\Models\Empresa;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/** Camino por calles desde el almacén a las ventas (el mismo criterio que Recorrido.tsx en la web). */
class RecorridoService
{
    /** Límite de paradas por consulta de Google. */
    private const MAX_PARADAS = 25;

    /**
     * El almacén, según los datos de la empresa.
     *
     * @return array{lat: float, lng: float}
     */
    public function salida(): array
    {
        $empresa = Empresa::principal();
        if ($empresa?->latitud === null || $empresa->longitud === null) {
            throw new \DomainException('Falta registrar la ubicación del almacén en los datos de la empresa');
        }

        return ['lat' => $empresa->latitud, 'lng' => $empresa->longitud];
    }

    /**
     * Con un lugar es solo la ida; con varios pasa por todos en el orden más corto y vuelve al almacén.
     *
     * @param  Collection  $ventas  con `direccionCliente` cargada
     * @throws \DomainException con el motivo, para mostrarlo
     */
    public function desdeAlmacen(Collection $ventas): array
    {
        $salida = $this->salida();

        // Una sola parada por lugar: menos paradas, consulta más barata
        $paradas = $ventas
            ->filter(fn($v) => $v->direccionCliente?->latitud && $v->direccionCliente->longitud)
            ->groupBy(fn($v) => "{$v->direccionCliente->latitud},{$v->direccionCliente->longitud}")
            ->sortKeys();

        if ($paradas->isEmpty()) {
            throw new \DomainException('No hay ventas por visitar con ubicación');
        }
        if ($paradas->count() > self::MAX_PARADAS) {
            throw new \DomainException('El recorrido se calcula con hasta ' . self::MAX_PARADAS . " paradas; hay {$paradas->count()}");
        }

        $ruta    = $this->consultar("{$salida['lat']},{$salida['lng']}", $paradas->keys()->all());
        $lugares = $paradas->values();

        return [
            'salida'      => $salida,
            'ida_vuelta'  => $paradas->count() > 1,
            'distancia_m' => $ruta['distancia_m'],
            'segundos'    => $ruta['segundos'],
            'tramos'      => $ruta['tramos'],
            // Las ventas de cada parada, en el orden en que conviene visitarlas
            'paradas'     => array_map(fn($i) => $lugares[$i]->pluck('id')->all(), $ruta['orden']),
        ];
    }

    /** @param string[] $destinos "lat,lng" */
    private function consultar(string $salida, array $destinos): array
    {
        $varios = count($destinos) > 1;

        // Volver a ver el mismo recorrido no se paga dos veces
        return Cache::remember('recorrido:' . md5($salida . '|' . implode('|', $destinos)), now()->addDay(), function () use ($salida, $destinos, $varios) {
            try {
                $datos = Http::timeout(15)->get('https://maps.googleapis.com/maps/api/directions/json', [
                    'origin'      => $salida,
                    'destination' => $varios ? $salida : $destinos[0],
                    'mode'        => 'driving',
                    'key'         => config('services.google_maps.api_key'),
                    ...($varios ? ['waypoints' => 'optimize:true|' . implode('|', $destinos)] : []),
                ])->json();
            } catch (\Illuminate\Http\Client\ConnectionException $e) {
                $datos = ['status' => 'SIN_CONEXION'];
            }

            $estado = $datos['status'] ?? 'SIN_RESPUESTA';
            if ($estado !== 'OK') {
                Log::warning('Google no devolvió el recorrido', ['estado' => $estado, 'detalle' => $datos['error_message'] ?? null]);
                throw new \DomainException(in_array($estado, ['ZERO_RESULTS', 'NOT_FOUND'], true)
                    ? 'Google no encontró un camino que llegue a todos los puntos'
                    : 'No se pudo calcular el recorrido. Intenta de nuevo');
            }

            $tramos = collect($datos['routes'][0]['legs']);

            return [
                'distancia_m' => $tramos->sum('distance.value'),
                'segundos'    => $tramos->sum('duration.value'),
                'tramos'      => $tramos->flatMap(fn($t) => array_column(array_column($t['steps'], 'polyline'), 'points'))->all(),
                'orden'       => $varios ? $datos['routes'][0]['waypoint_order'] : [0],
            ];
        });
    }
}
