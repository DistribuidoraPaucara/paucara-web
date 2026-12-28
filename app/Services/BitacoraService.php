<?php

namespace App\Services;

use App\Models\Compra;
use App\Models\Egreso;
use App\Models\Entrega;
use App\Models\EntregaVentaConfirmacion;
use App\Models\Ingreso;
use App\Models\Proforma;
use App\Models\User;
use App\Models\Venta;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Spatie\Activitylog\Models\Activity;

/**
 * Bitácora de acciones de los usuarios (tabla activity_log).
 *
 * Los cambios hechos con create/update/delete llegan solos por BitacoraObserver.
 * Lo que no dispara eventos de Eloquent (updateQuietly, updates masivos,
 * reemplazo de detalles) se registra llamando a este servicio.
 *
 * Todo lo que una misma petición le hace a un documento queda en un solo
 * registro: crear una venta la guarda varias veces y es una sola acción.
 */
class BitacoraService
{
    public const MODULOS = [
        'sesion' => 'Sesión',
        'ventas' => 'Ventas',
        'compras' => 'Compras',
        'proformas' => 'Proformas',
        'entregas' => 'Entregas',
        'confirmaciones' => 'Confirmaciones de entrega',
        'egresos' => 'Egresos',
        'ingresos' => 'Ingresos',
    ];

    public const EVENTOS = [
        'inicio_sesion' => 'Inició sesión',
        'cierre_sesion' => 'Cerró sesión',
        'creado' => 'Creó',
        'editado' => 'Editó',
        'aprobado' => 'Aprobó',
        'rechazado' => 'Rechazó',
        'convertido' => 'Convirtió en venta',
        'despachado' => 'Despachó',
        'finalizado' => 'Finalizó',
        'confirmado' => 'Confirmó',
        'anulado' => 'Anuló',
        'eliminado' => 'Eliminó',
    ];

    private const DOCUMENTOS = [
        Venta::class => ['ventas', 'la venta'],
        Compra::class => ['compras', 'la compra'],
        Proforma::class => ['proformas', 'la proforma'],
        Entrega::class => ['entregas', 'la entrega'],
        EntregaVentaConfirmacion::class => ['confirmaciones', 'la entrega de la venta'],
        Egreso::class => ['egresos', 'el egreso'],
        Ingreso::class => ['ingresos', 'el ingreso'],
    ];

    /** Acciones que dan de alta el documento: muestran un resumen, no cambios */
    private const ALTAS = ['creado', 'confirmado'];

    /** Lo que cambia solo en la venta al mover su entrega o confirmar la visita */
    private const DERIVADOS_VENTA = ['estado_logistico_id', 'observaciones_logistica', 'entrega_id'];

    /** Columna del estado y acción que significa llegar a cada código */
    private const ESTADOS = [
        'estado_documento_id' => [
            'APROBADO' => 'aprobado', 'ANULADO' => 'anulado', 'CANCELADO' => 'anulado',
        ],
        'estado_proforma_id' => [
            'APROBADA' => 'aprobado', 'RECHAZADA' => 'rechazado', 'CONVERTIDA' => 'convertido',
        ],
        'estado_entrega_id' => [
            'EN_TRANSITO' => 'despachado', 'ENTREGADO' => 'finalizado', 'CANCELADA' => 'anulado',
        ],
        'estado' => [
            'EN_TRANSITO' => 'despachado', 'ENTREGADO' => 'finalizado', 'CANCELADA' => 'anulado',
        ],
    ];

