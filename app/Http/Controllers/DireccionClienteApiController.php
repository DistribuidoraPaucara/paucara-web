<?php
namespace App\Http\Controllers;

use App\Helpers\ApiResponse;
use App\Models\Cliente;
use App\Models\DireccionCliente;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class DireccionClienteApiController extends Controller
{
    /**
     * Con 'clientes.direcciones.propias' el cliente maneja solo las suyas. Para
     * las de cualquier cliente hace falta 'clientes.manage', que no alcanza si
     * el usuario es únicamente un cliente.
     *
     * $soloEmpresa: ni siquiera el dueño puede. Por ahora la empresa es la única
     * que agrega y elimina direcciones.
     */
    private function autorizar(Request $request, Cliente $cliente, bool $soloEmpresa = false): void
    {
        $user = $request->user();

        $esSuyo = $cliente->user_id !== null && $cliente->user_id === $user->id;
        if (! $soloEmpresa && $esSuyo && $user->can('clientes.direcciones.propias')) {
            return;
        }

        $roles       = $user->getRoleNames()->map(fn ($rol) => strtolower($rol))->unique();
        $soloCliente = $roles->all() === ['cliente'];

        abort_if(
            $soloCliente || ! $user->can('clientes.manage'),
            403,
            $soloEmpresa
                ? 'Solo la empresa puede agregar o eliminar direcciones'
                : 'No tienes permiso para manejar las direcciones de este cliente'
        );
    }

    /**
     * API: Listar direcciones de un cliente
     */
    public function index(Request $request, Cliente $cliente): JsonResponse
    {
        $this->autorizar($request, $cliente);

        $direcciones = $cliente->direcciones()
            ->with('localidad')
            ->orderByDesc('es_principal')
            ->orderBy('id')
            ->get();

        return ApiResponse::success($direcciones);
    }

    /**
     * API: Crear nueva dirección para un cliente
     */
    public function store(Request $request, Cliente $cliente): JsonResponse
    {
        $this->autorizar($request, $cliente, soloEmpresa: true);

        $data = $request->validate([
            'direccion'     => ['required', 'string', 'max:255'],
            'localidad_id'  => ['nullable', 'exists:localidades,id'],
            'latitud'       => ['nullable', 'numeric'],
            'longitud'      => ['nullable', 'numeric'],
            'es_principal'  => ['boolean'],
            'observaciones' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            // Si no se proporciona localidad_id, usar la del cliente
            $data['localidad_id'] ??= $cliente->localidad_id;
            $data['es_principal'] ??= false;

            $direccion = DB::transaction(function () use ($cliente, $data) {
                // Si es principal, quitar la principal actual
                if ($data['es_principal']) {
                    $cliente->direcciones()->update(['es_principal' => false]);
                }

                return $cliente->direcciones()->create($data);
            });

            return ApiResponse::success(
                $direccion->load('localidad'),
                'Dirección creada exitosamente',
                201
            );

        } catch (\Exception $e) {
            Log::error('Error al crear dirección', ['cliente_id' => $cliente->id, 'error' => $e->getMessage()]);

            return ApiResponse::error('Error al crear dirección', 500);
        }
    }

    /**
     * API: Actualizar dirección específica
     */
    public function update(Request $request, Cliente $cliente, DireccionCliente $direccion): JsonResponse
    {
        $this->autorizar($request, $cliente);

        // Verificar que la dirección pertenece al cliente
        if ($direccion->cliente_id !== $cliente->id) {
            return ApiResponse::error('La dirección no pertenece a este cliente', 403);
        }

        $data = $request->validate([
            'direccion'     => ['sometimes', 'required', 'string', 'max:255'],
            'localidad_id'  => ['nullable', 'exists:localidades,id'],
            'latitud'       => ['nullable', 'numeric'],
            'longitud'      => ['nullable', 'numeric'],
            'es_principal'  => ['boolean'],
            'observaciones' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            DB::transaction(function () use ($cliente, $direccion, $data) {
                // Si se establece como principal, quitar la principal actual
                if ($data['es_principal'] ?? false) {
                    $cliente->direcciones()->where('id', '!=', $direccion->id)->update(['es_principal' => false]);
                }

                $direccion->update($data);
            });

            return ApiResponse::success(
                $direccion->fresh()->load('localidad'),
                'Dirección actualizada exitosamente'
            );

        } catch (\Exception $e) {
            Log::error('Error al actualizar dirección', ['cliente_id' => $cliente->id, 'error' => $e->getMessage()]);

            return ApiResponse::error('Error al actualizar dirección', 500);
        }
    }

    /**
     * API: Eliminar dirección
     */
    public function destroy(Request $request, Cliente $cliente, DireccionCliente $direccion): JsonResponse
    {
        $this->autorizar($request, $cliente, soloEmpresa: true);

        // Verificar que la dirección pertenece al cliente
        if ($direccion->cliente_id !== $cliente->id) {
            return ApiResponse::error('La dirección no pertenece a este cliente', 403);
        }

        try {
            $direccion->delete();

            return ApiResponse::success(null, 'Dirección eliminada exitosamente');

        } catch (QueryException $e) {
            Log::warning('No se pudo eliminar la dirección', ['direccion_id' => $direccion->id, 'error' => $e->getMessage()]);

            return ApiResponse::error('No se puede eliminar: la dirección está en uso', 409);
        }
    }

    /**
     * API: Establecer dirección como principal
     */
    public function establecerPrincipal(Request $request, Cliente $cliente, DireccionCliente $direccion): JsonResponse
    {
        $this->autorizar($request, $cliente);

        // Verificar que la dirección pertenece al cliente
        if ($direccion->cliente_id !== $cliente->id) {
            return ApiResponse::error('La dirección no pertenece a este cliente', 403);
        }

        try {
            DB::transaction(function () use ($cliente, $direccion) {
                // Quitar principal actual
                $cliente->direcciones()->where('id', '!=', $direccion->id)->update(['es_principal' => false]);

                // Establecer como principal
                $direccion->update(['es_principal' => true]);
            });

            return ApiResponse::success(
                $direccion->fresh(),
                'Dirección establecida como principal'
            );

        } catch (\Exception $e) {
            Log::error('Error al establecer dirección principal', ['cliente_id' => $cliente->id, 'error' => $e->getMessage()]);

            return ApiResponse::error('Error al establecer dirección principal', 500);
        }
    }
}
