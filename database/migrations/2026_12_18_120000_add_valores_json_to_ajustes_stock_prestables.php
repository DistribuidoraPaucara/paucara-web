<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Snapshot completo de prestable_stock antes/después del ajuste
     * (sin_liquido, eventos, devueltos y dañadas no tenían columna propia).
     */
    public function up(): void
    {
        Schema::table('ajustes_stock_prestables', function (Blueprint $table) {
            $table->json('valores_antes')->nullable()->after('cantidad_vendida_despues');
            $table->json('valores_despues')->nullable()->after('valores_antes');
        });
    }

    public function down(): void
    {
        Schema::table('ajustes_stock_prestables', function (Blueprint $table) {
            $table->dropColumn(['valores_antes', 'valores_despues']);
        });
    }
};
