const inputClass = 'field';
const labelClass = 'label';
// Inputs con label asociado: accesibles y fáciles de probar con React Testing Library.
export default function Campo({ id, titulo, value, onChange, type = 'text', required = false, min, step, placeholder, readOnly = false }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{titulo}{required && ' *'}</label>
      <input
        id={id}
        className={`${inputClass} ${readOnly ? 'bg-superficie-suave text-contenido-secundario' : ''}`}
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        min={min}
        step={step}
        placeholder={placeholder}
        readOnly={readOnly}
      />
    </div>
  );
}
