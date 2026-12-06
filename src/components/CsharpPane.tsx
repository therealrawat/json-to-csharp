import { useMemo, useRef } from 'react';
import { highlightCSharp } from '../core/highlight';

export interface CsharpPaneProps {
  code: string;
  fileName: string;
  hasOutput: boolean;
  isStale: boolean;
  copied: boolean;
  onCopy: () => void;
  summaryText?: string;
  isMobileHidden?: boolean;
}

export function CsharpPane({
  code,
  fileName,
  hasOutput,
  isStale,
  copied,
  onCopy,
  summaryText,
  isMobileHidden = false,
}: CsharpPaneProps) {
  const gutterRef = useRef<HTMLDivElement>(null);

  const tokens = useMemo(
    () => (hasOutput ? highlightCSharp(code) : []),
    [code, hasOutput]
  );

  const lineCount = useMemo(() => {
    if (!hasOutput || code.length === 0) return 0;
    return code.split('\n').length;
  }, [code, hasOutput]);

  function handleScroll(e: React.UIEvent<HTMLPreElement>) {
    if (gutterRef.current) {
      gutterRef.current.scrollTop = e.currentTarget.scrollTop;
    }
  }

  function handleDownload() {
    if (!hasOutput) return;
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div
      id="panel-csharp"
      className={`pane-column${isMobileHidden ? ' is-mobile-hidden' : ''}`}
    >
      <section className="code-pane" aria-label="C# output">
        <div className="pane-header">
          <div className="pane-title-group">
            <span className="pane-title desktop-only-inline">C# output</span>
            <span className="pane-meta csharp-filename">
              {fileName}
              {isStale && hasOutput ? ' (last valid)' : ''}
            </span>
            {summaryText && (
              <span className="pane-meta mobile-only-inline">{summaryText}</span>
            )}
          </div>

          <div className="pane-actions">
            <button
              type="button"
              className="pane-btn"
              onClick={handleDownload}
              disabled={!hasOutput}
              aria-label={`Download ${fileName}`}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span className="download-label">Download .cs</span>
            </button>

            <button
              type="button"
              className="pane-btn pane-btn-primary desktop-copy-btn"
              onClick={onCopy}
              disabled={!hasOutput}
            >
              <svg
                width="13"
                height="13"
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
              <span>{copied ? 'Copied' : 'Copy code'}</span>
            </button>
          </div>
        </div>

        <div className="pane-body">
          {hasOutput ? (
            <>
              <div className="line-gutter" ref={gutterRef} aria-hidden="true">
                {Array.from({ length: lineCount }, (_, i) => (
                  <span key={i + 1} className="line-gutter-num">
                    {i + 1}
                  </span>
                ))}
              </div>
              <pre
                className="csharp-scroll"
                onScroll={handleScroll}
                tabIndex={0}
                aria-label="Generated C# code"
              >
                <code>
                  {tokens.map((tok, i) => (
                    <span key={i} className={`tok-${tok.kind}`}>
                      {tok.text}
                    </span>
                  ))}
                </code>
              </pre>
            </>
          ) : (
            <div className="csharp-empty">
              Paste valid JSON on the left to generate C# models.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
