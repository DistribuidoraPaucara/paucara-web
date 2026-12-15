@extends('impresion.layouts.base-a4')

@section('titulo', 'Merma ' . ($merma['numero'] ?? '#' . $merma['id']))

@section('contenido')
@php
    $detM = $merma['detalles'] ?? [];
    $fechaM = !empty($merma['fecha']) ? \Carbon\Carbon::parse($merma['fecha']) : null;
    $totalM = (float) ($merma['costo_total'] ?? 0);
    $bs = fn ($n) => 'Bs ' . number_format((float) $n, 2);
    $cant = fn ($n) => rtrim(rtrim(number_format((float) $n, 2), '0'), '.');
    $sinHistorico = collect($detM)->contains(fn ($d) => empty($d['costo_historico']));
    $conLotes = collect($detM)->contains(fn ($d) => count($d['lotes'] ?? []) > 0);
    $lbl = 'font-size: 9px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;';
    $th = 'padding: 7px 8px; font-size: 9px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #cbd5e1;';
    $td = 'padding: 7px 8px; border-bottom: 1px solid #f1f5f9;';
@endphp

{{-- Encabezado del documento --}}
<table style="width: 100%; border-collapse: collapse; margin-bottom: 14px;">
    <tr>
        <td style="vertical-align: bottom; border-left: 4px solid #ea580c; padding-left: 10px;">
            <div style="font-size: 20px; font-weight: bold; color: #0f172a; letter-spacing: 0.5px;">MERMA DE INVENTARIO</div>
            <div style="font-size: 11px; color: #64748b; margin-top: 2px;">Comprobante de baja de productos</div>
        </td>
        <td style="vertical-align: bottom; text-align: right;">
            <div style="font-size: 15px; font-weight: bold; color: #0f172a; font-family: monospace;">{{ $merma['numero'] ?? 'S/N' }}</div>
            <div style="margin-top: 4px;">
                <span style="display: inline-block; padding: 2px 8px; border: 1px solid #c2410c; color: #c2410c; border-radius: 10px; font-size: 9px; font-weight: bold;">{{ mb_strtoupper($merma['tipo_label'] ?? $merma['tipo_merma'] ?? '-') }}</span>
                <span style="font-size: 10px; color: #94a3b8; margin-left: 6px;">Folio #{{ $merma['id'] }}</span>
            </div>
        </td>
    </tr>
</table>

{{-- Datos --}}
<table style="width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; margin-bottom: 12px;">
    <tr>
        <td style="width: 25%; padding: 8px 10px; border-right: 1px solid #e2e8f0;">
            <div style="{{ $lbl }}">Fecha y hora</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ optional($fechaM)->format('d/m/Y H:i') }}</div>
        </td>
        <td style="width: 25%; padding: 8px 10px; border-right: 1px solid #e2e8f0;">
            <div style="{{ $lbl }}">Almacén</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ $merma['almacen']['nombre'] ?? '-' }}</div>
        </td>
        <td style="width: 25%; padding: 8px 10px; border-right: 1px solid #e2e8f0;">
            <div style="{{ $lbl }}">Registró</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ $merma['usuario']['name'] ?? 'Sistema' }}</div>
        </td>
        <td style="width: 25%; padding: 8px 10px;">
            <div style="{{ $lbl }}">Unidades perdidas</div>
            <div style="font-size: 12px; font-weight: bold; margin-top: 2px;">{{ $cant($merma['total_unidades'] ?? 0) }} en {{ count($detM) }} producto{{ count($detM) === 1 ? '' : 's' }}</div>
        </td>
    </tr>
    @if(!empty($merma['motivo']))
    <tr>
        <td colspan="4" style="padding: 8px 10px; border-top: 1px solid #e2e8f0;">
            <span style="{{ $lbl }}">Motivo:</span>
            <span style="font-size: 12px; margin-left: 4px;">{!! nl2br(e($merma['motivo'])) !!}</span>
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
            @if($conLotes)
            <th style="{{ $th }} width: 14%; text-align: left;">Lote</th>
            @endif
            <th style="{{ $th }} width: 15%; text-align: center;">Stock antes &raquo; después</th>
            <th style="{{ $th }} width: 12%; text-align: right;">Cant.</th>
            <th style="{{ $th }} width: 12%; text-align: right;">Costo unit.</th>
            <th style="{{ $th }} width: 13%; text-align: right;">Subtotal</th>
        </tr>
    </thead>
    <tbody>
        @forelse($detM as $i => $d)
        <tr>
            <td style="{{ $td }} color: #94a3b8; font-size: 10px;">{{ $i + 1 }}</td>
            <td style="{{ $td }} font-size: 12px;">
                {{ $d['producto']['nombre'] ?? '-' }}
                @if(!empty($d['producto']['sku']))
                <div style="font-size: 9px; color: #94a3b8; font-family: monospace;">{{ $d['producto']['sku'] }}</div>
                @endif
            </td>
            @if($conLotes)
            <td style="{{ $td }} font-size: 10px; color: #475569;">
                @forelse($d['lotes'] ?? [] as $l)
                    <div>{{ $l['lote'] }} <span style="color: #94a3b8;">({{ $cant($l['cantidad']) }})</span></div>
                @empty
                    <span style="color: #cbd5e1;">-</span>
                @endforelse
            </td>
            @endif
            <td style="{{ $td }} text-align: center; font-size: 11px; color: #475569;">{{ $cant($d['stock_anterior']) }} &raquo; {{ $cant($d['stock_posterior']) }}</td>
            <td style="{{ $td }} text-align: right; font-size: 12px; font-weight: bold; color: #c2410c; white-space: nowrap;">{{ $cant($d['cantidad']) }}{{ !empty($d['producto']['unidad']) ? ' ' . $d['producto']['unidad'] : '' }}</td>
            <td style="{{ $td }} text-align: right; font-size: 12px;">{{ $bs($d['costo_unitario']) }}{{ empty($d['costo_historico']) ? '*' : '' }}</td>
            <td style="{{ $td }} text-align: right; font-size: 12px; font-weight: bold;">{{ $bs($d['costo_total']) }}</td>
        </tr>
        @empty
        <tr><td colspan="{{ $conLotes ? 7 : 6 }}" style="padding: 18px; text-align: center; color: #94a3b8; font-size: 11px;">Sin productos registrados</td></tr>
        @endforelse
    </tbody>
