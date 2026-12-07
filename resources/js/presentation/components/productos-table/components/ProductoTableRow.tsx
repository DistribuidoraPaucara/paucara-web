import { Fragment } from 'react';
import type { ComboItem, DetalleProducto } from '../types';
import ComboExpandedRows from './ComboExpandedRows';
import FilaCompra from './FilaCompra';
import FilaVenta from './FilaVenta';

interface ProductoTableRowProps {
    detalle: DetalleProducto;
    index: number;
    tipo: 'compra' | 'venta';
    readOnly?: boolean;
    es_farmacia?: boolean;
    // Combos
    comboExpandido: boolean;
    onToggleCombo: () => void;
    comboItemsMap: Record<string, ComboItem[]>;
    setComboItemsMap: React.Dispatch<React.SetStateAction<Record<string, ComboItem[]>>>;
    onComboItemsChange?: (detailIndex: number, items: ComboItem[]) => void;
    // Edición
    onUpdateDetail: (index: number, field: keyof DetalleProducto, value: number | string) => void;
    onUpdateDetailMultiple?: (index: number, updates: Record<string, number | string | null>) => void;
    onRemoveDetail: (index: number) => void;
    // Compras
    tieneDiferencia?: boolean;
    esAumento?: boolean;
    onAbrirModalCascada?: (index: number, detalle: DetalleProducto) => void;
    // Ventas
    default_tipo_precio_id?: number | string;
    onManualTipoPrecioChange?: (productoId: number) => void;
    mostrarPesoEnvio?: boolean;
    resumirDatosProducto?: boolean;
    ocultarRangos?: boolean;
    enlaceEditarProducto?: boolean;
    enlaceReservas?: boolean;
    proformaConvertida?: boolean;
}

export default function ProductoTableRow({
    detalle,
    index,
    tipo,
    readOnly = false,
    es_farmacia = false,
    comboExpandido,
    onToggleCombo,
    comboItemsMap,
    setComboItemsMap,
    onComboItemsChange,
    onUpdateDetail,
    onUpdateDetailMultiple,
    onRemoveDetail,
    tieneDiferencia = false,
    esAumento = false,
    onAbrirModalCascada = () => {},
    default_tipo_precio_id,
    onManualTipoPrecioChange,
    mostrarPesoEnvio = false,
    resumirDatosProducto = false,
    ocultarRangos = false,
    enlaceEditarProducto = false,
    enlaceReservas = false,
    proformaConvertida = false,
}: ProductoTableRowProps) {
    const esCombo = detalle.producto?.es_combo === true;

    // Varios campos de una sola vez: con llamadas seguidas a onUpdateDetail solo sobreviviría la última
    const actualizarCampos = (campos: Record<string, number | string | null>) => {
        if (onUpdateDetailMultiple) {
            onUpdateDetailMultiple(index, campos);
        } else {
            Object.entries(campos).forEach(([campo, valor]) => onUpdateDetail(index, campo as keyof DetalleProducto, valor as number | string));
        }
    };

    const base = {
        detalle,
        index,
        readOnly,
        es_farmacia,
        enlaceEditarProducto,
        esCombo,
        comboExpandido,
        onToggleCombo,
        onUpdateDetail,
        actualizarCampos,
        onRemoveDetail,
    };

    const fila =
        tipo === 'compra' ? (
            <FilaCompra {...base} tieneDiferencia={tieneDiferencia} esAumento={esAumento} onAbrirModalCascada={onAbrirModalCascada} />
        ) : (
            <FilaVenta
                {...base}
                default_tipo_precio_id={default_tipo_precio_id}
                onManualTipoPrecioChange={onManualTipoPrecioChange}
                mostrarPesoEnvio={mostrarPesoEnvio}
                resumirDatosProducto={resumirDatosProducto}
                ocultarRangos={ocultarRangos}
                enlaceReservas={enlaceReservas}
                proformaConvertida={proformaConvertida}
            />
        );

    if (!esCombo || !comboExpandido) return fila;

    return (
        <Fragment>
            {fila}
            <ComboExpandedRows
                detalle={detalle}
                index={index}
                tipo={tipo}
                readOnly={readOnly}
                comboItemsMap={comboItemsMap}
                setComboItemsMap={setComboItemsMap}
                onComboItemsChange={onComboItemsChange}
                mostrarPesoEnvio={mostrarPesoEnvio}
                resumirDatosProducto={resumirDatosProducto}
            />
        </Fragment>
    );
}