    /** Solo se registran estos campos: [etiqueta, tipo o tabla.columna] */
    private const CAMPOS = [
        'fecha' => ['Fecha', 'fecha'],
        'fecha_vencimiento' => ['Vencimiento', 'fecha'],
        'cliente_id' => ['Cliente', 'clientes.nombre'],
        'proveedor_id' => ['Proveedor', 'proveedores.nombre'],
        'estado_documento_id' => ['Estado', 'estados_documento.nombre'],
        'estado_proforma_id' => ['Estado', 'estados_logistica.nombre'],
        'estado_logistico_id' => ['Estado de entrega', 'estados_logistica.nombre'],
        'numero_factura' => ['N.º de factura', 'texto'],
        'descuento' => ['Descuento', 'monto'],
        'total' => ['Total', 'monto'],
        'politica_pago' => ['Política de pago', 'texto'],
        'tipo_pago_id' => ['Tipo de pago', 'tipos_pago.nombre'],
        'estado_pago' => ['Estado de pago', 'texto'],
        'monto_pagado' => ['Monto pagado', 'monto'],
        'moneda_id' => ['Moneda', 'monedas.nombre'],
        'almacen_id' => ['Almacén', 'almacenes.nombre'],
        'preventista_id' => ['Preventista', 'users.name'],
        'tipo_entrega' => ['Tipo de entrega', 'texto'],
        'entrega_id' => ['Entrega', 'entregas.numero_entrega'],
        'direccion_cliente_id' => ['Dirección', 'direcciones_cliente.direccion'],
        'direccion_entrega_solicitada_id' => ['Dirección solicitada', 'direcciones_cliente.direccion'],
        'direccion_entrega_confirmada_id' => ['Dirección confirmada', 'direcciones_cliente.direccion'],
        'fecha_entrega_comprometida' => ['Entrega comprometida', 'fecha'],
        'fecha_entrega_solicitada' => ['Entrega solicitada', 'fecha'],
        'hora_entrega_solicitada' => ['Hora solicitada', 'hora'],
        'fecha_entrega_confirmada' => ['Entrega confirmada', 'fecha'],
        'hora_entrega_confirmada' => ['Hora confirmada', 'hora'],
        'observaciones' => ['Observaciones', 'texto'],
        'observaciones_rechazo' => ['Motivo de rechazo', 'texto'],
        'observaciones_logistica' => ['Observaciones de entrega', 'texto'],
        // Egresos e ingresos
        'tipo_operacion_caja_id' => ['Tipo', 'tipo_operacion_caja.nombre'],
        'descripcion' => ['Descripción', 'texto'],
        // Entregas
        'estado_entrega_id' => ['Estado', 'estados_logistica.nombre'],
        'estado' => ['Estado', 'codigo'],
        'chofer_id' => ['Chofer', 'users.name'],
        'entregador_id' => ['Entregador', 'users.name'],
        'vehiculo_id' => ['Vehículo', 'vehiculos.placa'],
        'zona_id' => ['Zona', 'localidades.nombre'],
        'fecha_programada' => ['Fecha programada', 'fecha_hora'],
        'motivo_cancelacion' => ['Motivo de cancelación', 'texto'],
        // Confirmaciones
        'tipo_confirmacion' => ['Resultado', 'codigo'],
        'total_dinero_recibido' => ['Dinero recibido', 'monto'],
        'desglose_pagos' => ['Pagos', 'pagos'],
        'productos_devueltos' => ['Productos devueltos', 'productos'],
        'monto_devuelto' => ['Monto devuelto', 'monto'],
        'motivo_rechazo' => ['Motivo', 'texto'],
        'confirmado_por' => ['Confirmado por', 'users.name'],
    ];

    /** Campos del resumen al crear o eliminar */
    private const RESUMEN = [
        'cliente_id', 'proveedor_id', 'tipo_operacion_caja_id', 'descripcion',
        'estado_documento_id', 'estado_proforma_id', 'total', 'politica_pago', 'tipo_pago_id',
        'chofer_id', 'vehiculo_id', 'zona_id', 'fecha_programada',
        'tipo_confirmacion', 'total_dinero_recibido', 'desglose_pagos', 'productos_devueltos',
        'monto_devuelto', 'motivo_rechazo', 'observaciones_logistica',
    ];

    public static function inicioSesion(User $user): void
    {
        self::sesion('inicio_sesion', $user);
    }

    public static function cierreSesion(?User $user, ?string $motivo = null): void
    {
        if ($user) {
            self::sesion('cierre_sesion', $user, $motivo);
        }
    }

    public static function creado(Model $doc): void
    {
        self::seguro(fn () => self::guardar($doc, $doc instanceof EntregaVentaConfirmacion ? 'confirmado' : 'creado', []));
    }

    /**
     * Rehace el resumen de un documento recién creado cuando ya tiene sus
     * detalles, que se guardan después de la cabecera.
     */
    public static function completar(Model $doc): void
    {
        self::seguro(function () use ($doc) {
            $registro = self::registroDeLaPeticion($doc);
            if (in_array($registro?->event, self::ALTAS, true)) {
                self::guardar($doc, $registro->event, []);
            }
        });
    }

