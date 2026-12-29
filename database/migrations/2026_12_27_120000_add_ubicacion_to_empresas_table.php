<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('empresas', function (Blueprint $table) {
            $table->double('latitud')->nullable()->comment('Punto de donde salen los pedidos');
            $table->double('longitud')->nullable()->comment('Punto de donde salen los pedidos');
        });

        // Tienda/almacén de Puerto Suárez; después se cambia desde el formulario de la empresa
        DB::table('empresas')->where('es_principal', true)->update([
            'latitud' => -18.968231053565205,
            'longitud' => -57.79890405918077,
        ]);

        Cache::forget('empresa_principal');
    }

    public function down(): void
    {
        Schema::table('empresas', function (Blueprint $table) {
            $table->dropColumn(['latitud', 'longitud']);
        });

        Cache::forget('empresa_principal');
    }
};
