'use client';

import React, { useCallback, useState } from 'react';
import {
  convert,
  formatBytes,
  parseCsv,
  DELIMITERS,
  PRESETS,
  utf8ByteLength,
  type JsonValue,
  type NumberMode,
  type Preset,
  type ToolState,
} from '../types';
import { MODES, NUMBER_MODES } from '../ui-shared';

interface CanvasProps {
  state: ToolState;
  onChange?: (state: ToolState) => void;
  onApplyPreset?: (preset: Preset) => void;
}

function CopyButton({ value, testid, label }: { value: string; testid: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback(async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable; ignore
    }
  }, [value]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      data-testid={testid}
      disabled={!value}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-blue-600/40 bg-blue-600/10 px-4 text-sm font-medium text-blue-700 transition hover:bg-blue-600/20 disabled:cursor-not-allowed disabled:opacity-40 dark:text-blue-300"
      aria-label={label}
    >
      {copied ? 'Copied!' : 'Copy'}
    </button>
  );
}

const panelClass =
  'flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900';

const headerClass =
  'flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-3 dark:border-gray-700';

const labelClass = 'text-xs font-semibold tracking-wide text-gray-600 uppercase dark:text-gray-300';

const controlClass =
  'min-h-11 rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100';

const textareaClass =
  'h-full w-full resize-none bg-transparent p-4 font-mono text-sm text-gray-900 outline-none placeholder:text-gray-600 dark:text-gray-100 dark:placeholder:text-gray-300';

