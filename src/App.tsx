import { useEffect, useMemo, useRef, useState } from 'react';
import { CsharpPane } from './components/CsharpPane';
import { Header } from './components/Header';
import { InferencePanel } from './components/InferencePanel';
import { JsonPane } from './components/JsonPane';
import { MobileTabs, type MobileTab } from './components/MobileTabs';
import { OptionsBar } from './components/OptionsBar';
import { emit, type OutputType, type SerializerKind } from './core/emit';
import { infer } from './core/infer';
import { validateRootClassName } from './core/naming';
import { parse, type JsonValue } from './core/parse';

const SAMPLE_ORDER_JSON = `{
  "order_id": "9f1c2d7e-4a8b-4c3e-9d21-6b7a0e5f1a42",
  "created_at": "2026-12-06T14:32:10Z",
  "status": "paid",
  "total": 1849.50,
  "customer": {
    "id": 48213,
    "email": "meera@example.com",
    "phone": null
  },
  "items": [
    {
      "sku": "KB-104",
      "qty": 2,
      "price": 649.75,
      "discount": 50
    },
    {
      "sku": "MS-220",
      "qty": 1,
      "price": 550.00
    }
  ]
}`;

const DEBOUNCE_MS = 150;
const LARGE_INPUT_THRESHOLD = 2 * 1024 * 1024;

function formatJsonValue(value: JsonValue, indent = 0): string {
  const pad = '  '.repeat(indent);
  const childPad = '  '.repeat(indent + 1);

  switch (value.kind) {
    case 'null':
      return 'null';
    case 'boolean':
      return value.value ? 'true' : 'false';
    case 'number':
      return value.raw;
    case 'string':
      return JSON.stringify(value.value);
    case 'array': {
      if (value.elements.length === 0) return '[]';
      const items = value.elements.map(
        (el) => `${childPad}${formatJsonValue(el, indent + 1)}`
      );
      return `[\n${items.join(',\n')}\n${pad}]`;
    }
    case 'object': {
      if (value.properties.length === 0) return '{}';
      const props = value.properties.map(
        (prop) =>
          `${childPad}${JSON.stringify(prop.key)}: ${formatJsonValue(
            prop.value,
            indent + 1
          )}`
      );
      return `{\n${props.join(',\n')}\n${pad}}`;
    }
  }
}

function fallbackCopy(text: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } finally {
    document.body.removeChild(textarea);
  }
  return ok;
}

