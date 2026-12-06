import type { OutputType, SerializerKind } from '../core/emit';

export interface OptionsBarProps {
  rootClassName: string;
  onRootClassNameChange: (value: string) => void;
  rootClassError: string | null;
  outputType: OutputType;
  onOutputTypeChange: (value: OutputType) => void;
  serializer: SerializerKind;
  onSerializerChange: (value: SerializerKind) => void;
  nullableReferenceTypes: boolean;
  onNullableReferenceTypesChange: (value: boolean) => void;
  requiredNonNull: boolean;
  onRequiredNonNullChange: (value: boolean) => void;
  detectGuidAndDateTime: boolean;
  onDetectGuidAndDateTimeChange: (value: boolean) => void;
  mobileOpen?: boolean;
}

export function OptionsBar({
  rootClassName,
  onRootClassNameChange,
  rootClassError,
  outputType,
  onOutputTypeChange,
  serializer,
  onSerializerChange,
  nullableReferenceTypes,
  onNullableReferenceTypesChange,
  requiredNonNull,
  onRequiredNonNullChange,
  detectGuidAndDateTime,
  onDetectGuidAndDateTimeChange,
  mobileOpen = false,
}: OptionsBarProps) {
  return (
    <section
      id="generation-options"
      className={`options-card${mobileOpen ? ' is-mobile-open' : ''}`}
      aria-label="Generation options"
    >
      <div className="options-row-top">
        <div className="option-group">
          <label className="option-label" htmlFor="root-class-input">
            Root class
          </label>
          <input
            id="root-class-input"
            type="text"
            className={`root-class-input${rootClassError ? ' is-invalid' : ''}`}
            value={rootClassName}
            onChange={(e) => onRootClassNameChange(e.target.value)}
            placeholder="OrderResponse"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={rootClassError !== null}
            aria-describedby={rootClassError ? 'root-class-error' : undefined}
          />
          {rootClassError && (
            <p id="root-class-error" className="field-error" role="alert">
              {rootClassError}
            </p>
          )}
        </div>

        <div className="option-group">
          <span className="option-label" id="output-type-label">
            Output type
          </span>
          <div
            className="segmented"
            role="group"
            aria-labelledby="output-type-label"
          >
            <button
              type="button"
              className={`segmented-btn${outputType === 'class' ? ' is-active' : ''}`}
              aria-pressed={outputType === 'class'}
              onClick={() => onOutputTypeChange('class')}
            >
              Class
            </button>
            <button
              type="button"
              className={`segmented-btn${outputType === 'record' ? ' is-active' : ''}`}
              aria-pressed={outputType === 'record'}
              onClick={() => onOutputTypeChange('record')}
            >
              Record
            </button>
          </div>
        </div>

        <div className="option-group">
          <span className="option-label" id="serializer-label">
            Serializer
          </span>
          <div
            className="segmented"
            role="group"
            aria-labelledby="serializer-label"
          >
            <button
              type="button"
              className={`segmented-btn${
                serializer === 'system-text-json' ? ' is-active' : ''
              }`}
              aria-pressed={serializer === 'system-text-json'}
              onClick={() => onSerializerChange('system-text-json')}
            >
              System.Text.Json
            </button>
            <button
              type="button"
              className={`segmented-btn${
                serializer === 'newtonsoft' ? ' is-active' : ''
              }`}
              aria-pressed={serializer === 'newtonsoft'}
              onClick={() => onSerializerChange('newtonsoft')}
            >
              Newtonsoft
            </button>
          </div>
        </div>
      </div>

      <div className="options-row-toggles">
        <label className="toggle-label">
          <input
            type="checkbox"
            className="toggle-checkbox"
            checked={nullableReferenceTypes}
            onChange={(e) => onNullableReferenceTypesChange(e.target.checked)}
          />
          <span>Nullable reference types</span>
        </label>

        <label className="toggle-label">
          <input
            type="checkbox"
            className="toggle-checkbox"
            checked={requiredNonNull}
            onChange={(e) => onRequiredNonNullChange(e.target.checked)}
          />
          <span>Mark non-null as required</span>
        </label>

        <label className="toggle-label">
          <input
            type="checkbox"
            className="toggle-checkbox"
            checked={detectGuidAndDateTime}
            onChange={(e) => onDetectGuidAndDateTimeChange(e.target.checked)}
          />
          <span>Detect Guid and DateTime</span>
        </label>
      </div>
    </section>
  );
}
