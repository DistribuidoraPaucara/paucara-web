<?php

namespace App\Services\Notifications;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

/**
 * Arma los avisos de préstamos y devoluciones de prestables (cliente, evento, proveedor).
 *
 * Un solo lugar construye título, mensaje y destinatarios. El mismo texto se guarda
 * en la bandeja (BD) y viaja en el evento WebSocket, así web y app muestran lo mismo:
 *
 *   🔄 Devolución #1 · Préstamo #2 · CLIENTE GENERAL
 *   Devolvió 13 unid.: 1× Paceña 710, 12× EMB-Paceña 710 · Préstamo devuelto por completo · Registró: CRISTIAN CHOFER
 *
 * Cada método devuelve ['event' => string, 'data' => array, 'user_ids' => int[]].
 */
class PrestamoAvisos
{
    /** Roles que siempre ven los movimientos de préstamos. */
    public const ROLES_STAFF = ['admin', 'cajero', 'manager'];

    /** Máximo de ítems listados en el mensaje; el resto se resume como "+N más". */
    private const MAX_ITEMS = 4;

    // ─────────────────────────────────────────────────────────
    // Préstamos
    // ─────────────────────────────────────────────────────────

    /** @param 'cliente'|'evento'|'proveedor' $tipo */
    public static function prestamoCreado(string $tipo, Model $prestamo): array
    {
        $prestamo->loadMissing(['detalles.prestable', 'creador', 'chofer']);

        $items    = self::itemsPrestamo($prestamo);
        $unidades = array_sum(array_column($items, 'cantidad'));
        $chofer   = $prestamo->chofer?->name;

        $titulo  = "🎁 Préstamo #{$prestamo->id} · " . self::contraparte($tipo, $prestamo);
        $mensaje = self::unir([
            "{$unidades} unid.: " . self::resumenItems($items),
            $chofer ? "Chofer: {$chofer}" : null,
            'Registró: ' . ($prestamo->creador?->name ?? 'Sistema'),
        ]);

        return [
            'event'    => "prestamo.{$tipo}.creado",
            'data'     => self::datosPrestamo($tipo, $prestamo, $items, $unidades) + [
                'titulo'         => $titulo,
                'mensaje'        => $mensaje,
                'creador_nombre' => $prestamo->creador?->name ?? 'Sistema',
            ],
            'user_ids' => self::destinatariosPrestamo($tipo, $prestamo),
        ];
    }

    /** @param 'cliente'|'evento'|'proveedor' $tipo */
    public static function prestamoAnulado(string $tipo, Model $prestamo, ?string $razon = null): array
    {
        $prestamo->loadMissing(['detalles.prestable', 'creador', 'chofer']);

        $items    = self::itemsPrestamo($prestamo);
        $unidades = array_sum(array_column($items, 'cantidad'));
        $anulador = auth()->user()?->name ?? 'Sistema';

        $titulo  = "❌ Préstamo #{$prestamo->id} anulado · " . self::contraparte($tipo, $prestamo);
        $mensaje = self::unir([
            "{$unidades} unid.: " . self::resumenItems($items),
            $razon ? "Motivo: {$razon}" : null,
            "Anuló: {$anulador}",
        ]);

        return [
            'event'    => "prestamo.{$tipo}.anulado",
            'data'     => self::datosPrestamo($tipo, $prestamo, $items, $unidades) + [
                'titulo'          => $titulo,
                'mensaje'         => $mensaje,
                'razon_anulacion' => $razon,
                'anulador_id'     => auth()->id(),
                'anulador_nombre' => $anulador,
            ],
            'user_ids' => array_merge(self::destinatariosPrestamo($tipo, $prestamo), [auth()->id()]),
        ];
    }

    // ─────────────────────────────────────────────────────────
    // Devoluciones
    // ─────────────────────────────────────────────────────────

    /** @param 'cliente'|'evento'|'proveedor' $tipo */
    public static function devolucionRegistrada(string $tipo, Model $devolucion): array
    {
        $prestamo = self::prestamoDe($tipo, $devolucion);
        $devolucion->loadMissing(['detalles.prestable', 'creador']);

        $items     = self::itemsDevolucion($devolucion);
        $devueltas = array_sum(array_column($items, 'cantidad'));
        $danadas   = array_sum(array_column($items, 'danada'));
        $pendiente = self::unidadesPendientes($prestamo);
        $registro  = $devolucion->creador?->name ?? auth()->user()?->name ?? 'Sistema';

        $titulo  = "🔄 Devolución #{$devolucion->id} · Préstamo #{$prestamo->id} · " . self::contraparte($tipo, $prestamo);
        $mensaje = self::unir([
            "Devolvió {$devueltas} unid.: " . self::resumenItems($items),
            $danadas > 0 ? "{$danadas} dañadas" : null,
            self::textoSaldo($pendiente),
            "Registró: {$registro}",
        ]);

        return [
            'event'    => "devolucion.{$tipo}.registrada",
            'data'     => self::datosDevolucion($tipo, $devolucion, $prestamo, $items, $devueltas, $danadas, $pendiente) + [
                'titulo'         => $titulo,
                'mensaje'        => $mensaje,
                'registrado_por' => $registro,
            ],
            'user_ids' => self::destinatariosDevolucion($prestamo, $devolucion),
        ];
    }

