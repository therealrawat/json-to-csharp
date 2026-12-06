import { useMemo, useRef } from 'react';
import { highlightJson } from '../core/highlight';
import type { ParseError } from '../core/parse';

export interface JsonPaneProps {
  value: string;
  onChange: (value: string) => void;
  status: 'empty' | 'valid' | 'invalid';
  lineCount: number;
  error: ParseError | null;
  isLargeInput: boolean;
  inputSizeMb: string;
  onFormat: () => void;
  onLoadSample: () => void;
  onClear: () => void;
  isMobileHidden?: boolean;
}

const HIGHLIGHT_CHAR_LIMIT = 200_000;

export function JsonPane({
  value,
  onChange,
  status,
  lineCount,
  error,
  isLargeInput,
  inputSizeMb,
  onFormat,
  onLoadSample,
  onClear,
  isMobileHidden = false,
}: JsonPaneProps) {
  const gutterRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);

  const shouldHighlight = value.length > 0 && value.length <= HIGHLIGHT_CHAR_LIMIT;

  const tokens = useMemo(
    () => (shouldHighlight ? highlightJson(value) : []),
    [shouldHighlight, value]
  );

  const lines = useMemo(() => {
    const count = shouldHighlight ? lineCount : Math.min(lineCount, 1);
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [lineCount, shouldHighlight]);

  function handleScroll(e: React.UIEvent<HTMLTextAreaElement>) {
    const { scrollTop, scrollLeft } = e.currentTarget;
    if (gutterRef.current) {
      gutterRef.current.scrollTop = scrollTop;
    }
    if (highlightRef.current) {
      highlightRef.current.scrollTop = scrollTop;
      highlightRef.current.scrollLeft = scrollLeft;
    }
  }

  return (
    <div
      id="panel-json"
      className={`pane-column${isMobileHidden ? ' is-mobile-hidden' : ''}`}
    >
      <section className="code-pane" aria-label="JSON input">
        <div className="pane-header">
          <div className="pane-title-group">
            <span className="pane-title">JSON input</span>
            <span
              className={`pane-meta${
                status === 'valid'
                  ? ' is-valid'
                  : status === 'invalid'
                    ? ' is-invalid'
                    : ''
              }`}
            >
              <span
                className={`status-dot${
                  status === 'valid'
                    ? ' is-valid'
                    : status === 'invalid'
                      ? ' is-invalid'
                      : ' is-empty'
                }`}
                aria-hidden="true"
              />
              {status === 'valid' &&
                `Valid, ${lineCount} ${lineCount === 1 ? 'line' : 'lines'}`}
              {status === 'invalid' &&
                error &&
                `Invalid, line ${error.line}, col ${error.column}`}
              {status === 'empty' && 'Empty'}
            </span>
          </div>

          <div className="pane-actions">
            <button
              type="button"
              className="pane-btn"
              onClick={onFormat}
              disabled={status !== 'valid'}
            >
              Format
            </button>
            <button type="button" className="pane-btn" onClick={onLoadSample}>
              Load sample
            </button>
            <button
              type="button"
              className="pane-btn"
              onClick={onClear}
              disabled={value.length === 0}
            >
              Clear
            </button>
          </div>
        </div>

        <div className="pane-body">
          <div className="line-gutter" ref={gutterRef} aria-hidden="true">
            {lines.map((n) => (
              <span key={n} className="line-gutter-num">
                {n}
              </span>
            ))}
          </div>

          <div className="json-editor-wrap">
            {shouldHighlight && (
              <pre
                ref={highlightRef}
                className="json-highlight-layer"
                aria-hidden="true"
              >
                {tokens.map((tok, i) => (
                  <span key={i} className={`tok-${tok.kind}`}>
                    {tok.text}
                  </span>
                ))}
                {value.endsWith('\n') ? '\n' : ''}
              </pre>
            )}

            <textarea
              className={`json-textarea${
                !shouldHighlight && value.length > 0 ? ' is-plain-fallback' : ''
              }`}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onScroll={handleScroll}
              aria-label="JSON input"
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
            />

            {value.length === 0 && (
              <div className="json-empty-overlay">
                <span>Paste JSON here or load the sample order payload.</span>
                <button
                  type="button"
                  className="pane-btn pane-btn-primary"
                  onClick={onLoadSample}
                >
                  Load sample
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div className="pane-banner pane-banner-error" role="alert">
          <span>
            <strong>
              Syntax error at line {error.line}, column {error.column}:
            </strong>{' '}
            {error.message}
          </span>
        </div>
      )}

      {isLargeInput && (
        <div className="pane-banner pane-banner-warn" role="status">
          <span>
            <strong>Large input ({inputSizeMb} MB):</strong> Inputs above 2 MB
            may take longer to parse and highlight in the browser.
          </span>
        </div>
      )}
    </div>
  );
}