    public static function eliminado(Model $doc): void
    {
        self::seguro(fn () => self::guardar($doc, 'eliminado', []));
    }

    /** Registra el último guardado del documento, haya disparado eventos o no. */
    public static function actualizado(Model $doc): void
    {
        self::seguro(function () use ($doc) {
            $cambios = [];
            foreach ($doc->getPrevious() as $campo => $antes) {
                // El estado de la entrega se guarda dos veces: manda la referencia al catálogo
                $repetido = $campo === 'estado' && array_key_exists('estado_entrega_id', $doc->getPrevious());
                if (isset(self::CAMPOS[$campo]) && ! $repetido) {
                    $cambios[$campo] = [
                        'campo' => self::CAMPOS[$campo][0],
                        'antes' => self::texto($campo, $antes),
                        'despues' => self::texto($campo, $doc->getAttributes()[$campo] ?? null),
                    ];
                }
            }
            self::guardar($doc, 'editado', $cambios);
        });
    }

    /**
     * Productos del documento ahora mismo. Se toma antes de reemplazar los
     * detalles, para pasarlo luego a productosCambiados().
     */
    public static function productosDe(Model $doc): array
    {
        return self::seguro(fn () => $doc->detalles()->with('producto:id,nombre')->orderBy('id')->get()
            ->groupBy(fn ($d) => $d->producto?->nombre ?? "Producto #{$d->producto_id}")
            ->map(fn ($lineas) => $lineas
                ->map(fn ($d) => (float) $d->cantidad . ' × ' . self::monto($d->precio_unitario))
                ->implode(' + '))
            ->all()) ?? [];
    }

    public static function productosCambiados(Model $doc, array $antes): void
    {
        self::seguro(function () use ($doc, $antes) {
            $despues = self::productosDe($doc);
            $cambios = [];
            foreach (array_keys($antes + $despues) as $nombre) {
                $cambios["producto:{$nombre}"] = [
                    'campo' => (string) $nombre,
                    'antes' => $antes[$nombre] ?? null,
                    'despues' => $despues[$nombre] ?? null,
                ];
            }
            self::guardar($doc, 'editado', $cambios);
        });
    }

    /** Ventas que lleva la entrega. Se toma antes de cambiarlas en bloque. */
    public static function ventasDe(Entrega $entrega): array
    {
        return self::seguro(fn () => Venta::where('entrega_id', $entrega->id)->orderBy('id')->pluck('numero')->all()) ?? [];
    }

    public static function ventasCambiadas(Entrega $entrega, array $antes): void
    {
        self::seguro(function () use ($entrega, $antes) {
            $despues = self::ventasDe($entrega);
            self::guardar($entrega, 'editado', [
                'ventas_agregadas' => [
                    'campo' => 'Ventas agregadas',
                    'antes' => null,
                    'despues' => implode(', ', array_diff($despues, $antes)) ?: null,
                ],
                'ventas_quitadas' => [
                    'campo' => 'Ventas quitadas',
                    'antes' => implode(', ', array_diff($antes, $despues)) ?: null,
                    'despues' => null,
                ],
            ]);
        });
    }

    private static function clave(string $modulo, mixed $id): string
    {
        return "bitacora.{$modulo}.{$id}";
    }

    private static function registroDeLaPeticion(Model $doc): ?Activity
    {
        $id = request()->attributes->get(self::clave(self::DOCUMENTOS[$doc::class][0], $doc->getKey()));

        // Puede no existir si se deshizo con la transacción
        return $id ? Activity::find($id) : null;
    }

    /** ¿Solo cambió lo que arrastra la entrega o la visita? */
    private static function esDerivado(array $cambios): bool
    {
        return ! array_diff(array_keys($cambios), self::DERIVADOS_VENTA);
    }

    /**
     * Despachar una entrega o confirmar una visita también cambia sus ventas.
     * Es una sola acción: se borran los registros de venta que solo la repiten.
     */
    private static function absorberVentas(): void
    {
        $peticion = request()->attributes;
        $peticion->set('bitacora_mueve_ventas', true);

        $ids = array_filter($peticion->all(), fn ($clave) => str_starts_with($clave, 'bitacora.ventas.'), ARRAY_FILTER_USE_KEY);
        Activity::whereIn('id', array_values($ids))->where('event', 'editado')->get()
            ->filter(fn (Activity $a) => self::esDerivado($a->properties->get('cambios') ?? []))
            ->each->delete();
    }

