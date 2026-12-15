@extends('impresion.layouts.base-ticket')

@section('titulo', 'Ingreso ' . ($ingreso->numero ?? '#' . $ingreso->id))

@section('contenido')
@php
    $detallesEg = $ingreso->detalles ?? collect();
    $totEf = (float) $detallesEg->sum('monto_efectivo');
    $totQr = (float) $detallesEg->sum('monto_transferencia');
    $totalEg = $totEf + $totQr ?: (float) $ingreso->total;
    $fechaEg = $ingreso->created_at ?? $ingreso->fecha;
    $anuladoEg = optional($ingreso->estadoDocumento)->codigo === 'ANULADO';
    $cajaEg = $anuladoEg ? null : \App\Models\MovimientoCaja::with('apertura.caja:id,nombre')
        ->where('ingreso_id', $ingreso->id)->get()
        ->map(fn ($m) => optional(optional($m->apertura)->caja)->nombre)->filter()->unique()->implode(', ');
    $bs = fn ($n) => number_format((float) $n, 2);
    $medio = function ($d) use ($bs) {
        $ef = (float) $d->monto_efectivo; $qr = (float) $d->monto_transferencia;
        if ($ef > 0 && $qr > 0) return 'Efec. ' . $bs($ef) . ' + QR ' . $bs($qr);
        return $qr > 0 ? 'Transf./QR' : 'Efectivo';
    };
@endphp
<div class="separador"></div>

<div class="center" style="font-weight: bold; font-size: 14px; letter-spacing: 1px;">INGRESO DE CAJA</div>
<div class="center" style="font-weight: bold;">{{ $ingreso->numero ?? 'S/N' }}</div>
<div class="center">{{ optional($fechaEg)->format('d/m/Y H:i') }} &middot; Folio #{{ $ingreso->id }}</div>
@if($anuladoEg)
<div class="center" style="margin-top: 3px; border: 2px solid #000; font-weight: bold; padding: 1px 0;">*** ANULADO ***</div>
@endif

<div class="separador"></div>

<table style="width: 100%; border-collapse: collapse;">
    <tr><td style="width: 32%; vertical-align: top;"><strong>Registró:</strong></td><td>{{ optional($ingreso->usuario)->name ?? 'Sin usuario' }}</td></tr>
    @if(!$anuladoEg)
    <tr><td style="vertical-align: top;"><strong>Caja:</strong></td><td>{{ $cajaEg ?: 'Sin caja abierta' }}</td></tr>
    @endif
    @if($ingreso->descripcion)
    <tr><td style="vertical-align: top;"><strong>Motivo:</strong></td><td>{{ $ingreso->descripcion }}</td></tr>
    @endif
</table>

<div class="separador"></div>

<table style="width: 100%; border-collapse: collapse;">
    <tr style="border-bottom: 1px solid #000;">
        <td style="font-weight: bold; padding-bottom: 2px;">DETALLE</td>
        <td style="font-weight: bold; text-align: right; padding-bottom: 2px;">Bs</td>
    </tr>
    @foreach($detallesEg as $i => $d)
    <tr>
        <td style="padding-top: 4px; vertical-align: top;"><strong>{{ $i + 1 }}. {{ $d->concepto ?: '-' }}</strong></td>
        <td style="padding-top: 4px; text-align: right; vertical-align: top; white-space: nowrap; font-weight: bold;">{{ $bs((float) $d->monto_efectivo + (float) $d->monto_transferencia) }}</td>
    </tr>
    <tr>
        <td colspan="2" style="font-size: 11px; padding-left: 10px; border-bottom: 1px dotted #999; padding-bottom: 3px;">
            {{ optional($d->tipoOperacion)->nombre ?? '' }}{{ optional($d->tipoOperacion)->nombre ? ' · ' : '' }}{{ $medio($d) }}
        </td>
    </tr>
    @endforeach
</table>

<div class="separador"></div>

<table style="width: 100%; border-collapse: collapse;">
    <tr><td>Efectivo (cajón)</td><td style="text-align: right; white-space: nowrap;">Bs {{ $bs($totEf) }}</td></tr>
    <tr><td>Transf./QR (banco)</td><td style="text-align: right; white-space: nowrap;">Bs {{ $bs($totQr) }}</td></tr>
    <tr>
        <td style="border-top: 2px solid #000; padding-top: 3px; font-weight: bold; font-size: 14px;">TOTAL INGRESO</td>
        <td style="border-top: 2px solid #000; padding-top: 3px; font-weight: bold; font-size: 14px; text-align: right; white-space: nowrap;">Bs {{ $bs($totalEg) }}</td>
    </tr>
</table>

<div style="margin-top: 3px; font-size: 11px;"><strong>Son:</strong> {{ \App\Helpers\FormatHelper::montoEnLetras($totalEg) }}</div>

@if($ingreso->observaciones)
<div class="separador"></div>
<div><strong>Obs.:</strong> {{ $ingreso->observaciones }}</div>
@endif

<div class="separador"></div>
<div class="center" style="font-size: 10px;">Impreso: {{ now()->format('d/m/Y H:i') }}</div>
@endsection
