<?php

use App\Services\WhatsApp\WhatsAppService;

it('normaliza los celulares', function (?string $telefono, ?string $esperado) {
    expect(WhatsAppService::normalizarTelefono($telefono))->toBe($esperado);
})->with([
    ['71234567', '59171234567'],
    ['+591 7123-4567', '59171234567'],
    ['0059161234567', '59161234567'],
    ['+55 67 99123-4567', '5567991234567'],
    ['39762345', null],
    ['7123456', null],
    ['', null],
    [null, null],
]);
