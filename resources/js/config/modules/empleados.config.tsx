// Configuration: Empleados module configuration
import type { ModuleConfig } from '@/domain/entities/generic';
import type { Id } from '@/domain/entities/shared';
import type { Empleado, EmpleadoFormData } from '@/domain/entities/empleados';
import EmpleadoAccesoSistema from '@/presentation/components/empleados/EmpleadoAccesoSistema';
import FotoPerfilCampo from '@/presentation/components/empleados/FotoPerfilCampo';
import UsuarioEnlace from '@/presentation/components/usuarios/UsuarioEnlace';
import { Mail, Phone } from 'lucide-react';
import { createElement } from 'react';

export const empleadosConfig: ModuleConfig<Empleado, EmpleadoFormData> = {
    // Module identification
    moduleName: 'empleados',
    singularName: 'empleado',
    pluralName: 'empleados',

    // Display configuration
    displayName: 'Empleados',
    description: 'Gestiona los empleados de la empresa',

    // 🆕 Form sections (organizar campos en secciones)
    formSections: [
        {
            id: 'Información Personal',
            title: 'Información Personal',
            description: 'Datos personales del empleado',
            order: 1,
            icon: 'User',
            accent: 'blue',
            columns: 3,
            gridClassName: 'md:col-span-2 xl:col-span-8',
        },
        {
            id: 'Foto',
            title: 'Foto de perfil',
            description: 'JPG, PNG o GIF, hasta 5 MB. Opcional',
            order: 2,
            icon: 'Image',
            accent: 'pink',
            columns: 1,
            gridClassName: 'md:col-span-2 xl:col-span-4',
        },
        {
            id: 'Acceso al Sistema',
            title: 'Acceso al Sistema',
            description: 'Configuración de acceso, roles y permisos',
            order: 4,
            icon: 'Lock',
            accent: 'violet',
            columns: 3,
            gridClassName: 'md:col-span-2 xl:col-span-12',
        },
    ],

    // El listado tiene su propia tabla en pages/empleados/index.tsx
    tableColumns: [],

    // Form configuration
    formFields: [
        {
            key: 'codigo_empleado',
            label: 'Código de Empleado',
            type: 'text',
            placeholder: 'Se genera automáticamente si se deja vacío',
            visible: (data) => !!data.id, // Solo visible si tiene ID (modo edición)
            section: 'Información Personal',
        },
        {
            key: 'nombre',
            label: 'Nombre Completo',
            type: 'text',
            required: true,
            placeholder: 'Nombre completo del empleado',
            validation: { maxLength: 255 },
            colSpan: 2, // 🆕 Ocupa 2 columnas
            section: 'Información Personal',
            description: 'Nombre completo como aparece en su CI',
        },
        {
            key: 'ci',
            label: 'Cédula de Identidad',
            type: 'text',
            required: false,
            placeholder: 'Número de cédula de identidad (opcional)',
            validation: { minLength: 6, maxLength: 15 },
            colSpan: 1,
            section: 'Información Personal',
        },
        {
            key: 'fecha_ingreso',
            label: 'Fecha de Ingreso',
            type: 'date',
            required: true,
            colSpan: 1,
            section: 'Información Personal',
        },
        {
            key: 'telefono',
            label: 'Teléfono',
            type: 'text',
            placeholder: 'Número de teléfono',
            validation: { maxLength: 20 },
            colSpan: 1,
            section: 'Información Personal',
            prefix: createElement(Phone, { className: 'h-4 w-4 text-emerald-500' }), // 🆕 Icono de teléfono
        },
        {
            key: 'email',
            label: 'Email',
            type: 'text',
            required: false, // 🆕 Email es opcional (se puede usar nick o teléfono para login)
            placeholder: 'Correo electrónico (opcional)',
            validation: { maxLength: 255 },
            colSpan: 1,
            section: 'Información Personal',
            prefix: createElement(Mail, { className: 'h-4 w-4 text-violet-500' }), // 🆕 Icono de email
            description: 'Opcional - Se puede usar nick o teléfono para acceder',
        },
        /* {
            key: 'direccion',
            label: 'Dirección',
            type: 'textarea',
            placeholder: 'Dirección completa',
            validation: { maxLength: 500 },
            colSpan: 3, // 🆕 Ocupa todo el ancho
            section: 'Información Personal',
        }, */
        {
            key: 'foto_perfil',
            label: 'Foto de Perfil',
            type: 'custom',
            colSpan: 3,
            fullWidth: true,
            section: 'Foto',
            render: ({ value, onChange, disabled, error }) =>
                createElement(FotoPerfilCampo, { value, onChange, disabled: Boolean(disabled), error }),
        },
        // Campo personalizado para ubicación en mapa (DESHABILITADO - Las columnas latitud y longitud no existen en la tabla empleados)
        // {
        //     key: 'coordenadas',
        //     hidden: true, // Campo oculto, se maneja internamente
        //     label: 'Ubicación en el mapa',
        //     type: 'custom',
        //     colSpan: 3,
        //     fullWidth: true, // 🆕 Ocupa TODO el ancho de la pantalla
        //     section: 'Información Personal',
        //     render: ({ value, onChange, disabled, formData }) => {
        //         // formData contiene latitud y longitud separados
        //         const latitud = (formData as any)?.latitud;
        //         const longitud = (formData as any)?.longitud;
        //
        //         return createElement(MapPicker, {
        //             latitude: latitud,
        //             longitude: longitud,
        //             onLocationSelect: (lat: number, lng: number, address?: string) => {
        //                 // Actualizar los campos latitud y longitud
        //                 onChange({ latitud: lat, longitud: lng, address });
        //             },
        //             label: 'Ubicación del empleado',
        //             description: 'Selecciona la ubicación del empleado en el mapa',
        //             disabled: Boolean(disabled),
        //             height: '350px'
        //         });
        //     }
        // },
        {
            key: 'estado',
            label: 'Estado',
            type: 'select',
            required: true,
            options: [
                { value: 'activo', label: 'Activo' },
                { value: 'inactivo', label: 'Inactivo' },
                { value: 'vacaciones', label: 'Vacaciones' },
                { value: 'licencia', label: 'Licencia' },
                { value: 'suspendido', label: 'Suspendido' },
            ],
            colSpan: 1,
            section: 'Información Laboral',
            hidden: true, // 🆕 OCULTO - Se maneja internamente
            defaultValue: 'activo', // 🆕 Por defecto activo al crear
        },
        // Usuario vinculado: id y enlace a su edición
        {
            key: 'user_id',
            label: 'Usuario vinculado',
            type: 'custom',
            colSpan: 3,
            section: 'Acceso al Sistema',
            visible: (data) => !!data.id && !!data.user_id,
            render: ({ value }) => createElement(UsuarioEnlace, { userId: value as Id }),
        },
        // Campos de acceso al sistema (booleano para habilitar)
        {
            key: 'puede_acceder_sistema',
            label: 'Puede acceder al sistema',
            type: 'boolean',
            colSpan: 3,
            section: 'Acceso al Sistema',
            description: 'Habilitar para crear un usuario de sistema con roles y permisos',
        },
        // ✅ NUEVO: Control de acceso
        {
            key: 'activo',
            label: 'Cuenta activa',
            type: 'boolean',
            colSpan: 1,
            section: 'Acceso al Sistema',
            description: 'Desmárcala para bloquear todo el acceso',
            visible: (data) => !!data.puede_acceder_sistema,
        },
        {
            key: 'can_access_web',
            label: 'Acceso web',
            type: 'boolean',
            colSpan: 1,
            section: 'Acceso al Sistema',
            description: 'Permitir acceso desde navegador web',
            visible: (data) => !!data.puede_acceder_sistema,
        },
        {
            key: 'can_access_mobile',
            label: 'Acceso desde la app móvil',
            type: 'boolean',
            colSpan: 1,
            section: 'Acceso al Sistema',
            description: 'Permitir acceso desde aplicación mobile',
            visible: (data) => !!data.puede_acceder_sistema,
        },
        // Componente integrado de Acceso al Sistema (roles, permisos y credenciales)
        {
            key: 'acceso_sistema_config',
            label: 'Configuración de Acceso',
            type: 'custom',
            colSpan: 3,
            fullWidth: true,
            section: 'Acceso al Sistema',
            visible: (data) => !!data.puede_acceder_sistema,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            render: ({ updateField, disabled, error, formData, extraData }: any) =>
                createElement(EmpleadoAccesoSistema, {
                    usernick: formData.usernick || '',
                    password: formData.password || '',
                    passwordConfirmation: formData.password_confirmation || '',
                    selectedRoles: formData.roles || [],
                    selectedPermissions: formData.permissions || [],
                    rolesDisponibles: extraData?.rolesDisponibles || [],
                    permisos: extraData?.permissions || {},
                    onCampo: updateField,
                    onRolesChange: (roles) => updateField('roles', roles),
                    onPermissionsChange: (permisos) => updateField('permissions', permisos),
                    isEditing: !!formData.id,
                    disabled: Boolean(disabled),
                    error,
                }),
        },
    ],

    searchableFields: [],
    searchPlaceholder: '',
};
