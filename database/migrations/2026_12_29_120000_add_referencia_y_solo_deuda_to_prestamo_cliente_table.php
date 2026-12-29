<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('prestamo_cliente', function (Blueprint $table) {
            // Número que ya tenía el préstamo antes del sistema; solo informativo
            $table->string('referencia', 100)->nullable();
            // Préstamo antiguo cuyos vacíos ya no estaban en el stock contado: solo suma deuda, no descuenta sin_liquido
            $table->boolean('solo_deuda')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('prestamo_cliente', function (Blueprint $table) {
            $table->dropColumn(['referencia', 'solo_deuda']);
        });
    }
};
