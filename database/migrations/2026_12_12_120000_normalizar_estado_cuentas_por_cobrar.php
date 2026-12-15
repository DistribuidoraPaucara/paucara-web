<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Normaliza el estado de cuentas_por_cobrar a mayúscula y cambia el default a 'PENDIENTE'.
 * Había filas con 'anulado' y 'pendiente' en minúscula.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE cuentas_por_cobrar ALTER COLUMN estado SET DEFAULT 'PENDIENTE'");
        DB::table('cuentas_por_cobrar')
            ->whereRaw('estado <> UPPER(estado)')
            ->update(['estado' => DB::raw('UPPER(estado)')]);
    }

    public function down(): void
    {
        // El cambio de datos no se revierte (no se sabe qué filas estaban en minúscula).
        DB::statement("ALTER TABLE cuentas_por_cobrar ALTER COLUMN estado SET DEFAULT 'pendiente'");
    }
};