    /** @param 'cliente'|'evento'|'proveedor' $tipo */
    public static function devolucionAnulada(string $tipo, Model $devolucion, ?string $razon = null): array
    {
        $prestamo = self::prestamoDe($tipo, $devolucion);
        $devolucion->loadMissing(['detalles.prestable']);

        $items     = self::itemsDevolucion($devolucion);
        $devueltas = array_sum(array_column($items, 'cantidad'));
        $danadas   = array_sum(array_column($items, 'danada'));
        $pendiente = self::unidadesPendientes($prestamo);
        $anulador  = auth()->user()?->name ?? 'Sistema';

        $titulo  = "⚠️ Devolución #{$devolucion->id} anulada · Préstamo #{$prestamo->id} · " . self::contraparte($tipo, $prestamo);
        $mensaje = self::unir([
            "Revierte {$devueltas} unid.: " . self::resumenItems($items),
            self::textoSaldo($pendiente),
            $razon ? "Motivo: {$razon}" : null,
            "Anuló: {$anulador}",
        ]);

        return [
            'event'    => "devolucion.{$tipo}.anulada",
            'data'     => self::datosDevolucion($tipo, $devolucion, $prestamo, $items, $devueltas, $danadas, $pendiente) + [
                'titulo'          => $titulo,
                'mensaje'         => $mensaje,
                'razon_anulacion' => $razon,
                'anulado_por'     => $anulador,
            ],
            'user_ids' => array_merge(self::destinatariosDevolucion($prestamo, $devolucion), [auth()->id()]),
        ];
    }

    // ─────────────────────────────────────────────────────────
    // Datos
    // ─────────────────────────────────────────────────────────

    private static function datosPrestamo(string $tipo, Model $prestamo, array $items, int $unidades): array
    {
        return [
            'tipo'             => "prestamo_{$tipo}",
            'id'               => $prestamo->id,
            'prestamo_id'      => $prestamo->id,
            'contraparte'      => self::contraparte($tipo, $prestamo),
            'cliente_id'       => $prestamo->cliente_id ?? null,
            'cliente_nombre'   => $prestamo->cliente?->nombre,
            'nombre_evento'    => $prestamo->nombre_evento ?? null,
            'proveedor_id'     => $prestamo->proveedor_id ?? null,
            'proveedor_nombre' => $tipo === 'proveedor' ? $prestamo->proveedor?->nombre : null,
            'chofer_nombre'    => $prestamo->chofer?->name,
            'estado'           => $prestamo->estado,
            'cantidad'         => $unidades,
            'cantidad_items'   => count($items),
            'items'            => $items,
            'fecha'            => now()->toIso8601String(),
        ];
    }

    private static function datosDevolucion(
        string $tipo,
        Model $devolucion,
        Model $prestamo,
        array $items,
        int $devueltas,
        int $danadas,
        ?int $pendiente
    ): array {
        return [
            'tipo'               => "devolucion_{$tipo}",
            'id'                 => $devolucion->id,
            'devolucion_id'      => $devolucion->id,
            'prestamo_id'        => $prestamo->id,
            'contraparte'        => self::contraparte($tipo, $prestamo),
            'cliente_nombre'     => $prestamo->cliente?->nombre,
            'nombre_evento'      => $prestamo->nombre_evento ?? null,
            'proveedor_nombre'   => $tipo === 'proveedor' ? $prestamo->proveedor?->nombre : null,
            'estado_prestamo'    => $prestamo->estado,
            'cantidad_devuelto'  => $devueltas,
            'cantidad_danada'    => $danadas,
            'unidades_pendientes'=> $pendiente,
            'cantidad_items'     => count($items),
            'items'              => $items,
            'fecha'              => now()->toIso8601String(),
        ];
    }

    /** @return array<int, array{prestable_id:int|null, nombre:string, cantidad:int}> */
    private static function itemsPrestamo(Model $prestamo): array
    {
        return ($prestamo->detalles ?? collect())->map(fn ($d) => [
            'prestable_id' => $d->prestable_id,
            'nombre'       => $d->prestable?->nombre ?? 'Prestable',
            'cantidad'     => (int) $d->cantidad_prestada,
        ])->values()->all();
    }

    /** @return array<int, array{nombre:string, cantidad:int, danada:int}> */
    private static function itemsDevolucion(Model $devolucion): array
    {
        return ($devolucion->detalles ?? collect())->map(fn ($d) => [
            'nombre'   => $d->prestable?->nombre ?? 'Prestable',
            'cantidad' => (int) $d->cantidad_devuelta,
            'danada'   => (int) ($d->cantidad_dañada_total ?? 0),
        ])->values()->all();
    }

