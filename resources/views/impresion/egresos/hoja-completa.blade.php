@extends('impresion.layouts.base-a4')

@section('titulo', 'Egreso ' . ($egreso->numero ?? '#' . $egreso->id))

@section('contenido')
@php
    $detallesEg = $egreso->detalles ?? collect();
    $totEf = (float) $detallesEg->sum('monto_efectivo');
    $totQr = (float) $detallesEg->sum('monto_transferencia');
    $totalEg = $totEf + $totQr ?: (float) $egreso->total;
    $fechaEg = $egreso->created_at ?? $egreso->fecha;
    $anuladoEg = optional($egreso->estadoDocumento)->codigo === 'ANULADO';
    $cajaEg = $anuladoEg ? null : \App\Models\MovimientoCaja::with('apertura.caja:id,nombre')
        ->where('egreso_id', $egreso->id)->get()
        ->map(fn ($m) => optional(optional($m->apertura)->caja)->nombre)->filter()->unique()->implode(', ');
    $bs = fn ($n) => 'Bs ' . number_format((float) $n, 2);
    $estadoTxt = $anuladoEg ? 'ANULADO' : (($egreso->estado_pago ?? 'PAGADA') === 'PENDIENTE' ? 'PENDIENTE' : 'PAGADA');
    $estadoCol = $anuladoEg ? '#64748b' : ($estadoTxt === 'PENDIENTE' ? '#b45309' : '#047857');
    $lbl = 'font-size: 9px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;';
    $th = 'padding: 7px 8px; font-size: 9px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #cbd5e1;';
@endphp

{{-- Encabezado del documento --}}
<table style="width: 100%; border-collapse: collapse; margin-bottom: 14px;">
    <tr>
        <td style="vertical-align: bottom; border-left: 4px solid #e11d48; padding-left: 10px;">
            <div style="font-size: 20px; font-weight: bold; color: #0f172a; letter-spacing: 0.5px;">EGRESO DE CAJA</div>
            <div style="font-size: 11px; color: #64748b; margin-top: 2px;">Comprobante de salida de dinero</div>
        </td>
        <td style="vertical-align: bottom; text-align: right;">
            <div style="font-size: 15px; font-weight: bold; color: #0f172a; font-family: monospace;">{{ $egreso->numero ?? 'S/N' }}</div>
            <div style="margin-top: 4px;">
                <span style="display: inline-block; padding: 2px 8px; border: 1px solid {{ $estadoCol }}; color: {{ $estadoCol }}; border-radius: 10px; font-size: 9px; font-weight: bold;">{{ $estadoTxt }}</span>
                <span style="font-size: 10px; color: #94a3b8; margin-left: 6px;">Folio #{{ $egreso->id }}</span>
            </div>
        </td>
    </tr>
</table>

@if($anuladoEg)
<div style="margin-bottom: 12px; padding: 8px 10px; border: 1px solid #cbd5e1; background: #f1f5f9; color: #475569; font-size: 11px;">
    Este egreso fue <strong>ANULADO</strong>: sus montos ya no se descuentan de la caja.
</div>
@endif

{{-- Datos --}}
<table style="width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; margin-bottom: 12px;">
    <tr>
        <td style="width: 25%; padding: 8px 10px; border-right: 1px solid #e2e8f0;">
            <div style="{{ $lbl }}">Fecha y hora</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ optional($fechaEg)->format('d/m/Y H:i') }}</div>
        </td>
        <td style="width: 25%; padding: 8px 10px; border-right: 1px solid #e2e8f0;">
            <div style="{{ $lbl }}">Registró</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ optional($egreso->usuario)->name ?? 'Sin usuario' }}</div>
        </td>
        <td style="width: 25%; padding: 8px 10px; border-right: 1px solid #e2e8f0;">
            <div style="{{ $lbl }}">Tipo</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ optional($egreso->tipoOperacion)->nombre ?? '-' }}</div>
        </td>
        <td style="width: 25%; padding: 8px 10px;">
            <div style="{{ $lbl }}">Caja</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ $anuladoEg ? '-' : ($cajaEg ?: 'Sin caja abierta') }}</div>
        </td>
    </tr>
    @if($egreso->descripcion)
    <tr>
        <td colspan="4" style="padding: 8px 10px; border-top: 1px solid #e2e8f0;">
            <span style="{{ $lbl }}">Motivo:</span>
            <span style="font-size: 12px; margin-left: 4px;">{{ $egreso->descripcion }}</span>
        </td>
    </tr>
    @endif
</table>

