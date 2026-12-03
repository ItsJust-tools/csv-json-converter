import type { ToolConfig } from '@itsjust/core';

const toolConfig = {
  id: 'csv-json-converter',
  name: 'CSV JSON Converter',
  description:
    'Convert between CSV and JSON entirely in your browser, with live output, automatic delimiter detection, quoted-field handling, table preview, sample presets and shareable URL state.',
  version: '1.0.0',
  exportFormats: ['json'],
  features: {
    export: true,
    autoSave: true,
    undoRedo: true,
    sidebar: true,
    statusBar: true,
    darkMode: true,
  },
  theme: {
    accent: '#2563eb',
    accentHover: '#1d4ed8',
    accentSubtle: 'rgba(37, 99, 235, 0.12)',
    brand: 'CSV JSON Converter',
    icon: '⇄',
  },
  shortcuts: [
    {
      title: 'CSV JSON Converter',
      shortcuts: [
        { keys: 'C', label: 'CSV to JSON', description: 'switch to CSV → JSON mode' },
        { keys: 'J', label: 'JSON to CSV', description: 'switch to JSON → CSV mode' },
        {
          keys: 'Ctrl+C',
          label: 'Copy output',
          description: 'copy the converted output to the clipboard',
        },
        { keys: 'Esc', label: 'Clear input', description: 'clear the input field' },
        { keys: 'Ctrl+Z', label: 'Undo', description: 'undo the last change' },
        {
          keys: 'Ctrl+Shift+Z',
          label: 'Redo',
          description: 'redo the last undone change',
        },
      ],
    },
  ],
} satisfies ToolConfig;

export default toolConfig;
