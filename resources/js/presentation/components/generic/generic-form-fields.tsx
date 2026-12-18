// Presentation Layer: Modern Generic form fields component with responsive design
import { Input } from '@/presentation/components/ui/input';
import { Label } from '@/presentation/components/ui/label';
import { useState, useEffect } from 'react';
import SearchSelect from '@/presentation/components/ui/search-select';
import SearchMultiSelect from '@/presentation/components/ui/search-multi-select';
import ColorPickerField from '@/presentation/components/fields/color-picker-field';
import type { BaseFormData, FormField } from '@/domain/entities/generic';
import { Info, Eye, EyeOff } from 'lucide-react';

interface GenericFormFieldsProps<F extends BaseFormData> {
  data: F;
  errors: Partial<Record<keyof F, string>>;
  fields: FormField<F>[];
  onChange: (field: keyof F, value: unknown) => void;
  disabled?: boolean;
  loadOptions?: (fieldKey: string) => Promise<Array<{ value: string | number; label: string }>>;
  extraData?: Record<string, unknown>;
  columns?: 1 | 2 | 3; // Columnas de la cuadrícula; colSpan se limita a ellas
}

const COLUMNAS = { 1: 'grid-cols-1', 2: 'grid-cols-1 min-[420px]:grid-cols-2', 3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' };

// Cuántas columnas ocupa un campo, sin pasarse de las disponibles; las áreas de texto van a todo el ancho
const spanDe = (field: { type: string; colSpan?: number }, columns: 1 | 2 | 3) => {
  const n = Math.min(field.colSpan ?? (field.type === 'textarea' ? columns : 1), columns);
  if (n <= 1) return '';
  return n === columns ? 'col-span-full' : 'sm:col-span-2';
};

// Valor original de la opción elegida (texto, número o booleano): el <select> solo entrega texto
const valorDeOpcion = (options: Array<{ value: unknown }>, elegido: string) =>
  options.find((opt) => String(opt.value) === elegido)?.value ?? null;

// Incluye `false` y `0`, que también pueden ser opciones válidas
const valorComoTexto = (value: unknown) => (value === null || value === undefined ? '' : String(value));

export default function GenericFormFields<F extends BaseFormData>({
  data,
  errors,
  fields,
  onChange,
  disabled = false,
  loadOptions,
  extraData,
  columns = 2
}: GenericFormFieldsProps<F>) {
  const [dynamicOptions, setDynamicOptions] = useState<Record<string, Array<{ value: string | number; label: string }>>>({});
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({});

  // 🔍 DEBUG: Mostrar extraData cuando se renderiza
  console.log('🔍 GenericFormFields - extraData recibida:', {
    has_localidades: !!extraData?.localidades,
    has_categorias: !!extraData?.categorias,
    localidades: extraData?.localidades,
    categorias: extraData?.categorias,
  });

  // Cargar opciones dinámicas cuando sea necesario
  useEffect(() => {
    const loadDynamicOptions = async () => {
      if (!loadOptions) return;

      const newOptions: Record<string, Array<{ value: string | number; label: string }>> = {};

      for (const field of fields) {
        if ((field.type === 'select' || field.type === 'multiselect') && field.options && field.options.length === 0) {
          try {
            const options = await loadOptions(String(field.key));
            newOptions[String(field.key)] = options;
          } catch (error) {
            console.error(`Error loading options for ${String(field.key)}:`, error);
            newOptions[String(field.key)] = [];
          }
        }
      }

      setDynamicOptions(newOptions);
    };

    loadDynamicOptions();
  }, [fields, loadOptions]);

  // 🆕 Verificar si un campo es visible según condiciones
  const isFieldVisible = (field: FormField<F>): boolean => {
    if (field.hidden) return false;
    if (field.visible) return field.visible(data);
    return true;
  };

  // 🆕 Verificar si un campo está deshabilitado según condiciones
  const isFieldDisabled = (field: FormField<F>): boolean => {
    if (disabled) return true;
    if (field.disabled) return field.disabled(data);
    return false;
  };

  const renderField = (field: FormField<F>) => {
    const value = data[field.key];
    const error = errors[field.key];
    const fieldDisabled = isFieldDisabled(field);

    // Si el campo tiene un render personalizado, usarlo
    if (typeof field.render === 'function') {
      return field.render({
        value,
        onChange: (v: unknown) => onChange(field.key, v),
        setFieldValue: (v: unknown) => onChange(field.key, v), // 🆕 Alias para onChange para componentes que necesiten setFieldValue
        updateField: (fieldKey: keyof F, fieldValue: unknown) => onChange(fieldKey, fieldValue), // 🆕 Permitir actualizar otros campos
        label: field.label,
        error,
        disabled: fieldDisabled,
        field,
        formData: data, // 🆕 Pasar todo el formData para campos que lo necesiten (como MapPicker)
        extraData, // 🆕 Pasar extraData para campos como EmpleadoAccesoSistema
      });
    }

    // 🆕 Wrapper para prefix/suffix
    const withPrefixSuffix = (input: React.ReactNode) => {
      if (!field.prefix && !field.suffix) return input;

      return (
        <div className="flex items-center rounded-md border border-input bg-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          {field.prefix && (
            <span className="pl-3 pr-2 text-sm text-muted-foreground font-medium">
              {field.prefix}
            </span>
          )}
          <div className="flex-1 [&>input]:border-0 [&>input]:focus-visible:ring-0 [&>input]:focus-visible:ring-offset-0">
            {input}
          </div>
          {field.suffix && (
            <span className="pr-3 pl-2 text-sm text-muted-foreground font-medium">
              {field.suffix}
            </span>
          )}
        </div>
      );
    };

    switch (field.type) {
      case 'textarea': {
        const placeholderValue = typeof field.placeholder === 'function' ? field.placeholder(data) : field.placeholder;
        return (
          <textarea
            id={String(field.key)}
            value={value ? String(value) : ''}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(field.key, e.target.value)}
            placeholder={placeholderValue}
            disabled={fieldDisabled}
            rows={2}
            className={`flex min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-all duration-200 ${error ? 'border-2 border-red-500 focus-visible:ring-red-500 dark:border-red-500 bg-red-50 dark:bg-red-950/30' : ''}`}
          />
        );
      }

      case 'number': {
        const placeholderValue = typeof field.placeholder === 'function' ? field.placeholder(data) : field.placeholder;
        const numberInput = (
          <Input
            id={String(field.key)}
            type="number"
            value={value ? String(value) : ''}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(field.key, e.target.value === '' ? null : parseFloat(e.target.value))}
            placeholder={placeholderValue}
            disabled={fieldDisabled}
            className={`transition-all duration-200 ${error ? 'border-2 border-red-500 focus-visible:ring-red-500 dark:border-red-500 bg-red-50 dark:bg-red-950/30' : ''}`}
            min={field.validation?.min}
            max={field.validation?.max}
            step="any"
          />
        );
        return withPrefixSuffix(numberInput);
      }

      case 'boolean': {
        const ayuda = typeof field.description === 'function' ? field.description(data) : field.description;
        return (
          <label
            htmlFor={String(field.key)}
            title={ayuda}
            className={`flex min-h-9 items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
              value
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'border-input text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
            } ${fieldDisabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
          >
            <input
              type="checkbox"
              id={String(field.key)}
              checked={Boolean(value)}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(field.key, e.target.checked)}
              disabled={fieldDisabled}
              className="h-4 w-4 shrink-0 accent-emerald-600"
            />
            {field.label}
          </label>
        );
      }

      case 'date':
        return (
          <Input
            id={String(field.key)}
            type="date"
            value={value ? String(value) : ''}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(field.key, e.target.value)}
            disabled={fieldDisabled}
            className={`transition-all duration-200 ${error ? 'border-2 border-red-500 focus-visible:ring-red-500 dark:border-red-500 bg-red-50 dark:bg-red-950/30' : ''}`}
          />
        );

      case 'select': {
        const fieldKey = String(field.key);
        const options = dynamicOptions[fieldKey] || field.options || [];
        const hasDynamicOptions = dynamicOptions[fieldKey] && dynamicOptions[fieldKey].length > 0;

        // Use SearchSelect if field has extraDataKey (for dynamic data like localidades)
        if (field.extraDataKey && extraData?.[field.extraDataKey]) {
          const rawExtraData = extraData[field.extraDataKey] as Array<any>;

          // Check if data is already in the correct format (has 'value' and 'label')
          const isAlreadyFormatted = rawExtraData.length > 0 &&
            'value' in rawExtraData[0] &&
            'label' in rawExtraData[0];

          const searchSelectOptions = isAlreadyFormatted
            ? rawExtraData.map(opt => ({
                value: opt.value,
                label: opt.label
              }))
            : rawExtraData.map(opt => ({
                value: opt.id,
                label: opt.codigo ? `${opt.nombre} (${opt.codigo})` : opt.nombre
              }));

          return (
            <SearchSelect
              id={fieldKey}
              placeholder={field.placeholder || 'Seleccionar...'}
              value={value ? String(value) : ''}
              options={searchSelectOptions}
              onChange={(val) => onChange(field.key, val === '' ? null : Number(val))}
              disabled={fieldDisabled}
              required={field.required}
              error={error}
              allowClear={!field.required}
            />
          );
        }

        // ✅ Use SearchSelect for dynamic options loaded via loadOptions
        if (hasDynamicOptions && options.length > 0) {
          console.log(`🔍 Renderizando SearchSelect para ${fieldKey} con opciones dinámicas:`, options);
          return (
            <SearchSelect
              id={fieldKey}
              placeholder={field.placeholder || 'Seleccionar...'}
              value={valorComoTexto(value)}
              options={options.map(opt => ({
                value: String(opt.value),
                label: opt.label
              }))}
              onChange={(val) => onChange(field.key, valorDeOpcion(options, String(val)))}
              disabled={fieldDisabled}
              required={field.required}
              error={error}
              allowClear={!field.required}
            />
          );
        }

        // Use regular select for static options
        return (
          <select
            id={fieldKey}
            value={valorComoTexto(value)}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onChange(field.key, valorDeOpcion(options, e.target.value))}
            disabled={fieldDisabled}
            className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-all duration-200 ${error ? 'border-2 border-red-500 focus-visible:ring-red-500 dark:border-red-500 bg-red-50 dark:bg-red-950/30' : ''}`}
          >
            {/* Si el campo ya ofrece una opción vacía (ej: "Sin ubicación definida"), no se repite */}
            {!options.some((option) => option.value === '') && <option value="">Seleccionar...</option>}
            {options.map((option) => (
              <option key={String(option.value)} value={String(option.value)}>
                {option.label}
              </option>
            ))}
          </select>
        );
      }

      case 'multiselect': {
        const fieldKey = String(field.key);
        const options = dynamicOptions[fieldKey] || field.options || [];

        // Ensure value is always an array for multiselect
        const multiValue = Array.isArray(value) ? value : (value ? [value] : []);

        return (
          <SearchMultiSelect
            id={fieldKey}
            placeholder={field.placeholder || 'Seleccionar opciones...'}
            value={multiValue}
            options={options.map(opt => ({
              value: String(opt.value),
              label: opt.label,
              description: (opt as any).description
            }))}
            onChange={(values) => onChange(field.key, values)}
            disabled={fieldDisabled}
            required={field.required}
            error={error}
            allowClear={!field.required}
            maxSelections={field.maxSelections}
          />
        );
      }

      case 'file':
        {
          const fileValue = value as File | string | null | undefined;
          const previewValue = (data as any)[`${String(field.key)}_preview`];
          const fieldKey = String(field.key);

          // Determinar accept attribute basado en el nombre del campo o configuración
          let acceptAttribute = (field as any).accept || 'image/*';
          if (fieldKey.includes('fav') || fieldKey.includes('favicon')) {
            acceptAttribute = 'image/*,.ico,image/x-icon,image/svg+xml';
          }

          let previewSrc: string | null = null;

          if (fileValue instanceof File) {
            previewSrc = URL.createObjectURL(fileValue);
          } else if (previewValue && typeof previewValue === 'string' && previewValue.length > 0) {
            previewSrc = previewValue.startsWith('http') || previewValue.startsWith('data:') ? previewValue : previewValue.startsWith('/storage/') ? previewValue : `/storage/${previewValue}`;
          } else if (typeof fileValue === 'string' && fileValue.length > 0) {
            previewSrc = fileValue.startsWith('http') || fileValue.startsWith('data:') ? fileValue : `/storage/${fileValue}`;
          }

          return (
            <div className="rounded-lg border-2 border-dashed border-gray-300 dark:border-neutral-700 p-3 bg-gray-50/60 dark:bg-neutral-900/40 transition-all duration-200 hover:border-primary/50">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <label htmlFor={fieldKey} className="flex-1 w-full">
                  <input
                    id={fieldKey}
                    type="file"
                    accept={acceptAttribute}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(field.key, e.target.files && e.target.files[0] ? e.target.files[0] : null)}
                    disabled={fieldDisabled}
                    className={`block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${error ? 'border-red-500' : ''}`}
                  />
                </label>
                {fileValue && (
                  <button
                    type="button"
                    onClick={() => onChange(field.key, null)}
                    disabled={fieldDisabled}
                    className="text-sm px-4 py-2 rounded-lg border border-gray-300 dark:border-neutral-700 hover:bg-red-50 hover:border-red-300 hover:text-red-600 dark:hover:bg-red-950/20 transition-all duration-200 whitespace-nowrap"
                  >
                    Quitar archivo
                  </button>
                )}
              </div>

              {previewSrc && (
                <div className="mt-3 flex items-center gap-3 p-2 bg-white dark:bg-neutral-800 rounded-lg border border-gray-200 dark:border-neutral-700">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md ring-2 ring-gray-200 dark:ring-neutral-700 bg-white dark:bg-neutral-800">
                    <img src={previewSrc} alt="Vista previa" className="h-full w-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                      {fileValue instanceof File ? fileValue.name : 'Archivo actual'}
                    </p>
                    {fileValue instanceof File && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {(fileValue.size / 1024).toFixed(2)} KB
                      </p>
                    )}
                  </div>
                </div>
              )}

              {!previewSrc && !field.description && (
                <p className="mt-3 text-xs text-center text-muted-foreground">
                  📁 {fieldKey.includes('fav') ? 'Formatos: ICO, PNG, SVG • Tamaño máx: 2MB' : 'Formatos: JPG, PNG, GIF • Tamaño máx: 5MB'}
                </p>
              )}
            </div>
          );
        }

      case 'password': {
        const placeholderValue = typeof field.placeholder === 'function' ? field.placeholder(data) : field.placeholder;
        const fieldKey = String(field.key);
        const isPasswordVisible = showPassword[fieldKey] || false;

        const passwordInput = (
          <div className="relative">
            <Input
              id={fieldKey}
              type={isPasswordVisible ? 'text' : 'password'}
              value={value ? String(value) : ''}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(field.key, e.target.value)}
              placeholder={placeholderValue}
              disabled={fieldDisabled}
              autoComplete="new-password"
              className={`pr-10 transition-all duration-200 ${error ? 'border-2 border-red-500 focus-visible:ring-red-500 dark:border-red-500 bg-red-50 dark:bg-red-950/30' : ''}`}
              minLength={field.validation?.minLength}
              maxLength={field.validation?.maxLength}
            />
            <button
              type="button"
              onClick={() => setShowPassword(prev => ({ ...prev, [fieldKey]: !prev[fieldKey] }))}
              disabled={fieldDisabled}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground disabled:opacity-50 transition-colors"
              tabIndex={-1}
            >
              {isPasswordVisible ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        );
        return withPrefixSuffix(passwordInput);
      }

      case 'color': {
        const placeholderValue = typeof field.placeholder === 'function' ? field.placeholder(data) : field.placeholder || '#6366F1';
        return (
          <ColorPickerField
            id={String(field.key)}
            value={value ? String(value) : ''}
            onChange={(val) => onChange(field.key, val)}
            placeholder={placeholderValue}
            disabled={fieldDisabled}
            error={error}
          />
        );
      }

      case 'email': {
        const placeholderValue = typeof field.placeholder === 'function' ? field.placeholder(data) : field.placeholder;
        const emailInput = (
          <input
            id={String(field.key)}
            type="email"
            value={value ? String(value) : ''}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(field.key, e.target.value)}
            placeholder={placeholderValue}
            disabled={fieldDisabled}
            autoComplete="off"
            spellCheck={false}
            data-form-type="other"
            data-lpignore="true"
            className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-all duration-200 ${error ? 'border-2 border-red-500 focus-visible:ring-red-500 dark:border-red-500 bg-red-50 dark:bg-red-950/30' : ''}`}
            minLength={field.validation?.minLength}
            maxLength={field.validation?.maxLength}
          />
        );
        return withPrefixSuffix(emailInput);
      }

      default: { // text
        const placeholderValue = typeof field.placeholder === 'function' ? field.placeholder(data) : field.placeholder;
        const textInput = (
          <Input
            id={String(field.key)}
            value={value ? String(value) : ''}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(field.key, e.target.value)}
            placeholder={placeholderValue}
            disabled={fieldDisabled}
            className={`transition-all duration-200 ${error ? 'border-2 border-red-500 focus-visible:ring-red-500 dark:border-red-500 bg-red-50 dark:bg-red-950/30' : ''}`}
            minLength={field.validation?.minLength}
            maxLength={field.validation?.maxLength}
          />
        );
        return withPrefixSuffix(textInput);
      }
    }
  };

  // 🆕 Renderizar un campo completo con label, descripción y error
  const renderFieldBlock = (field: FormField<F>) => {
    if (!isFieldVisible(field)) return null;

    const error = errors[field.key];

    // Evaluar descripción si es función, sino usar como string
    const descriptionValue = typeof field.description === 'function'
      ? field.description(data)
      : field.description;

    const aviso = field.aviso?.(data);

    // Evaluar required si es función, sino usar como booleano
    const isRequired = typeof field.required === 'function'
      ? field.required(data)
      : field.required;

    return (
      <div
        className={`w-full space-y-1 animate-in fade-in slide-in-from-bottom-2 duration-300`}
      >
        {(!field.render && field.type !== 'boolean') && (
          <div className="flex items-center justify-between">
            <Label
              htmlFor={String(field.key)}
              className="text-xs text-slate-600 dark:text-slate-300 font-medium flex items-center gap-2"
            >
              {field.icon && <span className={field.icon}></span>}
              {field.label}
              {isRequired && <span className="text-red-500">*</span>}
            </Label>
            {descriptionValue && (
              <div className="group relative">
                <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                <div className="absolute right-0 top-6 z-10 hidden group-hover:block w-64 p-2 text-xs bg-gray-900 dark:bg-neutral-100 text-white dark:text-gray-900 rounded-lg shadow-lg">
                  {descriptionValue}
                </div>
              </div>
            )}
          </div>
        )}

        {renderField(field)}

        {aviso && (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
            {aviso}
          </p>
        )}

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400 animate-in fade-in slide-in-from-top-1 duration-200 flex items-center gap-1">
            <span className="text-base">⚠️</span>
            {error}
          </p>
        )}

        {/* {!error && descriptionValue && field.type !== 'boolean' && (
          <p className="text-xs text-muted-foreground">
            {descriptionValue}
          </p>
        )} */}
      </div>
    );
  };

  // 🆕 Agrupar campos por sección (solo campos visibles)
  const groupedFields = fields.reduce((acc, field) => {
    // Solo agrupar campos que sean visibles
    if (!isFieldVisible(field)) return acc;

    const section = field.section || 'default';
    if (!acc[section]) acc[section] = [];
    acc[section].push(field);
    return acc;
  }, {} as Record<string, FormField<F>[]>);

  // 🆕 Renderizar secciones
  const sections = Object.keys(groupedFields);
  const hasMultipleSections = sections.length > 1;

  return (
    <div className="space-y-3">
      {sections.map((sectionKey) => {
        const sectionFields = groupedFields[sectionKey];

        // 🆕 Separar campos normales de campos de ancho completo
        const normalFields = sectionFields.filter(field => !field.fullWidth);
        const fullWidthFields = sectionFields.filter(field => field.fullWidth);

        return (
          <div key={sectionKey} className="space-y-3">
            {hasMultipleSections && sectionKey !== 'default' && (
              <div className="border-b border-gray-200 dark:border-neutral-800 pb-2">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {sectionKey}
                </h3>
              </div>
            )}

            {/* Campos normales en grid */}
            {normalFields.length > 0 && (
              <div className={`grid gap-x-3 gap-y-2.5 ${COLUMNAS[columns]}`}>
                {normalFields.map((field) => (
                  <div
                    key={String(field.key)}
                    className={`min-w-0 ${spanDe(field, columns)} ${field.type === 'boolean' ? 'self-end' : ''}`}
                  >
                    {renderFieldBlock(field)}
                  </div>
                ))}
              </div>
            )}

            {/* Campos de ancho completo */}
            {fullWidthFields.length > 0 && (
              <div className="space-y-3">
                {fullWidthFields.map((field) => (
                  <div key={String(field.key)}>
                    {renderFieldBlock(field)}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
