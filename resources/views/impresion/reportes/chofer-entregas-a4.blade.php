@extends('impresion.layouts.base-a4')

@section('titulo', 'Entregas por chofer - ' . $chofer['nombre'])

@php
    $bs = fn($v) => 'Bs ' . number_format((float) $v, 2, ',', '.');
    $cant = fn($v) => rtrim(rtrim(number_format((float) $v, 2, ',', '.'), '0'), ',');
    $fecha = fn($f) => \Carbon\Carbon::parse($f)->format('d/m/Y');
    $verVentas = in_array($contenido, ['completo', 'ventas']);
    $verProductos = in_array($contenido, ['completo', 'productos']);
    $detalleVentas = $contenido === 'completo';
@endphp

@section('contenido')
<style>
    .rep-titulo { font-size: 15px; font-weight: bold; color: #1e293b; margin: 0 0 2px; }
    .rep-sub { font-size: 11px; color: #475569; margin: 0; }
    .rep-meta { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 11px; }
    .rep-meta td { padding: 2px 0; vertical-align: top; }
    .kpis { width: 100%; border-collapse: separate; border-spacing: 6px 0; margin: 0 -6px 14px; }
    .kpis td { border: 1px solid #cbd5e1; border-radius: 4px; padding: 7px 8px; width: 25%; vertical-align: top; }
    .kpi-l { font-size: 9px; letter-spacing: .5px; text-transform: uppercase; color: #64748b; }
    .kpi-v { font-size: 15px; font-weight: bold; color: #0f172a; margin-top: 2px; }
    .kpi-s { font-size: 9px; color: #64748b; margin-top: 2px; }
    .sec { font-size: 12px; font-weight: bold; color: #1e293b; margin: 14px 0 4px; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; }
    table.t { width: 100%; border-collapse: collapse; font-size: 10px; }
    table.t th { background: #334155; color: #fff; padding: 5px 4px; text-align: left; font-weight: bold; }
    table.t td { padding: 4px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    table.t tr.venta td { background: #f1f5f9; font-weight: bold; border-top: 1px solid #cbd5e1; }
    table.t tr.prod td { font-size: 9px; color: #334155; }
    table.t tr.prod td.ind { padding-left: 14px; }
    table.t tfoot td { font-weight: bold; background: #e2e8f0; border-top: 1px solid #94a3b8; }
    .r { text-align: right; }
    .c { text-align: center; }
    .muted { color: #64748b; }
    .ok { color: #047857; }
    .warn { color: #b45309; }
    .pie { margin-top: 16px; font-size: 9px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 5px; }
</style>

<p class="rep-titulo">REPORTE DE ENTREGAS POR CHOFER</p>
<p class="rep-sub">Ventas confirmadas como entregadas (completas o con devolución parcial)</p>

<table class="rep-meta">
    <tr>
        <td style="width: 55%;">
            <strong>Chofer:</strong> {{ $chofer['nombre'] }}<br>
            <strong>Periodo:</strong> {{ $fecha($fecha_desde) }}@if($fecha_hasta !== $fecha_desde) al {{ $fecha($fecha_hasta) }}@endif
            @if($busqueda !== '')<br><strong>Búsqueda:</strong> "{{ $busqueda }}"@endif
        </td>
        <td class="r">
            <strong>Generado:</strong> {{ $fecha_impresion->format('d/m/Y H:i') }}<br>
            @if($usuario)<strong>Por:</strong> {{ $usuario }}@endif
        </td>
    </tr>
</table>

<table class="kpis">
    <tr>
        <td>
            <div class="kpi-l">Ventas entregadas</div>
            <div class="kpi-v">{{ $totales['ventas'] }}</div>
            <div class="kpi-s">
                @if($busqueda === '')
                    {{ $resumen['confirmaciones_completas'] }} completas · {{ $resumen['devoluciones_parciales'] }} con devolución
                @else
                    de {{ $resumen['total_confirmaciones'] }} en el periodo
                @endif
            </div>
        </td>
        <td>
            <div class="kpi-l">Total vendido</div>
            <div class="kpi-v">{{ $bs($totales['total_venta']) }}</div>
            <div class="kpi-s">Suma de las ventas</div>
        </td>
        <td>
            <div class="kpi-l">Devuelto</div>
            <div class="kpi-v">{{ $bs($totales['devuelto']) }}</div>
            <div class="kpi-s">
                @if($totales['total_venta'] > 0){{ number_format($totales['devuelto'] / $totales['total_venta'] * 100, 1, ',', '.') }}% de lo vendido @else — @endif
            </div>
        </td>
        <td>
            <div class="kpi-l">Neto entregado</div>
            <div class="kpi-v">{{ $bs($totales['neto']) }}</div>
            <div class="kpi-s">{{ $cant($totales['unidades']) }} unidades · {{ $productos->count() }} productos</div>
        </td>
    </tr>
</table>

@if($verVentas)
    <div class="sec">Ventas entregadas ({{ $ventas->count() }})</div>
    @if($ventas->isEmpty())
        <p class="muted" style="font-size: 10px;">Sin ventas para los filtros seleccionados.</p>
    @else
        <table class="t">
            <thead>
                <tr>
                    <th style="width: 4%;">#</th>
                    <th style="width: 18%;">Venta</th>
                    <th>Cliente</th>
                    <th style="width: 13%;">Confirmada</th>
                    <th style="width: 13%;">Resultado</th>
                    <th style="width: 12%;" class="r">Devuelto</th>
                    <th style="width: 13%;" class="r">Total venta</th>
                </tr>
            </thead>
            <tbody>
                @foreach($ventas as $i => $v)
                    <tr class="{{ $detalleVentas ? 'venta' : '' }}">
                        <td>{{ $i + 1 }}</td>
                        <td>{{ $v['numero_venta'] }}</td>
                        <td>
                            {{ $v['cliente']['nombre'] ?? '—' }}
                            @if(!empty($v['cliente']['nit']))<span class="muted" style="font-weight: normal;"> · NIT {{ $v['cliente']['nit'] }}</span>@endif
                        </td>
                        <td>{{ \Carbon\Carbon::parse($v['confirmado_en'])->format('d/m/Y H:i') }}</td>
                        <td class="{{ $v['tipo_confirmacion'] === 'COMPLETA' ? 'ok' : 'warn' }}">
                            {{ $v['tipo_confirmacion'] === 'COMPLETA' ? 'Completa' : 'Devolución parcial' }}
                        </td>
                        <td class="r">{{ $v['monto_devuelto'] > 0 ? $bs($v['monto_devuelto']) : '—' }}</td>
                        <td class="r">{{ $bs($v['total_venta']) }}</td>
                    </tr>
                    @if($detalleVentas)
                        @foreach($v['productos'] as $p)
                            <tr class="prod">
                                <td></td>
                                <td colspan="3" class="ind">{{ $p['nombre'] }} <span class="muted">{{ $p['sku'] ? '· ' . $p['sku'] : '' }}</span></td>
                                <td class="r">{{ $cant($p['cantidad']) }} {{ $p['unidad_medida'] }}</td>
                                <td class="r muted">× {{ $bs($p['precio_unitario']) }}</td>
                                <td class="r">{{ $bs($p['subtotal']) }}</td>
                            </tr>
                        @endforeach
                    @endif
                @endforeach
            </tbody>
            <tfoot>
                <tr>
                    <td colspan="5">Total · {{ $ventas->count() }} ventas</td>
                    <td class="r">{{ $bs($totales['devuelto']) }}</td>
                    <td class="r">{{ $bs($totales['total_venta']) }}</td>
                </tr>
            </tfoot>
        </table>
    @endif
@endif

@if($verProductos)
    <div class="sec" @if($verVentas && $ventas->count() > 15) style="page-break-before: always;" @endif>Resumen de productos entregados ({{ $productos->count() }})</div>
    @if($productos->isEmpty())
        <p class="muted" style="font-size: 10px;">Sin productos para los filtros seleccionados.</p>
    @else
        <table class="t">
            <thead>
                <tr>
                    <th style="width: 5%;">#</th>
                    <th>Producto</th>
                    <th style="width: 14%;">SKU</th>
                    <th style="width: 12%;" class="r">Cantidad</th>
                    <th style="width: 11%;">Unidad</th>
                    <th style="width: 15%;" class="r">Valor</th>
                    <th style="width: 8%;" class="r">%</th>
                </tr>
            </thead>
            <tbody>
                @foreach($productos as $i => $p)
                    <tr>
                        <td>{{ $i + 1 }}</td>
                        <td>{{ $p['nombre'] }}</td>
                        <td class="muted">{{ $p['sku'] ?? '' }}</td>
                        <td class="r">{{ $cant($p['cantidad_total']) }}</td>
                        <td>{{ $p['unidad_medida'] }}</td>
                        <td class="r">{{ $bs($p['valor_total']) }}</td>
                        <td class="r muted">{{ $totales['neto'] > 0 ? number_format($p['valor_total'] / $totales['neto'] * 100, 1, ',', '.') : '0' }}</td>
                    </tr>
                @endforeach
            </tbody>
            <tfoot>
                <tr>
                    <td colspan="3">Total</td>
                    <td class="r">{{ $cant($totales['unidades']) }}</td>
                    <td></td>
                    <td class="r">{{ $bs($totales['neto']) }}</td>
                    <td class="r">100</td>
                </tr>
            </tfoot>
        </table>
    @endif
@endif

<div class="pie">
    Las cantidades y el valor neto ya descuentan los productos devueltos. Se considera la última confirmación registrada por el chofer para cada venta.
</div>
@endsection