    private static function guardar(Model $doc, string $evento, array $cambios): void
    {
        [$modulo, $nombre] = self::DOCUMENTOS[$doc::class];

        $peticion = request()->attributes;
        $registro = self::registroDeLaPeticion($doc);
        $previo = $registro?->properties->toArray() ?? [];

        // Se conserva el primer "antes" y el último "después"
        $todos = $previo['cambios'] ?? [];
        foreach ($cambios as $campo => $cambio) {
            $cambio['antes'] = array_key_exists($campo, $todos) ? $todos[$campo]['antes'] : $cambio['antes'];
            $todos[$campo] = $cambio;
        }
        $todos = array_filter($todos, fn ($c) => $c['antes'] !== $c['despues']);

        if (in_array($registro?->event, self::ALTAS, true) && $evento !== 'eliminado') {
            $evento = $registro->event;
            $todos = [];
        } elseif ($evento === 'editado') {
            if (! $todos) {
                $registro?->delete();

                return;
            }
            $evento = self::eventoPorEstado($doc, $todos);
            if ($doc instanceof Venta && $peticion->get('bitacora_mueve_ventas') && self::esDerivado($todos)) {
                return;
            }
        }

        if ($doc instanceof Entrega || $doc instanceof EntregaVentaConfirmacion) {
            self::absorberVentas();
        }
        // Al anular una venta en ruta el sistema anota una visita rechazada: no la hizo nadie
        if ($doc instanceof Venta && $evento === 'anulado') {
            $peticion->set("bitacora_venta_anulada.{$doc->getKey()}", true);
            Activity::whereIn('id', (array) $peticion->get("bitacora_visitas.{$doc->getKey()}"))->delete();
        }
        if ($evento === 'confirmado' && $peticion->get("bitacora_venta_anulada.{$doc->venta_id}")) {
            return;
        }

        $numero = self::numero($doc);

        $propiedades = array_merge(self::contexto(auth()->user()), [
            'documento' => $numero,
            'cambios' => $todos,
            'datos' => in_array($evento, [...self::ALTAS, 'eliminado'], true) ? self::datos($doc) : null,
            'venta_id' => $doc instanceof EntregaVentaConfirmacion ? $doc->venta_id : null,
        ]);
        if ($doc instanceof EntregaVentaConfirmacion && $evento !== 'confirmado') {
            $nombre = 'la confirmación de entrega de la venta';
        }
        $descripcion = $evento === 'convertido'
            ? "Convirtió {$nombre} {$numero} en venta"
            : self::EVENTOS[$evento] . " {$nombre} {$numero}";

        if ($registro) {
            $registro->update(['event' => $evento, 'description' => $descripcion, 'properties' => $propiedades]);

            return;
        }

        $nuevo = activity($modulo)->performedOn($doc)->causedBy(auth()->user())
            ->event($evento)->withProperties($propiedades)->log($descripcion);
        $peticion->set(self::clave($modulo, $doc->getKey()), $nuevo?->getKey());
        if ($evento === 'confirmado') {
            $visitas = "bitacora_visitas.{$doc->venta_id}";
            $peticion->set($visitas, [...(array) $peticion->get($visitas), $nuevo?->getKey()]);
        }
    }

    private static function numero(Model $doc): string
    {
        $numero = match (true) {
            $doc instanceof Entrega => $doc->numero_entrega,
            $doc instanceof EntregaVentaConfirmacion => DB::table('ventas')->where('id', $doc->venta_id)->value('numero'),
            default => $doc->numero,
        };

        return $numero ?: "#{$doc->getKey()}";
    }

    private static function eventoPorEstado(Model $doc, array $cambios): string
    {
        foreach (self::ESTADOS as $columna => $acciones) {
            if (isset($cambios[$columna])) {
                $codigo = $doc->getAttributes()[$columna];
                if ($columna !== 'estado') {
                    $tabla = explode('.', self::CAMPOS[$columna][1])[0];
                    $codigo = DB::table($tabla)->where('id', $codigo)->value('codigo');
                }

                return $acciones[$codigo] ?? 'editado';
            }
        }

        return 'editado';
    }

