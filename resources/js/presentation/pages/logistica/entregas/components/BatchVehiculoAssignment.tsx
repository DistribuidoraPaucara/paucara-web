import type { ChoferEntrega, VehiculoCompleto } from '@/domain/entities/entregas';
import type { Id } from '@/domain/entities/shared';
import { Badge } from '@/presentation/components/ui/badge';
import { Card } from '@/presentation/components/ui/card';
import { Label } from '@/presentation/components/ui/label';
import { AlertCircle, CheckCircle2, Truck, User } from 'lucide-react';
import { useMemo } from 'react';

interface BatchVehiculoAssignmentProps {
    vehiculos: VehiculoCompleto[];
    choferes: ChoferEntrega[];
    selectedVehiculoId: Id | null | undefined;
    selectedChoferId: Id | null | undefined;
    pesoTotal: number;
    onVehiculoSelect: (vehiculoId: Id) => void;
    onChoferSelect: (choferId: Id) => void;
}

export default function BatchVehiculoAssignment({
    vehiculos,
    choferes,
    selectedVehiculoId,
    selectedChoferId,
    pesoTotal,
    onVehiculoSelect,
    onChoferSelect,
}: BatchVehiculoAssignmentProps) {
    const selectedVehiculo = useMemo(() => vehiculos.find((v) => v.id === selectedVehiculoId), [vehiculos, selectedVehiculoId]);

    const vehiculosCompatibles = useMemo(() => {
        return vehiculos.filter((v) => (v.capacidad_kg ?? 0) >= pesoTotal);
    }, [vehiculos, pesoTotal]);

    const capacidadSuficiente = selectedVehiculo && pesoTotal <= (selectedVehiculo.capacidad_kg ?? 0);
    const capacidadInsuficiente = selectedVehiculo && pesoTotal > (selectedVehiculo.capacidad_kg ?? 0);

    return (
        <div className="space-y-6">
            {/* Seleccionar Vehículo */}
            <div className="space-y-3">
                <div className="flex items-center gap-2">
                    <Truck className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    <Label className="text-lg font-semibold text-gray-900 dark:text-white">Seleccionar Vehículo</Label>
                </div>

                {pesoTotal > 0 && (
                    <Card className="border-blue-200 bg-blue-50 p-3 dark:border-blue-800 dark:bg-blue-900/20">
                        <p className="text-sm text-blue-800 dark:text-blue-200">
                            Peso total: <strong>{pesoTotal.toFixed(1)} kg</strong> - Se necesita capacidad mínima de <strong>{pesoTotal} kg</strong>
                        </p>
                    </Card>
                )}

                {vehiculosCompatibles.length === 0 ? (
                    <Card className="border-red-200 bg-red-50 p-3 dark:border-red-800 dark:bg-red-900/20">
                        <div className="flex gap-2">
                            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-600 dark:text-red-400" />
                            <div>
                                <p className="text-sm font-medium text-red-800 dark:text-red-200">No hay vehículos disponibles</p>
                                <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                                    El peso total excede la capacidad de todos los vehículos disponibles
                                </p>
                            </div>
                        </div>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {vehiculosCompatibles.map((vehiculo) => {
                            const espacioDisponible = (vehiculo.capacidad_kg ?? 0) - pesoTotal;
                            const isSelected = selectedVehiculoId === vehiculo.id;

                            return (
                                <Card
                                    key={vehiculo.id}
                                    onClick={() => onVehiculoSelect(vehiculo.id)}
                                    className={`cursor-pointer p-3 transition-all ${
                                        isSelected
                                            ? 'bg-blue-50 ring-2 ring-blue-500 dark:bg-blue-900/20 dark:ring-blue-400'
                                            : 'hover:shadow-md dark:hover:bg-slate-800'
                                    } dark:border-slate-700 dark:bg-slate-900`}
                                >
                                    <div className="mb-2 flex items-start justify-between">
                                        <div>
                                            <h4 className="font-semibold text-gray-900 dark:text-white">{vehiculo.placa}</h4>
                                            <p className="text-xs text-gray-600 dark:text-gray-400">
                                                {vehiculo.marca} {vehiculo.modelo}
                                            </p>
                                        </div>
                                        {isSelected && <CheckCircle2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
                                    </div>

                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-gray-600 dark:text-gray-400">Capacidad:</span>
                                            <span className="font-semibold text-gray-900 dark:text-white">{vehiculo.capacidad_kg} kg</span>
                                        </div>

                                        {pesoTotal > 0 && (
                                            <div className="flex items-center justify-between text-sm">
                                                <span className="text-gray-600 dark:text-gray-400">Disponible:</span>
                                                <Badge
                                                    variant="outline"
                                                    className={
                                                        espacioDisponible >= 50
                                                            ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-200'
                                                            : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-200'
                                                    }
                                                >
                                                    {espacioDisponible.toFixed(1)} kg
                                                </Badge>
                                            </div>
                                        )}
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                )}

                {/* Validación de capacidad */}
                {capacidadSuficiente && (
                    <Card className="border-green-200 bg-green-50 p-3 dark:border-green-800 dark:bg-green-900/20">
                        <p className="text-sm text-green-800 dark:text-green-200">✓ Capacidad validada correctamente</p>
                    </Card>
                )}

                {capacidadInsuficiente && (
                    <Card className="border-red-200 bg-red-50 p-3 dark:border-red-800 dark:bg-red-900/20">
                        <p className="text-sm text-red-800 dark:text-red-200">
                            ⚠️ Capacidad insuficiente: Faltarían {(pesoTotal - (selectedVehiculo?.capacidad_kg ?? 0)).toFixed(1)} kg
                        </p>
                    </Card>
                )}
            </div>

            {/* Seleccionar Chofer */}
            <div className="space-y-3">
                <div className="flex items-center gap-2">
                    <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    <Label className="text-lg font-semibold text-gray-900 dark:text-white">Seleccionar Chofer</Label>
                </div>

                {choferes.length === 0 ? (
                    <Card className="border-yellow-200 bg-yellow-50 p-3 dark:border-yellow-800 dark:bg-yellow-900/20">
                        <p className="text-sm text-yellow-800 dark:text-yellow-200">No hay choferes disponibles</p>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {choferes.map((chofer) => {
                            const isSelected = selectedChoferId === chofer.id;

                            return (
                                <Card
                                    key={chofer.id}
                                    onClick={() => onChoferSelect(chofer.id)}
                                    className={`cursor-pointer p-3 transition-all ${
                                        isSelected
                                            ? 'bg-blue-50 ring-2 ring-blue-500 dark:bg-blue-900/20 dark:ring-blue-400'
                                            : 'hover:shadow-md dark:hover:bg-slate-800'
                                    } dark:border-slate-700 dark:bg-slate-900`}
                                >
                                    <div className="flex items-start justify-between">
                                        <div className="flex-1">
                                            <h4 className="font-semibold text-gray-900 dark:text-white">{chofer.name}</h4>
                                            {chofer.email && <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">{chofer.email}</p>}
                                        </div>
                                        {isSelected && <CheckCircle2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Resumen de asignación */}
            {selectedVehiculoId && selectedChoferId && (
                <Card className="border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 p-4 dark:border-blue-800 dark:from-blue-900/20 dark:to-indigo-900/20">
                    <h4 className="mb-2 font-semibold text-gray-900 dark:text-white">Asignación Confirmada</h4>
                    <div className="space-y-1 text-sm">
                        <p className="text-gray-700 dark:text-gray-300">
                            <span className="font-medium">Vehículo:</span> {selectedVehiculo?.placa} ({selectedVehiculo?.capacidad_kg} kg)
                        </p>
                        <p className="text-gray-700 dark:text-gray-300">
                            <span className="font-medium">Chofer:</span> {choferes.find((c) => c.id === selectedChoferId)?.nombre}
                        </p>
                        <p className="text-gray-700 dark:text-gray-300">
                            <span className="font-medium">Peso Total:</span> {pesoTotal.toFixed(1)} kg
                        </p>
                    </div>
                </Card>
            )}
        </div>
    );
}
