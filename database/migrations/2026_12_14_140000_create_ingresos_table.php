<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Ingresos manuales de caja (mismo esquema que egresos, en sentido contrario).
 * Cada línea puede cobrarse en efectivo y/o transferencia/QR; si el usuario tiene caja abierta
 * se crea un movimiento_caja positivo por cada medio, enlazado con ingreso_id.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ingresos', function (Blueprint $table) {
            $table->id();
            $table->string('numero')->unique(); // INGR20261214-0001
            $table->foreignId('tipo_operacion_caja_id')->constrained('tipo_operacion_caja');
            $table->foreignId('estado_documento_id')->constrained('estados_documento');
            $table->foreignId('usuario_id')->constrained('users');
            $table->date('fecha');
            $table->text('descripcion')->nullable();
            $table->decimal('total', 12, 2);
            $table->decimal('total_efectivo', 12, 2)->default(0);
            $table->decimal('total_transferencia', 12, 2)->default(0);
            $table->text('observaciones')->nullable();
            $table->timestamps();

            $table->index('fecha');
        });

        Schema::create('detalle_ingresos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ingreso_id')->constrained('ingresos')->cascadeOnDelete();
            $table->foreignId('tipo_operacion_caja_id')->constrained('tipo_operacion_caja');
            $table->string('concepto');
            $table->decimal('monto_efectivo', 12, 2)->default(0);
            $table->decimal('monto_transferencia', 12, 2)->default(0);
            $table->decimal('subtotal', 12, 2);
            $table->timestamps();
        });

        Schema::table('movimientos_caja', function (Blueprint $table) {
            $table->foreignId('ingreso_id')->nullable()->constrained('ingresos')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('movimientos_caja', function (Blueprint $table) {
            $table->dropConstrainedForeignId('ingreso_id');
        });
        Schema::dropIfExists('detalle_ingresos');
        Schema::dropIfExists('ingresos');
    }
};