function PreviewTable({ state, result }: { state: ToolState; result: ReturnType<typeof convert> }) {
  if (!result.hasOutput || !result.output) return null;

  let headers: string[] = [];
  let rows: string[][] = [];
  if (state.mode === 'csvToJson') {
    const parsed = parseCsv(state.input, {
      delimiter: state.delimiter,
      allowRagged: !state.headerRow,
    });
    if (parsed.error) return null;
    if (state.headerRow) {
      headers = parsed.rows[0]?.cells ?? [];
      rows = parsed.rows.slice(1).map((r) => r.cells);
    } else {
      const maxCols = parsed.rows.reduce((m, r) => Math.max(m, r.cells.length), 0);
      headers = Array.from({ length: maxCols }, (_, i) => `column_${i + 1}`);
      rows = parsed.rows.map((r) => r.cells);
    }
  } else {
    const parsed = parseCsv(result.output, { delimiter: state.delimiter });
    const firstRow = parsed.rows[0];
    if (parsed.error || !firstRow) return null;
    headers = firstRow.cells;
    rows = parsed.rows.slice(1).map((r) => r.cells);
  }

  if (headers.length === 0) return null;

  const cell = (v: JsonValue) =>
    v === null ? <span className="text-gray-600">∅</span> : typeof v === 'boolean' ? String(v) : v;

  return (
    <section className={panelClass} aria-label="Table preview" data-testid="preview-panel">
      <header className={headerClass}>
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Table preview</h2>
        <span className={labelClass} data-testid="preview-meta">
          {rows.length} × {headers.length}
        </span>
      </header>
      <div
        className="min-h-0 flex-1 overflow-auto"
        tabIndex={0}
        aria-label="Scrollable table preview"
      >
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800">
            <tr>
              {headers.map((h, i) => (
                <th
                  key={i}
                  scope="col"
                  className="border-b border-gray-200 px-3 py-2 font-semibold text-gray-700 dark:border-gray-700 dark:text-gray-200"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 200).map((r, ri) => (
              <tr
                key={ri}
                className="odd:bg-white even:bg-gray-50/60 dark:odd:bg-gray-900 dark:even:bg-gray-800/40"
              >
                {headers.map((_, ci) => (
                  <td
                    key={ci}
                    className="border-b border-gray-100 px-3 py-1.5 text-gray-800 dark:border-gray-800 dark:text-gray-200"
                  >
                    {cell(r[ci] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 200 && (
          <p className="px-3 py-2 text-xs text-gray-600 dark:text-gray-300">
            Showing the first 200 rows of {rows.length}.
          </p>
        )}
      </div>
    </section>
  );
}

export const Canvas: React.FC<CanvasProps> = ({ state, onChange, onApplyPreset }) => {
  const result = convert(state);
  const isCsvToJson = state.mode === 'csvToJson';
  const inputBytes = utf8ByteLength(state.input);
  const outputBytes = utf8ByteLength(result.output);

  const update = (patch: Partial<ToolState>) => onChange?.({ ...state, ...patch });

  const modeTabs = (
    <div
      className="flex rounded-lg bg-gray-100 p-1 dark:bg-gray-800"
      role="tablist"
      aria-label="Mode"
    >
      {MODES.map((m) => (
        <button
          key={m.value}
          type="button"
          role="tab"
          aria-selected={state.mode === m.value}
          data-testid={`mode-tab-${m.value}`}
          onClick={() => update({ mode: m.value })}
          className={`min-h-11 rounded-md px-4 text-sm font-medium transition ${
            state.mode === m.value
              ? 'bg-white text-blue-700 shadow dark:bg-gray-900 dark:text-blue-300'
              : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );

  const delimiterSelect = (
    <div className="flex items-center gap-2">
      <label className={labelClass} htmlFor="delimiter-select">
        Delimiter
      </label>
      <select
        id="delimiter-select"
        value={state.delimiter}
        onChange={(e) => update({ delimiter: e.target.value })}
        data-testid="delimiter-select"
        className={controlClass}
        aria-label="CSV delimiter"
      >
        {DELIMITERS.map((d) => (
          <option key={d.value} value={d.value}>
            {d.label}
          </option>
        ))}
      </select>
    </div>
  );

  const headerToggle = (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
      <input
        type="checkbox"
        checked={state.headerRow}
        onChange={(e) => update({ headerRow: e.target.checked })}
        data-testid="header-row-toggle"
        className="h-8 w-8 cursor-pointer rounded accent-blue-600"
        aria-label="Treat first row as header"
      />
      <span>First row is header</span>
    </label>
  );

  const numberModeSelect = (
    <div className="flex items-center gap-2">
      <label className={labelClass} htmlFor="number-mode-select">
        Values
      </label>
      <select
        id="number-mode-select"
        value={state.numberMode}
        onChange={(e) => update({ numberMode: e.target.value as NumberMode })}
        data-testid="number-mode-select"
        className={controlClass}
        aria-label="JSON value typing"
      >
        {NUMBER_MODES.map((n) => (
          <option key={n.value} value={n.value}>
            {n.label}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div
      className="csv-json-canvas flex h-full min-h-[480px] w-full flex-col gap-4 p-4 sm:p-6"
      data-testid="csv-json-canvas"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {modeTabs}
        <div className="flex flex-wrap items-center gap-3">
          {delimiterSelect}
          {isCsvToJson ? (
            <>
              {headerToggle}
              {numberModeSelect}
            </>
          ) : null}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-2 gap-4 lg:grid-cols-2 lg:grid-rows-1">
        <section className={panelClass} aria-label="Input">
          <header className={headerClass}>
            <div>
              <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {isCsvToJson ? 'CSV input' : 'JSON input'}
              </h2>
              <span className={labelClass} data-testid="input-meta">
                {formatBytes(inputBytes)}
              </span>
            </div>
            <span className="text-sm text-gray-600 dark:text-gray-300" aria-hidden="true">
              →
            </span>
          </header>
          <div className="min-h-0 flex-1">
            <textarea
              value={state.input}
              onChange={(e) => update({ input: e.target.value })}
              data-testid="input-textarea"
              aria-label={isCsvToJson ? 'CSV input' : 'JSON input'}
              placeholder={
                isCsvToJson
                  ? 'Paste or type CSV, e.g.\nname,role\nAda,engineer'
                  : 'Paste a JSON array of objects, e.g.\n[{"name": "Ada", "role": "engineer"}]'
              }
              spellCheck={false}
              className={textareaClass}
            />
          </div>
        </section>

        <section className={panelClass} aria-label="Output">
          <header className={headerClass}>
            <div>
              <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {isCsvToJson ? 'JSON output' : 'CSV output'}
              </h2>
              <span className={labelClass} data-testid="output-meta">
                {result.hasOutput ? formatBytes(outputBytes) : '—'}
              </span>
            </div>
            <CopyButton
              value={result.output}
              testid="btn-copy-output"
              label={isCsvToJson ? 'Copy JSON output' : 'Copy CSV output'}
            />
          </header>
          <div className="relative min-h-0 flex-1">
            {result.error ? (
              <div
                className="flex h-full items-start justify-center p-4"
                role="alert"
                data-testid="error-banner"
              >
                <p className="text-sm font-medium text-red-600 dark:text-red-400">{result.error}</p>
              </div>
            ) : result.hasOutput ? (
              <output
                aria-label={isCsvToJson ? 'JSON output' : 'CSV output'}
                data-testid="output-textarea"
                className={textareaClass}
              >
                {result.output}
              </output>
            ) : (
              <div
                className="flex h-full items-center justify-center p-4"
                data-testid="output-empty"
              >
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  {isCsvToJson
                    ? 'The JSON output appears here instantly as you type.'
                    : 'The CSV output appears here instantly as you type.'}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      <PreviewTable state={state} result={result} />

      <div className="flex flex-wrap items-center gap-2" data-testid="presets">
        <span className={labelClass}>Samples</span>
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onApplyPreset?.(preset)}
            data-testid={`preset-${preset.label.toLowerCase().replace(/\s+/g, '-')}`}
            className="min-h-11 rounded-md border border-gray-300 bg-white px-3 text-xs font-medium text-gray-700 transition hover:border-blue-500 hover:text-blue-700 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:text-blue-300"
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
};
