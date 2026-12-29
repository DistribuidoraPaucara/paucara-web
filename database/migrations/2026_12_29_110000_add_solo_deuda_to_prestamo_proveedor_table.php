<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('prestamo_proveedor', function (Blueprint $table) {
            // Préstamo antiguo cuyos vacíos ya estaban contados: solo suma deuda, no sin_liquido
            $table->boolean('solo_deuda')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('prestamo_proveedor', function (Blueprint $table) {
            $table->dropColumn('solo_deuda');
        });
    }
};