    /** Resumen del documento al crearlo o eliminarlo */
    private static function datos(Model $doc): array
    {
        $datos = [];
        foreach (self::RESUMEN as $campo) {
            $valor = self::texto($campo, $doc->getAttributes()[$campo] ?? null);
            if ($valor !== null) {
                $datos[] = ['campo' => self::CAMPOS[$campo][0], 'valor' => $valor];
            }
        }
        if ($doc instanceof Entrega && $ventas = self::ventasDe($doc)) {
            $datos[] = ['campo' => 'Ventas (' . count($ventas) . ')', 'valor' => implode(', ', $ventas)];
        }
        if ($doc instanceof Egreso || $doc instanceof Ingreso) {
            $conceptos = $doc->detalles()->orderBy('id')->get()
                ->map(fn ($d) => "{$d->concepto}: " . self::monto($d->subtotal));
            if ($conceptos->isNotEmpty()) {
                $datos[] = ['campo' => 'Conceptos', 'valor' => $conceptos->implode(' · ')];
            }
        }

        return $datos;
    }

    private static function sesion(string $evento, User $user, ?string $motivo = null): void
    {
        self::seguro(fn () => activity('sesion')->causedBy($user)->event($evento)
            ->withProperties(self::contexto($user))
            ->log(self::EVENTOS[$evento] . ($motivo ? " ({$motivo})" : '')));
    }

    /** El nombre se copia para que el historial sobreviva si se elimina el usuario */
    private static function contexto(?User $user): array
    {
        $agente = (string) request()->userAgent();
        $consola = app()->runningInConsole() && ! app()->runningUnitTests();

        return [
            'usuario' => $user?->name,
            'ip' => $consola ? null : request()->ip(),
            // La app móvil (Flutter) se identifica como Dart
            'origen' => $consola ? 'Sistema' : (str_contains($agente, 'Dart/') ? 'App' : 'Web'),
            'dispositivo' => $consola ? null : mb_substr($agente, 0, 255),
        ];
    }

    private static function texto(string $campo, mixed $valor): ?string
    {
        if ($valor === null || $valor === '') {
            return null;
        }
        $tipo = self::CAMPOS[$campo][1];

        if (str_contains($tipo, '.')) {
            [$tabla, $columna] = explode('.', $tipo);

            return (string) (DB::table($tabla)->where('id', $valor)->value($columna) ?? "#{$valor}");
        }

        return match ($tipo) {
            'monto' => self::monto($valor),
            'fecha' => Carbon::parse($valor)->format('d/m/Y'),
            'hora' => Carbon::parse($valor)->format('H:i'),
            'fecha_hora' => Carbon::parse($valor)->format('d/m/Y H:i'),
            'codigo' => ucfirst(mb_strtolower(str_replace('_', ' ', (string) $valor))),
            'pagos' => self::lista($valor, fn ($p) => trim(($p['tipo_pago_nombre'] ?? '') . ' ' . self::monto($p['monto'] ?? 0))),
            'productos' => self::lista($valor, fn ($p) => ((float) ($p['cantidad'] ?? 0)) . ' × ' . ($p['producto_nombre'] ?? 'Producto')),
            default => trim((string) $valor),
        };
    }

    /** Columnas JSON; algunas se guardaron codificadas dos veces */
    private static function lista(mixed $valor, callable $formato): ?string
    {
        for ($i = 0; $i < 2 && is_string($valor); $i++) {
            $valor = json_decode($valor, true);
        }

        return implode(', ', array_map($formato, array_filter((array) $valor, 'is_array'))) ?: null;
    }

    private static function monto(mixed $valor): string
    {
        return 'Bs ' . number_format((float) $valor, 2, ',', '.');
    }

    /**
     * La bitácora nunca debe frenar una venta. La transacción anidada es un
     * savepoint: sin ella, un error aquí dejaría inservible en PostgreSQL la
     * transacción de quien llama.
     */
    private static function seguro(callable $accion): mixed
    {
        try {
            return DB::transaction(fn () => $accion());
        } catch (\Throwable $e) {
            Log::error('No se pudo registrar en la bitácora', ['error' => $e->getMessage()]);

            return null;
        }
    }
}
