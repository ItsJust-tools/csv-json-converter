'use client';

import React from 'react';
import { convert, PRESETS, type Preset, type ToolState } from '../types';

interface SidebarProps {
  state: ToolState;
  onChange: (next: ToolState) => void;
  onApplyPreset?: (preset: Preset) => void;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);

const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: 'C', label: 'CSV → JSON mode' },
  { keys: 'J', label: 'JSON → CSV mode' },
  { keys: `${isMac ? '⌘' : 'Ctrl'}+C`, label: 'Copy output' },
  { keys: 'Esc', label: 'Clear input' },
  { keys: `${isMac ? '⌘' : 'Ctrl'}+Z`, label: 'Undo' },
  { keys: `${isMac ? '⌘' : 'Ctrl'}+Shift+Z`, label: 'Redo' },
];

export const Sidebar: React.FC<SidebarProps> = ({ state, onChange, onApplyPreset }) => {
  const result = convert(state);
  const applyPreset = (preset: Preset) => {
    onChange({ ...state, mode: preset.mode, input: preset.input });
    onApplyPreset?.(preset);
  };

  return (
    <div className="h-full space-y-6 overflow-y-auto p-4 text-sm" data-testid="csv-json-sidebar">
      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
          Sample presets
        </h3>
        <ul className="space-y-1">
          {PRESETS.map((preset) => (
            <li key={preset.label}>
              <button
                type="button"
                onClick={() => applyPreset(preset)}
                data-testid={`sidebar-preset-${preset.label.toLowerCase().replace(/\s+/g, '-')}`}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-xs text-gray-700 transition hover:bg-blue-600/10 hover:text-blue-700 dark:text-gray-200 dark:hover:text-blue-300"
              >
                <span>{preset.label}</span>
                <span className="text-gray-400 dark:text-gray-500">
                  {preset.mode === 'csvToJson' ? 'CSV → JSON' : 'JSON → CSV'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
          Current state
        </h3>
        <ul className="space-y-1 text-xs" data-testid="sidebar-summary">
          <li className="flex justify-between gap-2 text-gray-700 dark:text-gray-200">
            <span>Mode</span>
            <span>{state.mode === 'csvToJson' ? 'CSV → JSON' : 'JSON → CSV'}</span>
          </li>
          <li className="flex justify-between gap-2 text-gray-700 dark:text-gray-200">
            <span>Delimiter</span>
            <span>{state.delimiter === '\t' ? 'Tab' : `'${state.delimiter}'`}</span>
          </li>
          {state.mode === 'csvToJson' ? (
            <>
              <li className="flex justify-between gap-2 text-gray-700 dark:text-gray-200">
                <span>Header row</span>
                <span>{state.headerRow ? 'yes' : 'no'}</span>
              </li>
              <li className="flex justify-between gap-2 text-gray-700 dark:text-gray-200">
                <span>Value typing</span>
                <span>{state.numberMode === 'smart' ? 'smart' : 'text'}</span>
              </li>
            </>
          ) : null}
          <li className="flex justify-between gap-2 text-gray-700 dark:text-gray-200">
            <span>Output</span>
            <span>
              {result.error
                ? 'error'
                : result.hasOutput
                  ? `${result.rowCount} rows × ${result.columnCount} cols`
                  : '—'}
            </span>
          </li>
        </ul>
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
          How it converts
        </h3>
        <p className="text-xs text-gray-600 dark:text-gray-300">
          {state.mode === 'csvToJson'
            ? 'Each CSV row becomes a JSON object. With a header row, column names map to object keys; otherwise keys are column_1, column_2, … Quoted fields support embedded commas, quotes and line breaks. Numbers, true/false and null are detected automatically in smart mode.'
            : 'A JSON array of objects becomes CSV. The header row is the union of all object keys (in first-seen order), so rows with different keys still convert cleanly. Nested values are written as compact JSON and empty cells become null.'}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
          Keyboard shortcuts
        </h3>
        <ul className="space-y-1">
          {SHORTCUTS.map((s) => (
            <li key={s.keys} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-gray-700 dark:text-gray-200">{s.label}</span>
              <kbd className="rounded border border-gray-300 bg-gray-50 px-1.5 py-0.5 font-mono text-[11px] text-gray-600 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300">
                {s.keys}
              </kbd>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
          Letter shortcuts are ignored while you are typing in the input field.
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
          Privacy
        </h3>
        <p className="text-xs text-gray-600 dark:text-gray-300">
          Everything runs in your browser. Your data is never sent to a server — it only leaves your
          device if you explicitly copy, export or share it.
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
          Share
        </h3>
        <p className="text-xs text-gray-600 dark:text-gray-300">
          Use the share button in the toolbar to create a URL containing the current state; open it
          later to restore this conversion.
        </p>
      </section>
    </div>
  );
};
