import { useState } from 'react';

const MANUAL_OPTION = '__manual__';

function WardField({
  id,
  label,
  wards = [],
  value,
  onChange,
  disabled = false,
  required = false,
  emptyLabel = 'Select your ward',
  error = '',
}) {
  const [manualMode, setManualMode] = useState(false);
  const showManualInput = manualMode || wards.length === 0;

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

      {wards.length > 0 && (
        <select
          id={id}
          value={manualMode ? MANUAL_OPTION : value}
          onChange={handleSelectChange}
          disabled={disabled}
          required={required && !manualMode}
        >
          <option value="">{emptyLabel}</option>
          {wards.map((wardName) => (
            <option key={wardName} value={wardName}>
              {wardName}
            </option>
          ))}
          <option value={MANUAL_OPTION}>Other (Type manually)</option>
        </select>
      )}

      {showManualInput && (
        <input
          id={wards.length > 0 ? `${id}-manual` : id}
          type="text"
          placeholder="Type ward name"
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
