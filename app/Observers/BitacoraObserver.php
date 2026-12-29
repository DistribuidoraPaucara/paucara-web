<?php

namespace App\Observers;

use App\Services\BitacoraService;
use Illuminate\Database\Eloquent\Model;

/** Anota en la bitácora los cambios de los documentos (se conecta en AppServiceProvider). */
class BitacoraObserver
{
    public function created(Model $doc): void
    {
        BitacoraService::creado($doc);
    }

    public function updated(Model $doc): void
    {
        BitacoraService::actualizado($doc);
    }

    public function deleted(Model $doc): void
    {
        BitacoraService::eliminado($doc);
    }
}
