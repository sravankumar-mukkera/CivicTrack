import { useState } from 'react';

const MANUAL_OPTION = '__manual__';

function WardField({
  id,
  label,
  wards,
  options,
  value,
  onChange,
  disabled = false,
  required = false,
  emptyLabel = 'Select option',
  manualPlaceholder = 'Type name',
  error = '',
}) {
  const list = options ?? wards ?? [];
  const [manualMode, setManualMode] = useState(false);

  const isCustomValue =
    Boolean(value) &&
    list.length > 0 &&
    !list.some((item) => item.toLowerCase() === value.toLowerCase());

  const activeManual = manualMode || isCustomValue;
  const showManualInput = activeManual || list.length === 0;

  const matchedOption = list.find(
    (item) => item.toLowerCase() === (value || '').toLowerCase()
  );

  const handleSelectChange = (event) => {
    const selected = event.target.value;
    if (selected === MANUAL_OPTION) {
      setManualMode(true);
      onChange('');
    } else {
      setManualMode(false);
      onChange(selected);
    }
  };

  return (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>

      {list.length > 0 && (
        <select
          id={id}
          value={activeManual ? MANUAL_OPTION : matchedOption || ''}
          onChange={handleSelectChange}
          disabled={disabled}
          required={required && !activeManual}
        >
          <option value="">{emptyLabel}</option>
          {list.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
          <option value={MANUAL_OPTION}>Other (Type manually)</option>
        </select>
      )}

      {showManualInput && (
        <input
          id={list.length > 0 ? `${id}-manual` : id}
          type="text"
          placeholder={manualPlaceholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          required={required}
        />
      )}

      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export default WardField;