{{-- Detalle --}}
<table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
    <thead>
        <tr style="background: #f8fafc;">
            <th style="{{ $th }} width: 5%; text-align: left;">#</th>
            <th style="{{ $th }} text-align: left;">Concepto</th>
            <th style="{{ $th }} width: 20%; text-align: left;">Tipo</th>
            <th style="{{ $th }} width: 14%; text-align: right;">Efectivo</th>
            <th style="{{ $th }} width: 14%; text-align: right;">Transf./QR</th>
            <th style="{{ $th }} width: 15%; text-align: right;">Total</th>
        </tr>
    </thead>
    <tbody>
        @foreach($detallesEg as $i => $d)
        @php $ef = (float) $d->monto_efectivo; $qr = (float) $d->monto_transferencia; @endphp
        <tr>
            <td style="padding: 7px 8px; border-bottom: 1px solid #f1f5f9; color: #94a3b8; font-size: 10px;">{{ $i + 1 }}</td>
            <td style="padding: 7px 8px; border-bottom: 1px solid #f1f5f9; font-size: 12px;">{{ $d->concepto ?: '-' }}</td>
            <td style="padding: 7px 8px; border-bottom: 1px solid #f1f5f9; font-size: 11px; color: #475569;">{{ optional($d->tipoOperacion)->nombre ?? '-' }}</td>
            <td style="padding: 7px 8px; border-bottom: 1px solid #f1f5f9; text-align: right; font-size: 12px; color: {{ $ef > 0 ? '#047857' : '#cbd5e1' }};">{{ $bs($ef) }}</td>
            <td style="padding: 7px 8px; border-bottom: 1px solid #f1f5f9; text-align: right; font-size: 12px; color: {{ $qr > 0 ? '#1d4ed8' : '#cbd5e1' }};">{{ $bs($qr) }}</td>
            <td style="padding: 7px 8px; border-bottom: 1px solid #f1f5f9; text-align: right; font-size: 12px; font-weight: bold;">{{ $bs($ef + $qr) }}</td>
        </tr>
        @endforeach
    </tbody>
    <tfoot>
        <tr style="background: #f8fafc;">
            <td colspan="3" style="padding: 7px 8px; border-top: 1px solid #cbd5e1; font-size: 10px; color: #64748b; text-transform: uppercase;">Totales</td>
            <td style="padding: 7px 8px; border-top: 1px solid #cbd5e1; text-align: right; font-size: 12px; font-weight: bold; color: #047857;">{{ $bs($totEf) }}</td>
            <td style="padding: 7px 8px; border-top: 1px solid #cbd5e1; text-align: right; font-size: 12px; font-weight: bold; color: #1d4ed8;">{{ $bs($totQr) }}</td>
            <td style="padding: 7px 8px; border-top: 1px solid #cbd5e1; text-align: right; font-size: 12px; font-weight: bold; color: #be123c;">{{ $bs($totalEg) }}</td>
        </tr>
    </tfoot>
</table>

{{-- Resumen --}}
<table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
    <tr>
        <td style="width: 55%;"></td>
        <td style="width: 45%;">
            <table style="width: 100%; border-collapse: collapse; border: 1px solid #fecdd3;">
                <tr>
                    <td style="padding: 6px 10px; font-size: 11px; color: #475569;">Efectivo (cajón)</td>
                    <td style="padding: 6px 10px; text-align: right; font-size: 12px; color: #047857; font-weight: bold;">{{ $bs($totEf) }}</td>
                </tr>
                <tr>
                    <td style="padding: 6px 10px; font-size: 11px; color: #475569; border-top: 1px solid #ffe4e6;">Transf./QR (banco)</td>
                    <td style="padding: 6px 10px; text-align: right; font-size: 12px; color: #1d4ed8; font-weight: bold; border-top: 1px solid #ffe4e6;">{{ $bs($totQr) }}</td>
                </tr>
                <tr style="background: #fff1f2;">
                    <td style="padding: 9px 10px; font-size: 12px; font-weight: bold; color: #881337; border-top: 2px solid #e11d48;">TOTAL EGRESO</td>
                    <td style="padding: 9px 10px; text-align: right; font-size: 16px; font-weight: bold; color: #be123c; border-top: 2px solid #e11d48; {{ $anuladoEg ? 'text-decoration: line-through;' : '' }}">{{ $bs($totalEg) }}</td>
                </tr>
            </table>
        </td>
    </tr>
</table>

<div style="margin-bottom: 12px; padding: 7px 10px; background: #f8fafc; border: 1px solid #e2e8f0; font-size: 11px;">
    <span style="font-size: 9px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Son:</span>
    <strong style="margin-left: 4px;">{{ \App\Helpers\FormatHelper::montoEnLetras($totalEg) }}</strong>
</div>

@if($egreso->observaciones)
<div style="margin-bottom: 12px; padding: 8px 10px; border-left: 3px solid #f59e0b; background: #fffbeb; font-size: 11px;">
    <strong>Observaciones:</strong> {{ $egreso->observaciones }}
</div>
@endif

{{-- Firmas --}}
<table style="width: 100%; border-collapse: collapse; margin-top: 55px;">
    <tr>
        <td style="width: 40%; text-align: center; border-top: 1px solid #334155; padding-top: 5px; font-size: 11px;">
            Entregado por<br><span style="color: #64748b; font-size: 10px;">{{ optional($egreso->usuario)->name ?? '' }}</span>
        </td>
        <td style="width: 20%;"></td>
        <td style="width: 40%; text-align: center; border-top: 1px solid #334155; padding-top: 5px; font-size: 11px;">
            Recibido por<br><span style="color: #64748b; font-size: 10px;">Nombre y C.I.</span>
        </td>
    </tr>
</table>

<div style="margin-top: 25px; text-align: center; font-size: 9px; color: #94a3b8;">
    Impreso el {{ now()->format('d/m/Y H:i') }} por {{ optional(auth()->user())->name ?? 'Sistema' }}
</div>
@endsection
