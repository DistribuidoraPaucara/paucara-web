<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Reparto por almacén de cada devolución a proveedor (igual que clientes y eventos).
 * Permite descontar del almacén donde se recibió el préstamo y revertirlo al anular.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('devolucion_proveedor_detalle_almacenes', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('devolucion_proveedor_detalle_id');
            $table->unsignedBigInteger('almacenes_prestables_id');
            $table->integer('cantidad_devuelta')->unsigned()->default(0);
            $table->integer('cantidad_dañada_total')->unsigned()->default(0);
            $table->timestamps();

            $table->unique(['devolucion_proveedor_detalle_id', 'almacenes_prestables_id'], 'devol_prov_det_alm_unique');
            $table->index(['almacenes_prestables_id']);

            $table->foreign('devolucion_proveedor_detalle_id', 'devol_prov_det_alm_fk1')
                ->references('id')->on('devolucion_proveedor_detalle')->onDelete('cascade');
            $table->foreign('almacenes_prestables_id', 'devol_prov_det_alm_fk2')
                ->references('id')->on('almacenes_prestables')->onDelete('restrict');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('devolucion_proveedor_detalle_almacenes');
    }
};
