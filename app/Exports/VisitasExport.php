<?php

namespace App\Exports;

use App\Models\VisitaPreventistaCliente;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Reporte de visitas de preventistas en Excel (.xlsx), generado con PhpSpreadsheet.
 */
class VisitasExport
{
    private const ENCABEZADOS = [
        'ID',
        'Fecha y Hora',
        'Preventista',
        'Cliente',
        'Tipo de Visita',
        'Estado',
        'Motivo No Atención',
        'Dentro de Horario',
        'Latitud',
        'Longitud',
        'Observaciones',
    ];

    public function __construct(private array $filters = [])
    {
    }

    public function query(): Builder
    {
        $query = VisitaPreventistaCliente::with(['preventista.user', 'cliente'])
            ->orderBy('fecha_hora_visita', 'desc');

        if (!empty($this->filters['preventista_id'])) {
            $query->where('preventista_id', $this->filters['preventista_id']);
        }

        if (!empty($this->filters['fecha_inicio']) && !empty($this->filters['fecha_fin'])) {
            $query->whereBetween('fecha_hora_visita', [
                Carbon::parse($this->filters['fecha_inicio'])->startOfDay(),
                Carbon::parse($this->filters['fecha_fin'])->endOfDay(),
            ]);
        }

        if (!empty($this->filters['estado_visita'])) {
            $query->where('estado_visita', $this->filters['estado_visita']);
        }

        if (!empty($this->filters['tipo_visita'])) {
            $query->where('tipo_visita', $this->filters['tipo_visita']);
        }

        return $query;
    }

    public function map(VisitaPreventistaCliente $visita): array
    {
        return [
            $visita->id,
            $visita->fecha_hora_visita->format('d/m/Y H:i'),
            $visita->preventista->user->name ?? 'N/A',
            $visita->cliente->nombre ?? 'N/A',
            $visita->tipo_visita->label(),
            $visita->estado_visita->label(),
            $visita->motivo_no_atencion?->label() ?? '-',
            $visita->dentro_ventana_horaria ? 'Sí' : 'No',
            $visita->latitud,
            $visita->longitud,
            $visita->observaciones ?? '-',
        ];
    }

    public function spreadsheet(): Spreadsheet
    {
        $spreadsheet = new Spreadsheet();
        $hoja = $spreadsheet->getActiveSheet();
        $hoja->setTitle('Visitas');

        $hoja->fromArray(self::ENCABEZADOS, null, 'A1');
        $hoja->getStyle('A1:K1')->getFont()->setBold(true);

        $fila = 2;
        foreach ($this->query()->lazy() as $visita) {
            $hoja->fromArray($this->map($visita), null, "A{$fila}");
            $fila++;
        }

        foreach (range('A', 'K') as $columna) {
            $hoja->getColumnDimension($columna)->setAutoSize(true);
        }

        return $spreadsheet;
    }

    public function download(string $filename): StreamedResponse
    {
        $escritor = new Xlsx($this->spreadsheet());

        return response()->streamDownload(function () use ($escritor) {
            $escritor->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }
}
