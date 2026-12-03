'use client';

import React from 'react';
import { convert, detectDelimiter, type ToolState } from '../types';

interface ToolbarProps {
  state: ToolState;
  onChange: (next: ToolState) => void;
  onClear: () => void;
  onCopy?: () => void;
}

const actionButtonClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-4 text-sm font-medium transition';

export const Toolbar: React.FC<ToolbarProps> = ({ state, onChange, onClear, onCopy }) => {
  const result = convert(state);
  const suggestion =
    state.mode === 'csvToJson' && state.input.trim() !== '' ? detectDelimiter(state.input) : null;

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label="CSV JSON tool actions"
      data-testid="csv-json-toolbar"
    >
      <button
        type="button"
        onClick={onClear}
        disabled={!state.input}
        data-testid="btn-clear"
        className={`${actionButtonClass} border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700`}
        aria-label="Clear input"
      >
        Clear
      </button>
      {suggestion && suggestion !== state.delimiter ? (
        <button
          type="button"
          onClick={() => onChange({ ...state, delimiter: suggestion })}
          data-testid="btn-apply-delimiter"
          className={`${actionButtonClass} border border-blue-600/40 bg-blue-600/10 text-blue-700 hover:bg-blue-600/20 dark:text-blue-300`}
          aria-label={`Use suggested delimiter: ${suggestion === '\t' ? 'tab' : suggestion}`}
        >
          Detected: {suggestion === '\t' ? 'Tab' : `'${suggestion}'`}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onCopy}
        disabled={!result.hasOutput || Boolean(result.error)}
        data-testid="btn-copy"
        className={`${actionButtonClass} border border-blue-600/40 bg-blue-600/10 text-blue-700 hover:bg-blue-600/20 disabled:cursor-not-allowed disabled:opacity-40 dark:text-blue-300`}
        aria-label="Copy output to clipboard"
      >
        Copy output
      </button>
    </div>
  );
};
