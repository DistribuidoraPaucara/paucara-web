@php
    $fmt = fn ($n) => number_format((float) $n, 2, '.', ',');
    $cant = fn ($n) => rtrim(rtrim(number_format((float) $n, 2, '.', ','), '0'), '.');
    $hoy = now()->startOfDay();
    // Fechas llegan como dd/mm/aaaa: clase según días para vencer
    $claseVence = function ($fecha) use ($hoy) {
        if (! $fecha) return '';
        try {
            $f = str_contains($fecha, '/') ? \Carbon\Carbon::createFromFormat('d/m/Y', $fecha)->startOfDay() : \Carbon\Carbon::parse($fecha)->startOfDay();
        } catch (\Throwable $e) {
            return '';
        }
        $dias = $hoy->diffInDays($f, false);
        return $dias < 0 ? 'vencido' : ($dias <= 30 ? 'pronto' : '');
    };
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Reporte de stock</title>
    <style>
        @page { margin: 26px 30px 40px 30px; }
        * { box-sizing: border-box; }
        body { font-family: 'DejaVu Sans', sans-serif; font-size: 10px; color: #0f172a; margin: 0; }
        table { border-collapse: collapse; width: 100%; }
        td, th { vertical-align: top; }
        .muted { color: #64748b; }
        .faint { color: #94a3b8; }
        .right { text-align: right; }
        .center { text-align: center; }
        .nowrap { white-space: nowrap; }
        .bold { font-weight: bold; }

        .pie { position: fixed; bottom: -26px; left: 0; right: 0; height: 18px; border-top: 1px solid #e2e8f0; font-size: 9.5px; color: #94a3b8; padding-top: 4px; }
        .pie .pagina:after { content: "Página " counter(page) " de " counter(pages); }

        .cabecera td { vertical-align: middle; }
        .empresa { font-size: 13px; font-weight: bold; }
        .empresa-info { font-size: 9.5px; color: #64748b; line-height: 1.35; }
        .eyebrow { font-size: 9px; letter-spacing: 1px; text-transform: uppercase; color: #64748b; }
        .titulo { font-size: 18px; font-weight: bold; letter-spacing: -0.2px; margin-top: 1px; }
        .regla { border-bottom: 2px solid #0f172a; margin: 8px 0 10px; }

        .meta td { padding: 0 12px 0 0; }
        .meta .valor { font-size: 11px; font-weight: bold; margin-top: 1px; }
        .chip { display: inline-block; border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 3px; padding: 1px 5px; margin: 0 3px 3px 0; font-size: 9.5px; color: #334155; }

        .kpis { margin: 10px 0 8px; border: 1px solid #e2e8f0; }
        .kpis td { width: 16.66%; padding: 7px 9px; border-right: 1px solid #e2e8f0; }
        .kpis td:last-child { border-right: none; }
        .kpi-valor { font-size: 14px; font-weight: bold; margin-top: 2px; }
        .kpi-sub { font-size: 9px; color: #94a3b8; margin-top: 1px; }

        .mini { margin-bottom: 10px; }
        .mini th { font-size: 9px; letter-spacing: 0.6px; text-transform: uppercase; color: #64748b; font-weight: normal; text-align: left; padding: 3px 4px; border-bottom: 1px solid #cbd5e1; }
        .mini td { padding: 3px 4px; border-bottom: 1px solid #f1f5f9; }
        .barra { height: 3px; background: #0f172a; margin-top: 2px; }
        .barra-fondo { background: #e2e8f0; height: 3px; }

        .datos th.right, .mini th.right { text-align: right; }
        .seccion { font-size: 9px; letter-spacing: 1px; text-transform: uppercase; color: #64748b; margin: 4px 0 4px; }
        .datos thead { display: table-header-group; }
        .datos th { font-size: 8.5px; letter-spacing: 0.5px; text-transform: uppercase; color: #475569; font-weight: bold; text-align: left; padding: 5px 4px; background: #f1f5f9; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; }
        .datos td { padding: 3.5px 4px; border-bottom: 1px solid #eef2f6; }
        .datos tr { page-break-inside: avoid; }
        .datos tr.par td { background: #fbfcfd; }
        .datos tr.cero td { color: #94a3b8; }
        .datos tfoot td { border-top: 1.5px solid #0f172a; border-bottom: none; padding-top: 5px; font-weight: bold; font-size: 10.5px; }
        .sub { font-size: 8.5px; color: #94a3b8; }
        .ok { color: #047857; }
        .res { color: #b45309; }
        .vencido { color: #be123c; font-weight: bold; }
        .pronto { color: #b45309; font-weight: bold; }
        .pill { font-size: 8.5px; padding: 0 3px; border-radius: 2px; border: 1px solid #cbd5e1; color: #334155; }
    </style>
</head>
<body>
    <div class="pie">
        <table>
            <tr>
                <td>{{ $empresa->nombre_comercial ?? '' }} · Reporte de stock · Generado {{ now()->format('d/m/Y H:i') }}@if($generadoPor) por {{ $generadoPor }}@endif</td>
                <td class="right"><span class="pagina"></span></td>
            </tr>
        </table>
    </div>

    {{-- Encabezado --}}
    <table class="cabecera">
        <tr>
            <td style="width: 60%;">
                <table>
                    <tr>
                        @if($logo)
                            <td style="width: 52px; padding-right: 8px;"><img src="{{ $logo }}" style="max-width: 48px; max-height: 40px;"></td>
                        @endif
                        <td>
                            <div class="empresa">{{ $empresa->nombre_comercial ?? $empresa->razon_social ?? '' }}</div>
                            <div class="empresa-info">
                                @if(!empty($empresa->direccion)){{ $empresa->direccion }}<br>@endif
                                @if(!empty($empresa->telefono))Tel. {{ $empresa->telefono }}@endif
                                @if(!empty($empresa->nit)) · NIT {{ $empresa->nit }}@endif
                            </div>
                        </td>
                    </tr>
                </table>
            </td>
            <td class="right" style="width: 40%;">
                <div class="eyebrow">Inventario</div>
                <div class="titulo">Reporte de stock</div>
            </td>
        </tr>
    </table>
    <div class="regla"></div>

    {{-- Metadatos --}}
    <table class="meta">
        <tr>
            <td style="width: 22%;">
                <div class="eyebrow">Al</div>
                <div class="valor">{{ now()->format('d/m/Y H:i') }}</div>
            </td>
            <td style="width: 30%;">
                <div class="eyebrow">Ordenado por</div>
                <div class="valor">{{ $filtros['orden'] ?? 'Producto (A-Z)' }}</div>
            </td>
            <td>
                <div class="eyebrow">Filtros</div>
                <div style="margin-top: 2px;">
                    @forelse($etiquetas as $e)
                        <span class="chip">{{ $e }}</span>
                    @empty
                        <span class="muted">Todo el inventario</span>
                    @endforelse
                </div>
            </td>
        </tr>
    </table>

    {{-- Indicadores --}}
    <table class="kpis">
        <tr>
            <td>
                <div class="eyebrow">Productos</div>
                <div class="kpi-valor">{{ number_format($resumen['productos']) }}</div>
                <div class="kpi-sub">{{ number_format($resumen['registros']) }} registros</div>
            </td>
            <td>
                <div class="eyebrow">Stock</div>
                <div class="kpi-valor">{{ $cant($resumen['stock']) }}</div>
                <div class="kpi-sub">Unidades base</div>
            </td>
            <td>
                <div class="eyebrow">Disponible</div>
                <div class="kpi-valor" style="color:#047857;">{{ $cant($resumen['disponible']) }}</div>
                <div class="kpi-sub">Para vender</div>
            </td>
            <td>
                <div class="eyebrow">Reservado</div>
                <div class="kpi-valor" style="{{ $resumen['reservado'] > 0 ? 'color:#b45309;' : '' }}">{{ $cant($resumen['reservado']) }}</div>
                <div class="kpi-sub">En proformas</div>
            </td>
            <td>
                <div class="eyebrow">Sin stock</div>
                <div class="kpi-valor" style="{{ $resumen['sin_stock'] > 0 ? 'color:#be123c;' : '' }}">{{ number_format($resumen['sin_stock']) }}</div>
                <div class="kpi-sub">Registros en 0</div>
            </td>
            <td>
                <div class="eyebrow">Valor</div>
                <div class="kpi-valor">Bs {{ $fmt($resumen['valor']) }}</div>
                <div class="kpi-sub">A precio de venta</div>
            </td>
        </tr>
    </table>

    {{-- Desglose por almacén (solo si hay más de uno) --}}
    @if(count($resumen['por_almacen']) > 1)
        <table class="mini">
            <thead>
                <tr>
                    <th>Por almacén</th>
                    <th class="right" style="width: 12%;">Registros</th>
                    <th class="right" style="width: 16%;">Stock</th>
                    <th class="right" style="width: 18%;">Valor (Bs)</th>
                    <th class="right" style="width: 8%;">%</th>
                </tr>
            </thead>
            <tbody>
                @foreach($resumen['por_almacen'] as $a)
                    @php $pct = $resumen['valor'] > 0 ? ($a['valor'] / $resumen['valor']) * 100 : 0; @endphp
                    <tr>
                        <td>
                            {{ $a['nombre'] }}
                            <div class="barra-fondo"><div class="barra" style="width: {{ max(1, round($pct)) }}%;"></div></div>
                        </td>
                        <td class="right">{{ number_format($a['registros']) }}</td>
                        <td class="right">{{ $cant($a['stock']) }}</td>
                        <td class="right nowrap">{{ $fmt($a['valor']) }}</td>
                        <td class="right muted">{{ number_format($pct, 1) }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    @endif

    {{-- Detalle --}}
    <div class="seccion">Detalle · {{ number_format($stock->count()) }} {{ $stock->count() === 1 ? 'registro' : 'registros' }}</div>
    <table class="datos">
        <thead>
            <tr>
                <th style="width: 4%;">#</th>
                <th>Producto</th>
                <th style="width: 12%;">Almacén</th>
                <th style="width: 10%;">Lote</th>
                <th style="width: 8%;">Vence</th>
                <th class="right" style="width: 8%;">Stock</th>
                <th class="right" style="width: 8%;">Dispon.</th>
                <th class="right" style="width: 7%;">Reserv.</th>
                <th class="right" style="width: 8%;">P. venta</th>
                <th class="right" style="width: 10%;">Valor (Bs)</th>
            </tr>
        </thead>
        <tbody>
            @forelse($stock as $i => $s)
                @php
                    $cantidad = (float) data_get($s, 'cantidad', 0);
                    $precio = (float) data_get($s, 'precio_venta', 0);
                    $vence = data_get($s, 'fecha_vencimiento_proximo');
                    $lotes = (int) data_get($s, 'lotes_cantidad', 0);
                    $codigos = array_filter([data_get($s, 'producto_sku'), data_get($s, 'producto_codigo_barra')]);
                @endphp
                <tr class="{{ $i % 2 ? 'par' : '' }} {{ $cantidad <= 0 ? 'cero' : '' }}">
                    <td class="faint">{{ $i + 1 }}</td>
                    <td>
                        {{ data_get($s, 'producto_nombre') }}
                        <div class="sub">#{{ data_get($s, 'producto_id') }}@if($codigos) · {{ implode(' · ', $codigos) }}@endif @if(data_get($s, 'unidad_medida_nombre')) · {{ data_get($s, 'unidad_medida_nombre') }}@endif</div>
                    </td>
                    <td>{{ data_get($s, 'almacen_nombre') }}</td>
                    <td>
                        @if($lotes > 1)
                            <span class="pill">{{ $lotes }} lotes</span>
                        @else
                            {{ data_get($s, 'lote') ?: '—' }}
                        @endif
                    </td>
                    <td class="nowrap {{ $claseVence($vence) }}">{{ $vence ?: '—' }}</td>
                    <td class="right bold nowrap">{{ $cant($cantidad) }}</td>
                    <td class="right nowrap ok">{{ $cant(data_get($s, 'cantidad_disponible', 0)) }}</td>
                    <td class="right nowrap {{ (float) data_get($s, 'cantidad_reservada', 0) > 0 ? 'res' : 'faint' }}">{{ $cant(data_get($s, 'cantidad_reservada', 0)) }}</td>
                    <td class="right nowrap muted">{{ $precio > 0 ? $fmt($precio) : '—' }}</td>
                    <td class="right nowrap bold">{{ $fmt($cantidad * $precio) }}</td>
                </tr>
            @empty
                <tr>
                    <td colspan="10" class="center muted" style="padding: 18px;">No hay registros de stock para los filtros seleccionados.</td>
                </tr>
            @endforelse
        </tbody>
        @if($stock->count())
            <tfoot>
                <tr>
                    <td colspan="5">Totales <span class="muted" style="font-weight: normal; font-size: 9px;">· {{ number_format($resumen['productos']) }} productos</span></td>
                    <td class="right nowrap">{{ $cant($resumen['stock']) }}</td>
                    <td class="right nowrap">{{ $cant($resumen['disponible']) }}</td>
                    <td class="right nowrap">{{ $cant($resumen['reservado']) }}</td>
                    <td></td>
                    <td class="right nowrap">{{ $fmt($resumen['valor']) }}</td>
                </tr>
            </tfoot>
        @endif
    </table>

    <p class="faint" style="margin-top: 8px; font-size: 9px;">
        Vence: fecha del lote más próximo a vencer. <span class="vencido">Rojo</span> vencido, <span class="pronto">ámbar</span> vence en 30 días o menos.
        El valor es referencial: stock × precio de venta.
    </p>
</body>
</html>
