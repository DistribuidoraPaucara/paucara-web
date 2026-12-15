<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Permite que una notificación recurrente o un banner promocione un producto
 * (o combo) y muestre uno de sus tipos de precio. Al tocarlo, la app abre el
 * detalle del producto.
 */
return new class extends Migration
{
    private const TABLAS = ['notificaciones_recurrentes', 'banners_publicitarios'];

    public function up(): void
    {
        foreach (self::TABLAS as $tabla) {
            Schema::table($tabla, function (Blueprint $table) {
                $table->foreignId('producto_id')->nullable()->constrained('productos')->nullOnDelete();
                $table->foreignId('tipo_precio_id')->nullable()->constrained('tipos_precio')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        foreach (self::TABLAS as $tabla) {
            Schema::table($tabla, function (Blueprint $table) {
                $table->dropConstrainedForeignId('tipo_precio_id');
                $table->dropConstrainedForeignId('producto_id');
            });
        }
    }
};
