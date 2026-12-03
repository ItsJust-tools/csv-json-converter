export type ConvertMode = 'csvToJson' | 'jsonToCsv';

export type NumberMode = 'smart' | 'always';

/** Delimiter presets for CSV output. */
export const DELIMITERS: { value: string; label: string }[] = [
  { value: ',', label: 'Comma (,)' },
  { value: ';', label: 'Semicolon (;)' },
  { value: '\t', label: 'Tab' },
  { value: '|', label: 'Pipe (|)' },
];

export interface ToolState {
  /** Active direction of the conversion. */
  mode: ConvertMode;
  /** Raw CSV text input (csvToJson mode) or JSON text input (jsonToCsv mode). */
  input: string;
  /** Field delimiter used for CSV parsing (csvToJson) and output (jsonToCsv). */
  delimiter: string;
  /** Treat the first CSV row as a header that maps to object keys. */
  headerRow: boolean;
  /** Keep values as strings, or convert numbers/booleans where possible. */
  numberMode: NumberMode;
}

export const DEFAULT_STATE: ToolState = {
  mode: 'csvToJson',
  input: '',
  delimiter: ',',
  headerRow: true,
  numberMode: 'smart',
};

/** Maximum accepted input length (kept in URL/shareable state). */
export const MAX_INPUT_LENGTH = 200_000;

export type JsonValue = string | number | boolean | null;

export interface ParsedRow {
  cells: string[];
  /** 1-based line number where the row starts, for precise error messages. */
  line: number;
}

export interface ParseCsvOptions {
  delimiter: string;
  /** Accept a different number of columns per row (ragged rows allowed). */
  allowRagged?: boolean;
}

export interface CsvParseResult {
  rows: ParsedRow[];
  error: string | null;
  /** Number of rows skipped because they were empty. */
  skippedBlank: number;
}

const QUOTE = '"';

/**
 * Parse CSV text into rows of cells with full RFC-4180 style quoting support:
 * double quotes, escaped quotes (`""`), embedded commas/newlines in quoted
 * fields, CRLF and CR line endings, and a trailing newline.
 */
export function parseCsv(input: string, options: ParseCsvOptions): CsvParseResult {
  const { delimiter } = options;
  const allowRagged = options.allowRagged ?? false;
  const rows: ParsedRow[] = [];
  let skippedBlank = 0;
  let error: string | null = null;

  if (!input.trim()) {
    return { rows, error: null, skippedBlank };
  }

  let cell = '';
  let row: string[] = [];
  let inQuotes = false;
  let line = 1;

  const pushCell = () => {
    row.push(cell);
    cell = '';
  };
  const pushRow = () => {
    pushCell();
    const isBlank = row.length === 1 && (row[0]?.trim() ?? '') === '';
    if (isBlank) {
      skippedBlank += 1;
    } else {
      rows.push({ cells: row, line });
    }
    row = [];
  };

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === QUOTE) {
        if (input[i + 1] === QUOTE) {
          cell += QUOTE;
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
        if (ch === '\n') line += 1;
      }
      continue;
    }

    if (ch === QUOTE) {
      // A quote outside a field must start a quoted field at the field start.
      if (cell !== '') {
        error = `Line ${line}: a quote character is not allowed in the middle of an unquoted field`;
        break;
      }
      inQuotes = true;
      continue;
    }

    if (ch === delimiter) {
      pushCell();
      continue;
    }

    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i += 1;
      pushRow();
      line += 1;
      continue;
    }

    cell += ch;
  }

  // Flush the final cell/row if input does not end with a newline.
  if (cell !== '' || row.length > 0 || inQuotes) {
    pushRow();
  }
  if (inQuotes) {
    error = `Unclosed quote: the quoted field starting earlier was never closed`;
  }

  if (error) return { rows: [], error, skippedBlank };

  if (!allowRagged) {
    const expected = rows[0]?.cells.length ?? 0;
    for (const r of rows) {
      if (r.cells.length !== expected) {
        return {
          rows: [],
          error: `Line ${r.line}: expected ${expected} column${expected === 1 ? '' : 's'} but found ${r.cells.length} — check the delimiter setting`,
          skippedBlank,
        };
      }
    }
  }

  return { rows, error: null, skippedBlank };
}

/**
 * Detect the most likely CSV delimiter from the first few non-blank lines.
 * A candidate that appears on every line with an identical (non-zero) count
 * wins, which rules out e.g. commas inside quoted values.
 */
export function detectDelimiter(input: string): string | null {
  const lines = input
    .split(/\r\n|\n|\r/)
    .filter((l) => l.trim() !== '')
    .slice(0, 5);
  if (lines.length === 0) return null;

  let best: string | null = null;
  let bestScore = -1;
  for (const del of DELIMITERS.map((d) => d.value)) {
    const perLine: number[] = [];
    let total = 0;
    let present = 0;
    for (const line of lines) {
      let count = 0;
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === QUOTE) {
          inQuotes = !inQuotes;
          continue;
        }
        if (!inQuotes && ch === del) count += 1;
      }
      perLine.push(count);
      total += count;
      if (count > 0) present += 1;
    }
    if (total === 0) continue;
    const allEqual = perLine.every((c) => c === perLine[0] && c > 0);
    const score = total * 2 + present * 10 + (allEqual ? 10 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = del;
    }
  }
  return best;
}

