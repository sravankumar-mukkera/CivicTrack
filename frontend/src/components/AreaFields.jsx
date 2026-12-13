import WardField from './WardField';

function AreaFields({
  idPrefix,
  locations = {},
  values,
  onFieldChange,
  disabled = false,
  required = false,
  optionalSuffix = '',
  fieldErrors = {},
}) {
  return (
    <>
      <div className="form-row-2">
        <WardField
          id={`${idPrefix}-country`}
          label={`Country${optionalSuffix}`}
          options={locations.countries || []}
          value={values.country || ''}
          onChange={(val) => onFieldChange('country', val)}
          disabled={disabled}
          required={required}
          emptyLabel="Select country"
          manualPlaceholder="Type country name"
          error={fieldErrors.country}
        />

        <WardField
          id={`${idPrefix}-state`}
          label={`State / Province${optionalSuffix}`}
          options={locations.states || []}
          value={values.state || ''}
          onChange={(val) => onFieldChange('state', val)}
          disabled={disabled}
          required={required}
          emptyLabel="Select state"
          manualPlaceholder="Type state name"
          error={fieldErrors.state}
        />
      </div>

      <div className="form-row-2">
        <WardField
          id={`${idPrefix}-city`}
          label={`City / District${optionalSuffix}`}
          options={locations.cities || []}
          value={values.city || ''}
          onChange={(val) => onFieldChange('city', val)}
          disabled={disabled}
          required={required}
          emptyLabel="Select city"
          manualPlaceholder="Type city name"
          error={fieldErrors.city}
        />

        <WardField
          id={`${idPrefix}-ward`}
          label={`Ward / Locality${optionalSuffix}`}
          options={locations.wards || []}
          value={values.ward || ''}
          onChange={(val) => onFieldChange('ward', val)}
          disabled={disabled}
          required={required}
          emptyLabel="Select ward"
          manualPlaceholder="Type ward or locality"
          error={fieldErrors.ward || fieldErrors.location}
        />
      </div>
    </>
  );
}

export default AreaFields;