export function App() {
  const [jsonText, setJsonText] = useState(SAMPLE_ORDER_JSON);
  const [debouncedJsonText, setDebouncedJsonText] = useState(SAMPLE_ORDER_JSON);

  const [rootClassName, setRootClassName] = useState('OrderResponse');
  const [outputType, setOutputType] = useState<OutputType>('record');
  const [serializer, setSerializer] =
    useState<SerializerKind>('system-text-json');
  const [nullableReferenceTypes, setNullableReferenceTypes] = useState(true);
  const [requiredNonNull, setRequiredNonNull] = useState(true);
  const [detectGuidAndDateTime, setDetectGuidAndDateTime] = useState(true);

  const [activeMobileTab, setActiveMobileTab] = useState<MobileTab>('csharp');
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const lastValidTreeRef = useRef<JsonValue | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedJsonText(jsonText);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [jsonText]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const rootClassError = useMemo(
    () => validateRootClassName(rootClassName),
    [rootClassName]
  );

  const effectiveRootClass =
    rootClassError === null ? rootClassName : 'OrderResponse';

  const parsed = useMemo(() => {
    const trimmed = debouncedJsonText.trim();
    if (trimmed.length === 0) {
      return { status: 'empty' as const, tree: null, error: null };
    }
    const res = parse(debouncedJsonText);
    if (res.ok) {
      return { status: 'valid' as const, tree: res.value, error: null };
    }
    return { status: 'invalid' as const, tree: null, error: res.error };
  }, [debouncedJsonText]);

  useEffect(() => {
    if (parsed.status === 'empty') {
      lastValidTreeRef.current = null;
    } else if (parsed.status === 'valid' && parsed.tree) {
      lastValidTreeRef.current = parsed.tree;
    }
  }, [parsed]);

  const activeTree =
    parsed.status === 'valid'
      ? parsed.tree
      : parsed.status === 'invalid'
        ? lastValidTreeRef.current
        : null;

  const model = useMemo(() => {
    if (!activeTree) return null;
    return infer(activeTree, { detectGuidAndDateTime });
  }, [activeTree, detectGuidAndDateTime]);

  const csharpCode = useMemo(() => {
    if (!model) return '';
    return emit(model, {
      rootClassName: effectiveRootClass,
      outputType,
      serializer,
      nullableReferenceTypes,
      requiredNonNull,
    });
  }, [
    model,
    effectiveRootClass,
    outputType,
    serializer,
    nullableReferenceTypes,
    requiredNonNull,
  ]);

  const summaryText = useMemo(() => {
    if (!model || model.shapes.length === 0) return undefined;
    const classCount = model.shapes.length;
    const propCount = model.shapes.reduce(
      (sum, shape) => sum + shape.properties.length,
      0
    );
    return `${classCount} ${classCount === 1 ? 'class' : 'classes'} · ${propCount} ${
      propCount === 1 ? 'property' : 'properties'
    }`;
  }, [model]);

  const lineCount = useMemo(() => {
    if (jsonText.length === 0) return 0;
    return jsonText.split(/\r\n|\r|\n/).length;
  }, [jsonText]);

  const isLargeInput = jsonText.length > LARGE_INPUT_THRESHOLD;
  const inputSizeMb = (jsonText.length / (1024 * 1024)).toFixed(1);

  function handleJsonChange(next: string) {
    setJsonText(next);
    if (next.trim().length === 0) {
      setDebouncedJsonText(next);
    }
  }

  function handleFormat() {
    const res = parse(jsonText);
    if (!res.ok) return;
    const formatted = formatJsonValue(res.value);
    setJsonText(formatted);
    setDebouncedJsonText(formatted);
  }

  function handleLoadSample() {
    setJsonText(SAMPLE_ORDER_JSON);
    setDebouncedJsonText(SAMPLE_ORDER_JSON);
  }

  function handleClear() {
    lastValidTreeRef.current = null;
    setJsonText('');
    setDebouncedJsonText('');
  }

  async function handleCopy() {
    if (csharpCode.length === 0) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(csharpCode);
        setCopied(true);
        return;
      }
    } catch {
      // Fall through to selection fallback
    }
    if (fallbackCopy(csharpCode)) {
      setCopied(true);
    }
  }

  return (
    <div className="app-shell">
      <Header
        mobileOptionsOpen={mobileOptionsOpen}
        onToggleMobileOptions={() => setMobileOptionsOpen((prev) => !prev)}
      />

      <main className="app-main">
        <section className="hero">
          <h1 className="hero-title">Paste JSON. Get C# models.</h1>
          <p className="hero-subtitle">
            Nested classes, nullable fields, and Guid and DateTime detection,
            generated as you type.
          </p>
        </section>

        <MobileTabs
          activeTab={activeMobileTab}
          onTabChange={setActiveMobileTab}
        />

        {!mobileOptionsOpen && (
          <div className="mobile-option-pills" aria-label="Active options">
            <button
              type="button"
              className="mobile-option-pill"
              onClick={() => setMobileOptionsOpen(true)}
            >
              {outputType === 'record' ? 'Record' : 'Class'}
            </button>
            <button
              type="button"
              className="mobile-option-pill"
              onClick={() => setMobileOptionsOpen(true)}
            >
              {serializer === 'system-text-json'
                ? 'System.Text.Json'
                : 'Newtonsoft'}
            </button>
            <button
              type="button"
              className="mobile-option-pill"
              onClick={() => setMobileOptionsOpen(true)}
            >
              {nullableReferenceTypes ? 'Nullable on' : 'Nullable off'}
            </button>
            <button
              type="button"
              className="mobile-option-pill"
              onClick={() => setMobileOptionsOpen(true)}
            >
              {requiredNonNull ? 'Required on' : 'Required off'}
            </button>
          </div>
        )}

        <OptionsBar
          rootClassName={rootClassName}
          onRootClassNameChange={setRootClassName}
          rootClassError={rootClassError}
          outputType={outputType}
          onOutputTypeChange={setOutputType}
          serializer={serializer}
          onSerializerChange={setSerializer}
          nullableReferenceTypes={nullableReferenceTypes}
          onNullableReferenceTypesChange={setNullableReferenceTypes}
          requiredNonNull={requiredNonNull}
          onRequiredNonNullChange={setRequiredNonNull}
          detectGuidAndDateTime={detectGuidAndDateTime}
          onDetectGuidAndDateTimeChange={setDetectGuidAndDateTime}
          mobileOpen={mobileOptionsOpen}
        />

        <div className="panes-grid">
          <JsonPane
            value={jsonText}
            onChange={handleJsonChange}
            status={parsed.status}
            lineCount={lineCount}
            error={parsed.error}
            isLargeInput={isLargeInput}
            inputSizeMb={inputSizeMb}
            onFormat={handleFormat}
            onLoadSample={handleLoadSample}
            onClear={handleClear}
            isMobileHidden={activeMobileTab !== 'json'}
          />

          <CsharpPane
            code={csharpCode}
            fileName={`${effectiveRootClass}.cs`}
            hasOutput={csharpCode.length > 0}
            isStale={parsed.status === 'invalid'}
            copied={copied}
            onCopy={handleCopy}
            summaryText={summaryText}
            isMobileHidden={activeMobileTab !== 'csharp'}
          />
        </div>

        <InferencePanel
          model={model}
          rootClassName={effectiveRootClass}
          nullableReferenceTypes={nullableReferenceTypes}
        />
      </main>

      <footer className="app-footer">
        <span>No account, no storage. Close the tab and your JSON is gone.</span>
        <span>
          Output targets .NET 6 and later. <code>required</code> needs .NET 7
          or later.
        </span>
      </footer>

      <div className="mobile-copy-bar">
        <button
          type="button"
          className="mobile-copy-btn"
          onClick={handleCopy}
          disabled={csharpCode.length === 0}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          <span>{copied ? 'Copied' : 'Copy C#'}</span>
        </button>
      </div>
    </div>
  );
}
