<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('prestamo_proveedor', function (Blueprint $table) {
            // Número que ya tenía el préstamo antes del sistema; solo informativo
            $table->string('referencia', 100)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('prestamo_proveedor', function (Blueprint $table) {
            $table->dropColumn('referencia');
        });
    }
};
