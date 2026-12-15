<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Referencia del cierre: transferencias/QR netas (van al banco) y total esperado
     * (efectivo esperado + transferencias). monto_esperado sigue siendo SOLO efectivo.
     */
    public function up(): void
    {
        Schema::table('cierres_caja', function (Blueprint $table) {
            if (! Schema::hasColumn('cierres_caja', 'monto_transferencias')) {
                $table->decimal('monto_transferencias', 15, 2)->nullable()->after('monto_esperado');
            }
            if (! Schema::hasColumn('cierres_caja', 'monto_total_esperado')) {
                $table->decimal('monto_total_esperado', 15, 2)->nullable()->after('monto_transferencias');
            }
        });
    }

    public function down(): void
    {
        Schema::table('cierres_caja', function (Blueprint $table) {
            foreach (['monto_total_esperado', 'monto_transferencias'] as $columna) {
                if (Schema::hasColumn('cierres_caja', $columna)) {
                    $table->dropColumn($columna);
                }
            }
        });
    }
};