/**
 * Coerce a CSV cell to a JSON value.
 * - 'smart': numbers (including negatives, decimals, exponents) and
 *   `true`/`false`/`null` (case-insensitive) become their JSON types;
 *   empty strings become null.
 * - 'always': every cell stays a string.
 */
export function coerceCell(raw: string, mode: NumberMode): JsonValue {
  if (mode === 'always') return raw;
  if (raw === '') return null;
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (trimmed === 'null' || trimmed === 'NULL' || trimmed === 'None') return null;
  if (/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  return raw;
}

export interface CsvToJsonOptions {
  delimiter: string;
  headerRow: boolean;
  numberMode: NumberMode;
}

export interface CsvToJsonResult {
  /** Converted JSON array of objects. */
  data: Record<string, JsonValue>[];
  /** Pretty-printed JSON output text. */
  json: string;
  error: string | null;
  rowCount: number;
  columnCount: number;
  skippedBlank: number;
}

/** Convert parsed CSV text into a JSON array of objects. */
export function csvToJson(input: string, options: CsvToJsonOptions): CsvToJsonResult {
  const parsed = parseCsv(input, {
    delimiter: options.delimiter,
    allowRagged: !options.headerRow,
  });
  const empty = {
    data: [] as Record<string, JsonValue>[],
    json: '[]',
    error: null,
    rowCount: 0,
    columnCount: 0,
    skippedBlank: parsed.skippedBlank,
  };
  if (parsed.error) return { ...empty, error: parsed.error };
  if (parsed.rows.length === 0) return empty;

  let header: string[];
  let body: ParsedRow[];
  if (options.headerRow) {
    const firstRow = parsed.rows[0];
    if (!firstRow) return { ...empty, rowCount: 0, columnCount: 0 };
    header = firstRow.cells;
    body = parsed.rows.slice(1);
    // Duplicate headers are kept distinct so no data is silently dropped.
    const seen = new Map<string, number>();
    header = header.map((h, i) => {
      const key = h.trim() === '' ? `column_${i + 1}` : h;
      const n = seen.get(key) ?? 0;
      seen.set(key, n + 1);
      return n === 0 ? key : `${key} (${n + 1})`;
    });
  } else {
    const maxCols = Math.max(...parsed.rows.map((r) => r.cells.length));
    header = Array.from({ length: maxCols }, (_, i) => `column_${i + 1}`);
    body = parsed.rows;
  }

  const data = body.map((r) => {
    const obj: Record<string, JsonValue> = {};
    header.forEach((key, i) => {
      const raw = r.cells[i] ?? '';
      obj[key] = coerceCell(raw, options.numberMode);
    });
    return obj;
  });

  return {
    data,
    json: JSON.stringify(data, null, 2),
    error: null,
    rowCount: data.length,
    columnCount: header.length,
    skippedBlank: parsed.skippedBlank,
  };
}

/** Escape a single CSV cell for the given delimiter. */
export function escapeCsvCell(value: JsonValue, delimiter: string): string {
  const s = csvCellText(value);
  if (s.includes(QUOTE) || s.includes(delimiter) || s.includes('\n') || s.includes('\r')) {
    return QUOTE + s.replace(/"/g, '""') + QUOTE;
  }
  return s;
}

/** Render a JSON value as CSV cell text; nested objects/arrays become JSON. */
export function csvCellText(value: JsonValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export interface JsonToCsvOptions {
  delimiter: string;
}

export interface JsonToCsvResult {
  /** Serialized CSV text with a trailing newline (empty string for empty input). */
  csv: string;
  error: string | null;
  rowCount: number;
  columnCount: number;
}

function collectHeaders(rows: Record<string, JsonValue>[]): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        ordered.push(key);
      }
    }
  }
  return ordered;
}

/**
 * Convert a JSON array of objects to CSV text.
 * Accepts only arrays of flat objects (nested values are JSON-encoded).
 * The header row is the union of all keys, in first-seen order.
 */
