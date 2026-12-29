<?php
namespace App\Services\Logistica;

/**
 * Agrupa puntos que están cerca entre sí y ordena los grupos como un recorrido:
 * empieza por el punto más próximo a la salida y sigue siempre con el más próximo al anterior.
 */
class AgrupadorCercania
{
    /** Distancia máxima, en km, entre el primer punto del grupo y los demás */
    public const RADIO_KM = 1.0;

    /**
     * @param  array<int, array{lat: float, lng: float}>  $puntos  indexados por id
     * @return array<int, array<int, int>> grupos en orden de visita; cada uno con sus ids en orden
     */
    public function agrupar(array $puntos, float $lat, float $lng, float $radioKm = self::RADIO_KM): array
    {
        $grupos = [];
        $actual = ['lat' => $lat, 'lng' => $lng];

        while ($puntos !== []) {
            $semilla = $puntos[$this->masCercano($actual, $puntos)];
            $grupo   = array_filter($puntos, fn ($p) => self::distanciaKm($semilla, $p) <= $radioKm);
            $puntos  = array_diff_key($puntos, $grupo);

            $orden = [];
            while ($grupo !== []) {
                $id      = $this->masCercano($actual, $grupo);
                $actual  = $grupo[$id];
                $orden[] = $id;
                unset($grupo[$id]);
            }
            $grupos[] = $orden;
        }

        return $grupos;
    }

    private function masCercano(array $desde, array $puntos): int
    {
        $mejor = null;
        $min   = INF;
        foreach ($puntos as $id => $p) {
            $d = self::distanciaKm($desde, $p);
            if ($mejor === null || $d < $min) {
                $min   = $d;
                $mejor = $id;
            }
        }

        return $mejor;
    }

    /** Distancia en línea recta (haversine) */
    public static function distanciaKm(array $a, array $b): float
    {
        $dLat = deg2rad($b['lat'] - $a['lat']);
        $dLng = deg2rad($b['lng'] - $a['lng']);
        $h    = sin($dLat / 2) ** 2 + cos(deg2rad($a['lat'])) * cos(deg2rad($b['lat'])) * sin($dLng / 2) ** 2;

        return 6371 * 2 * asin(min(1, sqrt($h)));
    }
}
