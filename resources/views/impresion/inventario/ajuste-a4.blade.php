@extends('impresion.layouts.base-a4')

@section('titulo', 'Ajuste ' . ($ajuste['numero'] ?? '#' . $ajuste['id']))

@section('contenido')
@php
    $lineas = $ajuste['lineas'] ?? [];
    $fechaA = !empty($ajuste['fecha']) ? \Carbon\Carbon::parse($ajuste['fecha']) : null;
    $cant = fn ($n) => rtrim(rtrim(number_format((float) $n, 2), '0'), '.');
    $entradas = (float) ($ajuste['entradas'] ?? 0);
    $salidas = (float) ($ajuste['salidas'] ?? 0);
    $neto = $entradas - $salidas;
    $anulado = !empty($ajuste['anulado']);
    $conLotes = collect($lineas)->contains(fn ($l) => !empty($l['lote']));
    $conTipo = collect($lineas)->contains(fn ($l) => !empty($l['tipo']));
    $lbl = 'font-size: 9px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;';
    $th = 'padding: 7px 8px; font-size: 9px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #cbd5e1;';
    $td = 'padding: 7px 8px; border-bottom: 1px solid #f1f5f9;';
    $estadoCol = $anulado ? '#64748b' : '#0369a1';
@endphp

{{-- Encabezado --}}
<table style="width: 100%; border-collapse: collapse; margin-bottom: 14px;">
    <tr>
        <td style="vertical-align: bottom; border-left: 4px solid #0284c7; padding-left: 10px;">
            <div style="font-size: 20px; font-weight: bold; color: #0f172a; letter-spacing: 0.5px;">AJUSTE DE INVENTARIO</div>
            <div style="font-size: 11px; color: #64748b; margin-top: 2px;">Corrección manual de stock</div>
        </td>
        <td style="vertical-align: bottom; text-align: right;">
            <div style="font-size: 15px; font-weight: bold; color: #0f172a; font-family: monospace;">{{ $ajuste['numero'] ?? 'S/N' }}</div>
            <div style="margin-top: 4px;">
                <span style="display: inline-block; padding: 2px 8px; border: 1px solid {{ $estadoCol }}; color: {{ $estadoCol }}; border-radius: 10px; font-size: 9px; font-weight: bold;">{{ $anulado ? 'ANULADO' : 'PROCESADO' }}</span>
                <span style="font-size: 10px; color: #94a3b8; margin-left: 6px;">Folio #{{ $ajuste['id'] }}</span>
            </div>
        </td>
    </tr>
</table>

@if($anulado)
<div style="margin-bottom: 12px; padding: 8px 10px; border: 1px solid #cbd5e1; background: #f1f5f9; color: #475569; font-size: 11px;">
    Este ajuste fue <strong>ANULADO</strong>
    @if(!empty($ajuste['anulacion']['fecha'])) el {{ \Carbon\Carbon::parse($ajuste['anulacion']['fecha'])->format('d/m/Y H:i') }}@endif
    @if(!empty($ajuste['anulacion']['usuario'])) por {{ $ajuste['anulacion']['usuario'] }}@endif.
    @if(!empty($ajuste['anulacion']['motivo'])) Motivo: {{ $ajuste['anulacion']['motivo'] }}.@endif
    El stock de estas líneas ya fue revertido.
</div>
@endif

{{-- Datos --}}
<table style="width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; margin-bottom: 12px;">
    <tr>
        <td style="width: 25%; padding: 8px 10px; border-right: 1px solid #e2e8f0;">
            <div style="{{ $lbl }}">Fecha y hora</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ optional($fechaA)->format('d/m/Y H:i') }}</div>
        </td>
        <td style="width: 25%; padding: 8px 10px; border-right: 1px solid #e2e8f0;">
            <div style="{{ $lbl }}">Almacén</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ $ajuste['almacen'] }}</div>
        </td>
        <td style="width: 25%; padding: 8px 10px; border-right: 1px solid #e2e8f0;">
            <div style="{{ $lbl }}">Registró</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ $ajuste['usuario'] }}</div>
        </td>
        <td style="width: 25%; padding: 8px 10px;">
            <div style="{{ $lbl }}">Productos</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ count($lineas) }}</div>
        </td>
    </tr>
    @if(!empty($ajuste['motivo']))
    <tr>
        <td colspan="4" style="padding: 8px 10px; border-top: 1px solid #e2e8f0;">
            <span style="{{ $lbl }}">Motivo:</span>
            <span style="font-size: 12px; margin-left: 4px;">{!! nl2br(e($ajuste['motivo'])) !!}</span>
        </td>
    </tr>
    @endif
</table>

