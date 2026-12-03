import type { ConvertMode, NumberMode, ToolState } from './types';

export const MODES: { value: ConvertMode; label: string; hint: string }[] = [
  { value: 'csvToJson', label: 'CSV → JSON', hint: 'parse CSV text into a JSON array' },
  { value: 'jsonToCsv', label: 'JSON → CSV', hint: 'serialize a JSON array into CSV' },
];

export const NUMBER_MODES: { value: NumberMode; label: string; hint: string }[] = [
  { value: 'smart', label: 'Smart types', hint: 'detect numbers, booleans and null' },
  { value: 'always', label: 'Plain text', hint: 'keep every cell as a string' },
];

export function isState(value: unknown): value is ToolState {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<ToolState>;
  return (
    (v.mode === 'csvToJson' || v.mode === 'jsonToCsv') &&
    typeof v.input === 'string' &&
    typeof v.delimiter === 'string' &&
    typeof v.headerRow === 'boolean' &&
    (v.numberMode === 'smart' || v.numberMode === 'always')
  );
}