    /** "1× Paceña 710, 12× EMB-Paceña 710 (2 dañadas), +3 más" */
    private static function resumenItems(array $items): string
    {
        if (empty($items)) {
            return 'sin ítems';
        }

        $partes = array_map(function ($i) {
            $danada = ($i['danada'] ?? 0) > 0 ? " ({$i['danada']} dañadas)" : '';
            return "{$i['cantidad']}× {$i['nombre']}{$danada}";
        }, array_slice($items, 0, self::MAX_ITEMS));

        $resto = count($items) - self::MAX_ITEMS;
        if ($resto > 0) {
            $partes[] = "+{$resto} más";
        }

        return implode(', ', $partes);
    }

    /**
     * Unidades que el préstamo aún debe: prestadas − (devueltas + dañadas) de las
     * devoluciones no anuladas. null si no se puede calcular.
     */
    private static function unidadesPendientes(Model $prestamo): ?int
    {
        try {
            $prestamo->unsetRelation('detalles');
            $prestamo->load('detalles.devolucionDetalles');

            $pendiente = 0;
            foreach ($prestamo->detalles as $detalle) {
                $cerradas = $detalle->devolucionDetalles
                    ->filter(fn ($dd) => self::devolucionVigente($dd))
                    ->sum(fn ($dd) => (int) $dd->cantidad_devuelta + (int) ($dd->cantidad_dañada_total ?? 0));
                $pendiente += max(0, (int) $detalle->cantidad_prestada - $cerradas);
            }

            return $pendiente;
        } catch (\Throwable) {
            return null;
        }
    }

    /** Una línea de devolución cuenta si su devolución no está anulada. */
    private static function devolucionVigente(Model $detalleDevolucion): bool
    {
        foreach (['devolucion', 'devolucionEvento'] as $rel) {
            if (method_exists($detalleDevolucion, $rel)) {
                return strtoupper((string) $detalleDevolucion->{$rel}?->estado) !== 'ANULADA';
            }
        }

        return true;
    }

    private static function textoSaldo(?int $pendiente): ?string
    {
        return match (true) {
            $pendiente === null => null,
            $pendiente === 0    => 'Préstamo devuelto por completo',
            default             => "Pendiente: {$pendiente} unid.",
        };
    }

    private static function contraparte(string $tipo, Model $prestamo): string
    {
        return trim(match ($tipo) {
            'evento'    => 'Evento ' . ($prestamo->nombre_evento ?: ($prestamo->cliente?->nombre ?? '')),
            'proveedor' => 'Proveedor ' . ($prestamo->proveedor?->nombre ?? ''),
            default     => $prestamo->cliente?->nombre ?? 'Cliente',
        });
    }

    private static function prestamoDe(string $tipo, Model $devolucion): Model
    {
        $rel = match ($tipo) {
            'evento'    => 'prestamoEvento',
            'proveedor' => 'prestamoProveedor',
            default     => 'prestamoCliente',
        };

        // PrestamoProveedor no tiene relación cliente
        $devolucion->loadMissing($tipo === 'proveedor' ? "{$rel}.proveedor" : "{$rel}.cliente");

        return $devolucion->{$rel};
    }

    // ─────────────────────────────────────────────────────────
    // Destinatarios
    // ─────────────────────────────────────────────────────────

    /** Staff + creador + chofer + usuario del cliente/proveedor. */
    private static function destinatariosPrestamo(string $tipo, Model $prestamo): array
    {
        return [
            ...self::staffIds(),
            $prestamo->created_by,
            $prestamo->chofer_id ?? null,
            $tipo === 'proveedor' ? $prestamo->proveedor?->user_id : $prestamo->cliente?->user_id,
        ];
    }

    /** Staff + creador del préstamo + choferes + quien registró la devolución. */
    private static function destinatariosDevolucion(Model $prestamo, Model $devolucion): array
    {
        return [
            ...self::staffIds(),
            $prestamo->created_by,
            $prestamo->chofer_id ?? null,
            $devolucion->chofer_id ?? null,
            $devolucion->created_by,
        ];
    }

    private static function staffIds(): array
    {
        return User::whereHas('roles', fn ($q) => $q->whereIn('name', [
            ...self::ROLES_STAFF,
            ...array_map('ucfirst', self::ROLES_STAFF),
        ]))->where('activo', true)->pluck('id')->all();
    }

    /** Limpia ids: sin nulos ni repetidos, solo usuarios activos. */
    public static function usuariosActivos(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', array_filter($ids)))));

        return empty($ids) ? [] : User::whereIn('id', $ids)->where('activo', true)->pluck('id')->all();
    }

    private static function unir(array $partes): string
    {
        return implode(' · ', array_filter($partes, fn ($p) => $p !== null && $p !== ''));
    }
}