{{-- Detalle --}}
<table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
    <thead>
        <tr style="background: #f8fafc;">
            <th style="{{ $th }} width: 4%; text-align: left;">#</th>
            <th style="{{ $th }} text-align: left;">Producto</th>
            @if($conLotes)<th style="{{ $th }} width: 12%; text-align: left;">Lote</th>@endif
            @if($conTipo)<th style="{{ $th }} width: 18%; text-align: left;">Tipo</th>@endif
            <th style="{{ $th }} width: 12%; text-align: center;">Operación</th>
            <th style="{{ $th }} width: 12%; text-align: right;">Cantidad</th>
            <th style="{{ $th }} width: 17%; text-align: right;">Stock antes &raquo; después</th>
        </tr>
    </thead>
    <tbody>
        @forelse($lineas as $i => $l)
        @php $col = $l['entrada'] ? '#047857' : '#be123c'; @endphp
        <tr>
            <td style="{{ $td }} color: #94a3b8; font-size: 10px;">{{ $i + 1 }}</td>
            <td style="{{ $td }} font-size: 12px;">
                {{ $l['producto'] }}
                @if(!empty($l['sku']))<div style="font-size: 9px; color: #94a3b8; font-family: monospace;">{{ $l['sku'] }}</div>@endif
            </td>
            @if($conLotes)<td style="{{ $td }} font-size: 10px; color: #475569;">{{ $l['lote'] ?: '-' }}</td>@endif
            @if($conTipo)<td style="{{ $td }} font-size: 10px; color: #475569;">{{ $l['tipo'] ?: '-' }}</td>@endif
            <td style="{{ $td }} text-align: center;">
                <span style="display: inline-block; padding: 1px 7px; border: 1px solid {{ $col }}; color: {{ $col }}; border-radius: 9px; font-size: 9px; font-weight: bold;">{{ $l['entrada'] ? 'ENTRADA' : 'SALIDA' }}</span>
            </td>
            <td style="{{ $td }} text-align: right; font-size: 12px; font-weight: bold; color: {{ $col }}; white-space: nowrap;">{{ $l['entrada'] ? '+' : '-' }}{{ $cant($l['cantidad']) }}{{ !empty($l['unidad']) ? ' ' . $l['unidad'] : '' }}</td>
            <td style="{{ $td }} text-align: right; font-size: 11px; color: #475569; white-space: nowrap;">{{ $cant($l['antes']) }} &raquo; <strong style="color: #0f172a;">{{ $cant($l['despues']) }}</strong></td>
        </tr>
        @empty
        <tr><td colspan="7" style="padding: 18px; text-align: center; color: #94a3b8; font-size: 11px;">Sin movimientos registrados</td></tr>
        @endforelse
    </tbody>
</table>

{{-- Resumen --}}
<table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
    <tr>
        <td style="width: 55%;"></td>
        <td style="width: 45%;">
            <table style="width: 100%; border-collapse: collapse; border: 1px solid #bae6fd;">
                <tr>
                    <td style="padding: 6px 10px; font-size: 11px; color: #475569;">Unidades que entraron</td>
                    <td style="padding: 6px 10px; text-align: right; font-size: 12px; font-weight: bold; color: #047857;">{{ $entradas > 0 ? '+' : '' }}{{ $cant($entradas) }}</td>
                </tr>
                <tr>
                    <td style="padding: 6px 10px; font-size: 11px; color: #475569; border-top: 1px solid #e0f2fe;">Unidades que salieron</td>
                    <td style="padding: 6px 10px; text-align: right; font-size: 12px; font-weight: bold; color: #be123c; border-top: 1px solid #e0f2fe;">{{ $salidas > 0 ? '-' : '' }}{{ $cant($salidas) }}</td>
                </tr>
                <tr style="background: #f0f9ff;">
                    <td style="padding: 9px 10px; font-size: 12px; font-weight: bold; color: #0c4a6e; border-top: 2px solid #0284c7;">DIFERENCIA NETA</td>
                    <td style="padding: 9px 10px; text-align: right; font-size: 16px; font-weight: bold; color: #0369a1; border-top: 2px solid #0284c7; {{ $anulado ? 'text-decoration: line-through;' : '' }}">{{ $neto > 0 ? '+' : ($neto < 0 ? '-' : '') }}{{ $cant(abs($neto)) }}</td>
                </tr>
            </table>
        </td>
    </tr>
</table>

{{-- Firmas --}}
<table style="width: 100%; border-collapse: collapse; margin-top: 55px;">
    <tr>
        <td style="width: 40%; text-align: center; border-top: 1px solid #334155; padding-top: 5px; font-size: 11px;">
            Registrado por<br><span style="color: #64748b; font-size: 10px;">{{ $ajuste['usuario'] }}</span>
        </td>
        <td style="width: 20%;"></td>
        <td style="width: 40%; text-align: center; border-top: 1px solid #334155; padding-top: 5px; font-size: 11px;">
            Revisado por<br><span style="color: #64748b; font-size: 10px;">Nombre y firma</span>
        </td>
    </tr>
</table>

<div style="margin-top: 25px; text-align: center; font-size: 9px; color: #94a3b8;">
    Impreso el {{ now()->format('d/m/Y H:i') }} por {{ optional(auth()->user())->name ?? 'Sistema' }}
</div>
@endsection
