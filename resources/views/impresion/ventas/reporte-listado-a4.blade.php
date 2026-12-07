@php
    $m = $resumen['moneda'];
    $fmt = fn ($n) => number_format((float) $n, 2, '.', ',');
    $estadoDe = fn ($v) => strtoupper((string) data_get($v, 'estadoDocumento.codigo', data_get($v, 'estado_documento.codigo', '')));
    $nombreEstado = [
        'APROBADO' => 'Aprobada',
        'ANULADO' => 'Anulada',
        'PENDIENTE' => 'Pendiente',
        'BORRADOR' => 'Borrador',
    ];
    $ordenes = [
        'id' => 'folio',
        'created_at' => 'fecha de creación',
        'updated_at' => 'última actualización',
        'fecha' => 'fecha de emisión',
        'numero' => 'número',
        'total' => 'total',
        'estado' => 'estado',
    ];
    $orden = ($ordenes[$filtros['sort_by'] ?? 'id'] ?? 'folio') . ' ' . (($filtros['sort_order'] ?? 'desc') === 'asc' ? '(ascendente)' : '(descendente)');
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Reporte de ventas</title>
    <style>
        @page { margin: 26px 30px 40px 30px; }
        * { box-sizing: border-box; }
        body { font-family: 'DejaVu Sans', sans-serif; font-size: 10.5px; color: #0f172a; margin: 0; }
        table { border-collapse: collapse; width: 100%; }
        td, th { vertical-align: top; }
        .muted { color: #64748b; }
        .faint { color: #94a3b8; }
        .right { text-align: right; }
        .center { text-align: center; }
        .nowrap { white-space: nowrap; }
        .bold { font-weight: bold; }

        /* Pie fijo con paginación */
        .pie { position: fixed; bottom: -26px; left: 0; right: 0; height: 18px; border-top: 1px solid #e2e8f0; font-size: 9.5px; color: #94a3b8; padding-top: 4px; }
        .pie .pagina:after { content: "Página " counter(page) " de " counter(pages); }

        /* Encabezado */
        .cabecera td { vertical-align: middle; }
        .empresa { font-size: 13px; font-weight: bold; }
        .empresa-info { font-size: 9.5px; color: #64748b; line-height: 1.35; }
        .eyebrow { font-size: 9px; letter-spacing: 1px; text-transform: uppercase; color: #64748b; }
        .titulo { font-size: 18px; font-weight: bold; letter-spacing: -0.2px; margin-top: 1px; }
        .regla { border-bottom: 2px solid #0f172a; margin: 8px 0 10px; }

        /* Metadatos */
        .meta td { padding: 0 12px 0 0; }
        .meta .valor { font-size: 11px; font-weight: bold; margin-top: 1px; }
        .chip { display: inline-block; border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 3px; padding: 1px 5px; margin: 0 3px 3px 0; font-size: 9.5px; color: #334155; }

        /* KPIs */
        .kpis { margin: 10px 0 8px; border: 1px solid #e2e8f0; }
        .kpis td { width: 20%; padding: 7px 9px; border-right: 1px solid #e2e8f0; }
        .kpis td:last-child { border-right: none; }
        .kpi-valor { font-size: 15px; font-weight: bold; margin-top: 2px; }
        .kpi-sub { font-size: 9px; color: #94a3b8; margin-top: 1px; }

        /* Desgloses */
        .desglose { margin-bottom: 10px; }
        .desglose > tbody > tr > td { width: 50%; }
        .mini th { font-size: 9px; letter-spacing: 0.6px; text-transform: uppercase; color: #64748b; font-weight: normal; text-align: left; padding: 3px 4px; border-bottom: 1px solid #cbd5e1; }
        .mini td { padding: 3px 4px; border-bottom: 1px solid #f1f5f9; }
        .barra { height: 3px; background: #0f172a; margin-top: 2px; }
        .barra-fondo { background: #e2e8f0; height: 3px; }

        /* Tabla principal */
        .datos th.right, .mini th.right { text-align: right; }
        .seccion { font-size: 9px; letter-spacing: 1px; text-transform: uppercase; color: #64748b; margin: 4px 0 4px; }
        .datos thead { display: table-header-group; }
        .datos th { font-size: 9px; letter-spacing: 0.6px; text-transform: uppercase; color: #475569; font-weight: bold; text-align: left; padding: 5px 4px; background: #f1f5f9; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; }
        .datos td { padding: 4px 4px; border-bottom: 1px solid #eef2f6; }
        .datos tr { page-break-inside: avoid; }
        .datos tr.par td { background: #fbfcfd; }
        .datos tr.anulada td { color: #94a3b8; }
        .datos tr.anulada .monto { text-decoration: line-through; }
        .datos tfoot td { border-top: 1.5px solid #0f172a; border-bottom: none; padding-top: 5px; font-weight: bold; font-size: 11px; }
        .sub { font-size: 9px; color: #94a3b8; }
        .estado { font-size: 9px; padding: 1px 4px; border-radius: 2px; border: 1px solid #cbd5e1; color: #334155; }
        .estado.APROBADO { border-color: #a7f3d0; background: #ecfdf5; color: #047857; }
        .estado.ANULADO { border-color: #fecdd3; background: #fff1f2; color: #be123c; }
        .estado.PENDIENTE { border-color: #fde68a; background: #fffbeb; color: #b45309; }
    </style>
</head>
<body>
    <div class="pie">
        <table>
            <tr>
                <td>{{ $empresa->nombre_comercial ?? '' }} · Reporte de ventas · Generado {{ now()->format('d/m/Y H:i') }}@if($generadoPor) por {{ $generadoPor }}@endif</td>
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
                <div class="eyebrow">Comercial</div>
                <div class="titulo">Reporte de ventas</div>
            </td>
        </tr>
    </table>
    <div class="regla"></div>

    {{-- Metadatos --}}
    <table class="meta">
        <tr>
            <td style="width: 28%;">
                <div class="eyebrow">Periodo</div>
                <div class="valor">{{ $periodo ?? 'Todas las fechas' }}</div>
            </td>
            <td style="width: 28%;">
                <div class="eyebrow">Ordenado por</div>
                <div class="valor">{{ ucfirst($orden) }}</div>
            </td>
            <td>
                <div class="eyebrow">Filtros</div>
                <div style="margin-top: 2px;">
                    @forelse($etiquetas as $e)
                        <span class="chip">{{ $e }}</span>
                    @empty
                        <span class="muted">Sin filtros adicionales</span>
                    @endforelse
                </div>
            </td>
        </tr>
    </table>

    {{-- Indicadores --}}
    <table class="kpis">
        <tr>
            <td>
                <div class="eyebrow">Monto vendido</div>
                <div class="kpi-valor">{{ $m }} {{ $fmt($resumen['monto']) }}</div>
                <div class="kpi-sub">Sin anuladas</div>
            </td>
            <td>
                <div class="eyebrow">Ventas</div>
                <div class="kpi-valor">{{ number_format($resumen['cantidad']) }}</div>
                <div class="kpi-sub">Válidas</div>
            </td>
            <td>
                <div class="eyebrow">Ticket promedio</div>
                <div class="kpi-valor">{{ $m }} {{ $fmt($resumen['promedio']) }}</div>
                <div class="kpi-sub">Por venta</div>
            </td>
            <td>
                <div class="eyebrow">Clientes</div>
                <div class="kpi-valor">{{ number_format($resumen['clientes']) }}</div>
                <div class="kpi-sub">Distintos</div>
            </td>
            <td>
                <div class="eyebrow">Anuladas</div>
                <div class="kpi-valor" style="{{ $resumen['anuladas'] ? 'color:#be123c;' : '' }}">{{ number_format($resumen['anuladas']) }}</div>
                <div class="kpi-sub">{{ $m }} {{ $fmt($resumen['monto_anuladas']) }}</div>
            </td>
        </tr>
    </table>

    {{-- Desgloses --}}
    @if($resumen['cantidad'] > 0)
        <table class="desglose">
            <tr>
                @foreach([['Por tipo de pago', $resumen['por_pago']], ['Por usuario', array_slice($resumen['por_usuario'], 0, 8)]] as $i => [$tituloDesglose, $filas])
                    <td style="{{ $i === 0 ? 'padding-right: 10px;' : 'padding-left: 10px;' }}">
                        <table class="mini">
                            <thead>
                                <tr>
                                    <th>{{ $tituloDesglose }}</th>
                                    <th class="right" style="width: 14%;">Cant.</th>
                                    <th class="right" style="width: 30%;">Monto</th>
                                    <th class="right" style="width: 12%;">%</th>
                                </tr>
                            </thead>
                            <tbody>
                                @foreach($filas as $fila)
                                    @php $pct = $resumen['monto'] > 0 ? ($fila['monto'] / $resumen['monto']) * 100 : 0; @endphp
                                    <tr>
                                        <td>
                                            {{ $fila['nombre'] }}
                                            <div class="barra-fondo"><div class="barra" style="width: {{ max(1, round($pct)) }}%;"></div></div>
                                        </td>
                                        <td class="right">{{ $fila['cantidad'] }}</td>
                                        <td class="right nowrap">{{ $fmt($fila['monto']) }}</td>
                                        <td class="right muted">{{ number_format($pct, 1) }}</td>
                                    </tr>
                                @endforeach
                            </tbody>
                        </table>
                    </td>
                @endforeach
            </tr>
        </table>
    @endif

    {{-- Detalle --}}
    <div class="seccion">Detalle · {{ $ventas->count() }} {{ $ventas->count() === 1 ? 'registro' : 'registros' }}</div>
    <table class="datos">
        <thead>
            <tr>
                <th style="width: 9%;">Folio</th>
                <th style="width: 11%;">Fecha</th>
                <th>Cliente</th>
                <th style="width: 13%;">Pago</th>
                <th style="width: 9%;">Estado</th>
                <th style="width: 14%;">Creada por</th>
                <th class="right" style="width: 13%;">Total ({{ $m }})</th>
            </tr>
        </thead>
        <tbody>
            @forelse($ventas as $i => $v)
                @php
                    $codigo = $estadoDe($v);
                    $fecha = data_get($v, 'created_at') ?? data_get($v, 'fecha');
                    $fecha = $fecha ? \Carbon\Carbon::parse($fecha) : null;
                    $nit = data_get($v, 'cliente.nit');
                @endphp
                <tr class="{{ $i % 2 ? 'par' : '' }} {{ $codigo === 'ANULADO' ? 'anulada' : '' }}">
                    <td class="nowrap">
                        <span class="bold">#{{ data_get($v, 'id') }}</span>
                        @if(data_get($v, 'numero'))<div class="sub">{{ data_get($v, 'numero') }}</div>@endif
                    </td>
                    <td class="nowrap">
                        {{ $fecha?->format('d/m/Y') ?? '—' }}
                        @if($fecha)<div class="sub">{{ $fecha->format('H:i') }}</div>@endif
                    </td>
                    <td>
                        {{ data_get($v, 'cliente.nombre') ?? 'Sin cliente' }}
                        @if($nit)<div class="sub">NIT/CI {{ $nit }}</div>@endif
                    </td>
                    <td>{{ data_get($v, 'tipoPago.nombre') ?? data_get($v, 'tipo_pago.nombre') ?? '—' }}</td>
                    <td><span class="estado {{ $codigo }}">{{ $nombreEstado[$codigo] ?? (data_get($v, 'estadoDocumento.nombre') ?? '—') }}</span></td>
                    <td>{{ \Illuminate\Support\Str::limit(data_get($v, 'usuario.name') ?? '—', 22) }}</td>
                    <td class="right nowrap monto bold">{{ $fmt(data_get($v, 'total', 0)) }}</td>
                </tr>
            @empty
                <tr>
                    <td colspan="7" class="center muted" style="padding: 18px;">No hay ventas para los filtros seleccionados.</td>
                </tr>
            @endforelse
        </tbody>
        @if($ventas->count())
            <tfoot>
                <tr>
                    <td colspan="4">Total vendido <span class="muted" style="font-weight: normal; font-size: 9.5px;">· {{ $resumen['cantidad'] }} ventas válidas, sin {{ $resumen['anuladas'] }} anuladas</span></td>
                    <td colspan="3" class="right nowrap">{{ $m }} {{ $fmt($resumen['monto']) }}</td>
                </tr>
            </tfoot>
        @endif
    </table>
</body>
</html>