export function jsonToCsv(input: string, options: JsonToCsvOptions): JsonToCsvResult {
  const empty = { csv: '', error: null, rowCount: 0, columnCount: 0 };
  if (!input.trim()) return empty;

  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch (e) {
    return { ...empty, error: `Invalid JSON: ${e instanceof Error ? e.message : 'parse error'}` };
  }

  if (!Array.isArray(parsed)) {
    return { ...empty, error: 'Expected a JSON array of objects at the top level' };
  }
  if (parsed.length === 0) return { ...empty, error: null, rowCount: 0, columnCount: 0 };

  const rows: Record<string, JsonValue>[] = [];
  for (let i = 0; i < parsed.length; i += 1) {
    const item = parsed[i];
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      return {
        ...empty,
        error: `Item at index ${i} is not a plain object — expected an array of objects`,
      };
    }
    rows.push(item as Record<string, JsonValue>);
  }

  const headers = collectHeaders(rows);
  if (headers.length === 0) {
    return { ...empty, error: null, rowCount: rows.length, columnCount: 0 };
  }

  const lines: string[] = [
    headers.map((h) => escapeCsvCell(h, options.delimiter)).join(options.delimiter),
  ];
  for (const row of rows) {
    lines.push(
      headers.map((h) => escapeCsvCell(row[h] ?? '', options.delimiter)).join(options.delimiter)
    );
  }

  return {
    csv: lines.join('\n') + '\n',
    error: null,
    rowCount: rows.length,
    columnCount: headers.length,
  };
}

export interface ConversionResult {
  /** Output text for the current input, empty string when there is nothing. */
  output: string;
  /** Validation/decoding error message, or null when the output is valid. */
  error: string | null;
  /** Whether an output is shown (non-empty input, no fatal error). */
  hasOutput: boolean;
  /** Number of rows in the result. */
  rowCount: number;
  /** Number of columns/keys in the result. */
  columnCount: number;
  /** Blank CSV lines skipped during parsing. */
  skippedBlank: number;
}

/** Run the live conversion for the given state (pure, no DOM side effects). */
export function convert(state: ToolState): ConversionResult {
  const text = state.input;
  if (!text.trim()) {
    return {
      output: '',
      error: null,
      hasOutput: false,
      rowCount: 0,
      columnCount: 0,
      skippedBlank: 0,
    };
  }
  if (text.length > MAX_INPUT_LENGTH) {
    return {
      output: '',
      error: `Input exceeds the ${MAX_INPUT_LENGTH.toLocaleString('en-US')} character limit`,
      hasOutput: false,
      rowCount: 0,
      columnCount: 0,
      skippedBlank: 0,
    };
  }
  if (state.mode === 'csvToJson') {
    const result = csvToJson(text, {
      delimiter: state.delimiter,
      headerRow: state.headerRow,
      numberMode: state.numberMode,
    });
    if (result.error) {
      return {
        output: '',
        error: result.error,
        hasOutput: false,
        rowCount: 0,
        columnCount: 0,
        skippedBlank: result.skippedBlank,
      };
    }
    if (result.rowCount === 0) {
      return {
        output: '[]',
        error: null,
        hasOutput: false,
        rowCount: 0,
        columnCount: 0,
        skippedBlank: result.skippedBlank,
      };
    }
    return {
      output: result.json,
      error: null,
      hasOutput: true,
      rowCount: result.rowCount,
      columnCount: result.columnCount,
      skippedBlank: result.skippedBlank,
    };
  }
  const result = jsonToCsv(text, { delimiter: state.delimiter });
  if (result.error) {
    return {
      output: '',
      error: result.error,
      hasOutput: false,
      rowCount: 0,
      columnCount: 0,
      skippedBlank: 0,
    };
  }
  return {
    output: result.csv,
    error: null,
    hasOutput: result.rowCount > 0,
    rowCount: result.rowCount,
    columnCount: result.columnCount,
    skippedBlank: 0,
  };
}

/** Short one-line summary for the status bar. */
export function summaryText(state: ToolState): string {
  const result = convert(state);
  if (result.error) return result.error;
  if (!result.hasOutput)
    return state.mode === 'csvToJson' ? 'Paste CSV to convert' : 'Paste JSON to convert';
  const noun = state.mode === 'csvToJson' ? 'rows' : 'rows';
  return `${result.rowCount} ${noun} · ${result.columnCount} columns`;
}

/** A small sample dataset used as a preset in both modes. */
export interface Preset {
  label: string;
  mode: ConvertMode;
  input: string;
}

const SAMPLE_CSV = `name,role,active
Ada,engineer,true
Grace,admiral,false
Alan,computer,true`;

const SAMPLE_JSON = `[
  { "name": "Ada", "role": "engineer", "active": true },
  { "name": "Grace", "role": "admiral", "active": false },
  { "name": "Alan", "role": "computer", "active": true }
]`;

const SAMPLE_WITH_QUOTES = `city,note
"Paris, France","capital, of France"
"Zurich","has a ""banking"" hub"`;

const SAMPLE_JSON_NESTED = `[
  { "id": 1, "tags": ["a", "b"], "meta": null }
]`;

export const PRESETS: Preset[] = [
  { label: 'Basic', mode: 'csvToJson', input: SAMPLE_CSV },
  { label: 'With quotes', mode: 'csvToJson', input: SAMPLE_WITH_QUOTES },
  { label: 'JSON basic', mode: 'jsonToCsv', input: SAMPLE_JSON },
  { label: 'JSON nested', mode: 'jsonToCsv', input: SAMPLE_JSON_NESTED },
];

/** Convert a byte count to a short human readable size. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = -1;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`;
}

/** Byte size of the UTF-8 encoding of a string. */
export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}