</table>

{{-- Resumen --}}
<table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
    <tr>
        <td style="width: 55%; vertical-align: top; font-size: 10px; color: #64748b; padding-right: 12px;">
            @if($sinHistorico)
            * Costo actual del producto: al registrar esta merma no se guardó el costo de ese momento.
            @endif
        </td>
        <td style="width: 45%;">
            <table style="width: 100%; border-collapse: collapse; border: 1px solid #fed7aa;">
                <tr>
                    <td style="padding: 6px 10px; font-size: 11px; color: #475569;">Productos</td>
                    <td style="padding: 6px 10px; text-align: right; font-size: 12px; font-weight: bold;">{{ count($detM) }}</td>
                </tr>
                <tr>
                    <td style="padding: 6px 10px; font-size: 11px; color: #475569; border-top: 1px solid #ffedd5;">Unidades perdidas</td>
                    <td style="padding: 6px 10px; text-align: right; font-size: 12px; font-weight: bold; border-top: 1px solid #ffedd5;">{{ $cant($merma['total_unidades'] ?? 0) }}</td>
                </tr>
                <tr style="background: #fff7ed;">
                    <td style="padding: 9px 10px; font-size: 12px; font-weight: bold; color: #7c2d12; border-top: 2px solid #ea580c;">COSTO TOTAL</td>
                    <td style="padding: 9px 10px; text-align: right; font-size: 16px; font-weight: bold; color: #c2410c; border-top: 2px solid #ea580c;">{{ $bs($totalM) }}</td>
                </tr>
            </table>
        </td>
    </tr>
</table>

<div style="margin-bottom: 12px; padding: 7px 10px; background: #f8fafc; border: 1px solid #e2e8f0; font-size: 11px;">
    <span style="{{ $lbl }}">Son:</span>
    <strong style="margin-left: 4px;">{{ \App\Helpers\FormatHelper::montoEnLetras($totalM) }}</strong>
</div>

@if(!empty($merma['observaciones']))
<div style="margin-bottom: 12px; padding: 8px 10px; border-left: 3px solid #f59e0b; background: #fffbeb; font-size: 11px;">
    <strong>Observaciones:</strong> {!! nl2br(e($merma['observaciones'])) !!}
</div>
@endif

{{-- Firmas --}}
<table style="width: 100%; border-collapse: collapse; margin-top: 55px;">
    <tr>
        <td style="width: 40%; text-align: center; border-top: 1px solid #334155; padding-top: 5px; font-size: 11px;">
            Registrado por<br><span style="color: #64748b; font-size: 10px;">{{ $merma['usuario']['name'] ?? '' }}</span>
        </td>
        <td style="width: 20%;"></td>
        <td style="width: 40%; text-align: center; border-top: 1px solid #334155; padding-top: 5px; font-size: 11px;">
            Autorizado por<br><span style="color: #64748b; font-size: 10px;">Nombre y firma</span>
        </td>
    </tr>
</table>

<div style="margin-top: 25px; text-align: center; font-size: 9px; color: #94a3b8;">
    Impreso el {{ now()->format('d/m/Y H:i') }} por {{ optional(auth()->user())->name ?? 'Sistema' }}
</div>
@endsection
