<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Borra TODOS los préstamos (clientes, proveedores y eventos) con sus relaciones
 * y reinicia sus ids en 1. Sin --ejecutar solo muestra lo que se borraría.
 *
 * No modifica prestable_stock. No usa TRUNCATE CASCADE a propósito:
 * movimientos_prestables referencia a prestamo_proveedor y se vaciaría entera,
 * incluidos los movimientos de ventas y compras.
 */
class LimpiarPrestamos extends Command
{
    protected $signature = 'prestamos:limpiar
        {--ejecutar : Borra de verdad (sin esta opción solo simula)}
        {--conservar-movimientos : No borra el historial de movimientos generado por los préstamos}
        {--forzar : Continúa aunque el stock tenga cantidades pendientes de devolución}';

    protected $description = 'Elimina todos los préstamos con sus relaciones y reinicia los ids en 1';

    /** De hijas a padres, para respetar las claves foráneas */
    private const TABLAS = [
        'devolucion_cliente_detalle_almacenes',
        'devolucion_proveedor_detalle_almacenes',
        'devolucion_evento_detalle_almacenes',
        'devolucion_cliente_detalle',
        'devolucion_proveedor_detalle',
        'devolucion_evento_detalle',
        'devolucion_cliente_prestamo',
        'devolucion_cliente',
        'devolucion_proveedor',
        'devolucion_evento',
        'prestamo_cliente_almacenes',
        'prestamo_proveedor_almacenes',
        'prestamo_evento_almacenes',
        'prestamo_evento_venta',
        'prestamo_ubicaciones',
        'prestamo_cliente_detalle',
        'prestamo_proveedor_detalle',
        'prestamo_evento_detalle',
        'prestamo_cliente',
        'prestamo_proveedor',
        'prestamo_evento',
    ];

    /** Movimientos de préstamos y devoluciones ("DEVOLUCIO_CLIENTE" se guarda así, sin N) */
    private const PATRON_MOVIMIENTOS = '^(ANULACION_)?(PRESTAMO|DEVOLUCION?)_(CLIENTE|PROVEEDOR|EVENTO)';

    public function handle(): int
    {
        $conexion = DB::connection();
        $this->info("Base de datos: {$conexion->getDatabaseName()} @ {$conexion->getConfig('host')}");

        $borrarMovimientos = ! $this->option('conservar-movimientos');

        $filas = array_map(fn ($tabla) => [$tabla, DB::table($tabla)->count()], self::TABLAS);
        if ($borrarMovimientos) {
            $filas[] = ['movimientos_prestables (solo de préstamos)', $this->movimientos()->count()];
        }
        $this->table(['Tabla', 'Filas a borrar'], $filas);

        $pendientes = DB::table('prestable_stock')
            ->where('cantidad_cliente_deudor', '<>', 0)
            ->orWhere('cantidad_evento_deudor', '<>', 0)
            ->orWhere('cantidad_proveedor_acreedor', '<>', 0)
            ->count();

        if ($pendientes > 0) {
            $this->warn("Hay {$pendientes} registros de stock con cantidades pendientes de devolución.");
            $this->warn('Este comando no corrige el stock: conviene anular o devolver esos préstamos antes.');
        }

        if (! $this->option('ejecutar')) {
            $this->comment('Simulación: no se borró nada. Agregue --ejecutar para borrar.');

            return self::SUCCESS;
        }

        if ($pendientes > 0 && ! $this->option('forzar')) {
            $this->error('Cancelado. Use --forzar para borrar de todas formas.');

            return self::FAILURE;
        }

        if (! $this->confirm('Esto no se puede deshacer. ¿Borrar estos registros?', false)) {
            $this->comment('Cancelado, no se borró nada.');

            return self::FAILURE;
        }

        // En PostgreSQL ALTER SEQUENCE también se revierte si algo falla
        DB::transaction(function () use ($borrarMovimientos) {
            if ($borrarMovimientos) {
                $this->movimientos()->delete();
            }

            foreach (self::TABLAS as $tabla) {
                DB::table($tabla)->delete();
            }

            foreach (self::TABLAS as $tabla) {
                $secuencia = DB::selectOne("SELECT pg_get_serial_sequence(?, 'id') AS nombre", [$tabla])->nombre;
                if ($secuencia) {
                    DB::statement("ALTER SEQUENCE {$secuencia} RESTART WITH 1");
                }
            }
        });

        $this->info('Préstamos eliminados. Los próximos ids empiezan en 1.');

        return self::SUCCESS;
    }

    private function movimientos()
    {
        return DB::table('movimientos_prestables')->whereRaw('referencia_tipo ~ ?', [self::PATRON_MOVIMIENTOS]);
    }
}
