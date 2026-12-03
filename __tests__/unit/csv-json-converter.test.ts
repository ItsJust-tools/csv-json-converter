import { describe, it, expect } from 'vitest';
import {
  parseCsv,
  detectDelimiter,
  coerceCell,
  csvToJson,
  escapeCsvCell,
  jsonToCsv,
  convert,
  summaryText,
  DEFAULT_STATE,
  MAX_INPUT_LENGTH,
  PRESETS,
  formatBytes,
  utf8ByteLength,
  type ToolState,
} from '@/tool/types';
import {
  deserializeState,
  serializeState,
  roundTrips,
  csvJsonConverterTool,
} from '@/tool/tool-definition';

const state = (patch: Partial<ToolState> = {}): ToolState => ({ ...DEFAULT_STATE, ...patch });

describe('parseCsv', () => {
  it('parses simple rows and trims the trailing newline', () => {
    const result = parseCsv('a,b\n1,2\n3,4', { delimiter: ',' });
    expect(result.error).toBeNull();
    expect(result.rows).toHaveLength(3);
    expect(result.rows[0]?.cells).toEqual(['a', 'b']);
    expect(result.rows[1]?.cells).toEqual(['1', '2']);
    expect(result.rows[2]?.cells).toEqual(['3', '4']);
  });

  it('handles CRLF and CR line endings', () => {
    const crlf = parseCsv('a,b\r\n1,2', { delimiter: ',' });
    expect(crlf.rows[1]?.cells).toEqual(['1', '2']);
    const cr = parseCsv('a,b\r1,2', { delimiter: ',' });
    expect(cr.rows[1]?.cells).toEqual(['1', '2']);
  });

  it('supports quoted fields with embedded commas, newlines and escaped quotes', () => {
    const input = 'city,note\n"Paris, France","line1\nline2"\n"Zurich","has a ""banking"" hub"';
    const result = parseCsv(input, { delimiter: ',' });
    expect(result.error).toBeNull();
    expect(result.rows).toHaveLength(3);
    expect(result.rows[1]?.cells).toEqual(['Paris, France', 'line1\nline2']);
    expect(result.rows[2]?.cells).toEqual(['Zurich', 'has a "banking" hub']);
  });

  it('skips blank lines and counts them', () => {
    const result = parseCsv('a,b\n\n1,2\n   \n3,4', { delimiter: ',' });
    expect(result.rows).toHaveLength(3);
    expect(result.skippedBlank).toBe(2);
  });

  it('reports the line number of a ragged row', () => {
    const result = parseCsv('a,b,c\n1,2\n4,5,6', { delimiter: ',' });
    expect(result.error).toMatch(/^Line 2: expected 3 columns but found 2/);
  });

  it('reports unclosed quotes and mid-field quotes', () => {
    const unclosed = parseCsv('"a,b\n', { delimiter: ',' });
    expect(unclosed.error).toMatch(/Unclosed quote/);
    const mid = parseCsv('ab"cd,ef', { delimiter: ',' });
    expect(mid.error).toMatch(/Line 1/);
    expect(mid.error).toMatch(/quote/);
  });

  it('allows ragged rows when requested and returns empty for empty input', () => {
    const ragged = parseCsv('a,b\n1,2,3', { delimiter: ',', allowRagged: true });
    expect(ragged.error).toBeNull();
    expect(ragged.rows[1]?.cells).toEqual(['1', '2', '3']);
    const empty = parseCsv('   \n', { delimiter: ',' });
    expect(empty.rows).toHaveLength(0);
    expect(empty.error).toBeNull();
  });

  it('supports tab and other delimiters', () => {
    const result = parseCsv('a\tb\n1\t2', { delimiter: '\t' });
    expect(result.rows[0]?.cells).toEqual(['a', 'b']);
    expect(result.rows[1]?.cells).toEqual(['1', '2']);
  });
});

describe('detectDelimiter', () => {
  it('detects semicolon, tab and pipe from consistent counts', () => {
    expect(detectDelimiter('a;b;c\n1;2;3\n4;5;6')).toBe(';');
    expect(detectDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t');
    expect(detectDelimiter('a|b|c\n1|2|3')).toBe('|');
  });

  it('prefers comma when it is the consistent delimiter', () => {
    expect(detectDelimiter('a,b\n1,2\n3,4')).toBe(',');
  });

  it('does not count separators inside quoted fields', () => {
    expect(detectDelimiter('a;b\n"x;y";z\n1;2')).toBe(';');
  });

  it('returns null for blank or single-line input', () => {
    expect(detectDelimiter('')).toBeNull();
    expect(detectDelimiter('just a line')).toBeNull();
  });
});

describe('coerceCell', () => {
  it('converts numbers, booleans and null in smart mode', () => {
    expect(coerceCell('42', 'smart')).toBe(42);
    expect(coerceCell('-3.5', 'smart')).toBe(-3.5);
    expect(coerceCell('1e3', 'smart')).toBe(1000);
    expect(coerceCell(' 7 ', 'smart')).toBe(7);
    expect(coerceCell('true', 'smart')).toBe(true);
    expect(coerceCell('FALSE', 'smart')).toBe(false);
    expect(coerceCell('null', 'smart')).toBeNull();
    expect(coerceCell('', 'smart')).toBeNull();
    expect(coerceCell('hello', 'smart')).toBe('hello');
  });

  it('keeps everything a string in always mode', () => {
    expect(coerceCell('42', 'always')).toBe('42');
    expect(coerceCell('true', 'always')).toBe('true');
    expect(coerceCell('', 'always')).toBe('');
  });
});

describe('csvToJson', () => {
  const opts = { delimiter: ',', headerRow: true, numberMode: 'smart' as const };

  it('converts a header CSV into an array of typed objects', () => {
    const result = csvToJson('name,score,active\nAda,42,true\nGrace,3.5,false', opts);
    expect(result.error).toBeNull();
    expect(result.rowCount).toBe(2);
    expect(result.columnCount).toBe(3);
    expect(result.data).toEqual([
      { name: 'Ada', score: 42, active: true },
      { name: 'Grace', score: 3.5, active: false },
    ]);
    expect(JSON.parse(result.json)).toEqual(result.data);
  });

  it('generates column_N keys without a header row and keeps ragged cells empty', () => {
    const result = csvToJson('1,2\n3', { delimiter: ',', headerRow: false, numberMode: 'smart' });
    expect(result.error).toBeNull();
    expect(result.data).toEqual([
      { column_1: 1, column_2: 2 },
      { column_1: 3, column_2: null },
    ]);
  });

  it('disambiguates duplicate headers and names empty headers', () => {
    const result = csvToJson('a,a,\n1,2,3', opts);
    expect(result.error).toBeNull();
    expect(Object.keys(result.data[0] ?? {})).toEqual(['a', 'a (2)', 'column_3']);
  });

  it('preserves quoted fields and returns parse errors', () => {
    const result = csvToJson('name,note\n"Paris, France","the ""capital"""', opts);
    expect(result.error).toBeNull();
    expect(result.data[0]).toEqual({ name: 'Paris, France', note: 'the "capital"' });
    const bad = csvToJson('a,b\n1', opts);
    expect(bad.error).toMatch(/expected 2 columns/);
    expect(bad.json).toBe('[]');
  });

  it('returns an empty array for blank input or a header-only CSV', () => {
    const blank = csvToJson('   \n', opts);
    expect(blank.data).toEqual([]);
    expect(blank.json).toBe('[]');
    const headerOnly = csvToJson('a,b\n', opts);
    expect(headerOnly.data).toEqual([]);
    expect(headerOnly.json).toBe('[]');
  });
});

describe('escapeCsvCell', () => {
  it('quotes cells containing delimiters, quotes or newlines and escapes quotes', () => {
    expect(escapeCsvCell('plain', ',')).toBe('plain');
    expect(escapeCsvCell('a,b', ',')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"', ',')).toBe('"say ""hi"""');
    expect(escapeCsvCell('line1\nline2', ',')).toBe('"line1\nline2"');
    expect(escapeCsvCell(null, ',')).toBe('');
    expect(escapeCsvCell(true, ',')).toBe('true');
    expect(escapeCsvCell(3.5, ',')).toBe('3.5');
  });
});

describe('jsonToCsv', () => {
  it('converts an array of objects with a union header in first-seen order', () => {
    const input = JSON.stringify([
      { name: 'Ada', role: 'engineer' },
      { name: 'Grace', city: 'NY' },
    ]);
    const result = jsonToCsv(input, { delimiter: ',' });
    expect(result.error).toBeNull();
    expect(result.rowCount).toBe(2);
    expect(result.columnCount).toBe(3);
    expect(result.csv).toBe('name,role,city\nAda,engineer,\nGrace,,NY\n');
  });

  it('quotes and escapes output cells and encodes nested values as JSON', () => {
    const input = JSON.stringify([
      { name: 'Paris, France', tags: ['a', 'b'], meta: null },
      { name: 'Say "hi"', tags: null, meta: { x: 1 } },
    ]);
    const result = jsonToCsv(input, { delimiter: ',' });
    expect(result.error).toBeNull();
    expect(result.csv).toBe(
      'name,tags,meta\n"Paris, France","[""a"",""b""]",\n"Say ""hi""",,"{""x"":1}"\n'
    );
  });

  it('reports invalid JSON, non-array input and non-object items', () => {
    const invalid = jsonToCsv('{oops', { delimiter: ',' });
    expect(invalid.error).toMatch(/Invalid JSON/);
    const notArray = jsonToCsv('{"a":1}', { delimiter: ',' });
    expect(notArray.error).toMatch(/Expected a JSON array/);
    const item = jsonToCsv('["string"]', { delimiter: ',' });
    expect(item.error).toMatch(/index 0 is not a plain object/);
  });

  it('handles empty and zero-column input', () => {
    const blank = jsonToCsv('  ', { delimiter: ',' });
    expect(blank.csv).toBe('');
    expect(blank.error).toBeNull();
    const empty = jsonToCsv('[]', { delimiter: ',' });
    expect(empty.csv).toBe('');
    const noKeys = jsonToCsv('[{}]', { delimiter: ',' });
    expect(noKeys.error).toBeNull();
    expect(noKeys.rowCount).toBe(1);
    expect(noKeys.columnCount).toBe(0);
  });

  it('supports non-comma delimiters', () => {
    const result = jsonToCsv(JSON.stringify([{ a: 1, b: 2 }]), { delimiter: ';' });
    expect(result.csv).toBe('a;b\n1;2\n');
  });
});

describe('convert', () => {
  it('returns empty output for blank input in both modes', () => {
    for (const mode of ['csvToJson', 'jsonToCsv'] as const) {
      const result = convert(state({ mode, input: '   ' }));
      expect(result.hasOutput).toBe(false);
      expect(result.error).toBeNull();
    }
  });

  it('enforces the input length limit', () => {
    const result = convert(state({ input: 'a'.repeat(MAX_INPUT_LENGTH + 1) }));
    expect(result.hasOutput).toBe(false);
    expect(result.error).toMatch(/character limit/);
  });

  it('converts csvToJson end-to-end and propagates CSV errors', () => {
    const ok = convert(state({ input: 'a,b\n1,true' }));
    expect(ok.hasOutput).toBe(true);
    expect(JSON.parse(ok.output)).toEqual([{ a: 1, b: true }]);
    const bad = convert(state({ input: 'a,b\n1' }));
    expect(bad.hasOutput).toBe(false);
    expect(bad.error).toMatch(/expected 2 columns/);
  });

  it('converts jsonToCsv end-to-end and propagates JSON errors', () => {
    const ok = convert(state({ mode: 'jsonToCsv', input: '[{"a":1}]' }));
    expect(ok.hasOutput).toBe(true);
    expect(ok.output).toBe('a\n1\n');
    const bad = convert(state({ mode: 'jsonToCsv', input: 'nope' }));
    expect(bad.hasOutput).toBe(false);
    expect(bad.error).toMatch(/Invalid JSON/);
  });

  it('reports a header-only CSV as valid but without output', () => {
    const result = convert(state({ input: 'a,b\n' }));
    expect(result.hasOutput).toBe(false);
    expect(result.error).toBeNull();
  });
});

describe('summaryText', () => {
  it('describes empty, error and success states', () => {
    expect(summaryText(state({ input: '' }))).toBe('Paste CSV to convert');
    expect(summaryText(state({ mode: 'jsonToCsv', input: '' }))).toBe('Paste JSON to convert');
    expect(summaryText(state({ input: 'a,b\n1' }))).toMatch(/expected 2 columns/);
    expect(summaryText(state({ input: 'a,b\n1,2\n3,4' }))).toBe('2 rows · 2 columns');
  });
});

describe('serialize / deserialize / round-trip', () => {
  it('round-trips every state shape', () => {
    const states: ToolState[] = [
      DEFAULT_STATE,
      {
        mode: 'jsonToCsv',
        input: '[{"a":1,"b":2}]\n',
        delimiter: '\t',
        headerRow: false,
        numberMode: 'always',
      },
    ];
    for (const s of states) {
      expect(roundTrips(s)).toBe(true);
      expect(serializeState(s)).toContain('"delimiter"');
    }
  });

  it('repairs invalid payloads with defaults', () => {
    const ok = deserializeState({ mode: 'nonsense', input: 42, delimiter: '?' });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data).toEqual({
        mode: DEFAULT_STATE.mode,
        input: '',
        delimiter: ',',
        headerRow: true,
        numberMode: 'smart',
      });
    }
    const missing = deserializeState({});
    expect(missing.success).toBe(true);
    const notObject = deserializeState(['nope']);
    expect(notObject.success).toBe(false);
  });

  it('rejects non-objects and clamps oversized input', () => {
    for (const bad of [null, 'str', 1, undefined, true]) {
      expect(deserializeState(bad).success).toBe(false);
    }
    const huge = deserializeState({ input: 'a'.repeat(MAX_INPUT_LENGTH + 100) });
    expect(huge.success).toBe(true);
    if (huge.success) {
      expect(huge.data.input.length).toBe(MAX_INPUT_LENGTH);
    }
  });

  it('exposes a complete tool contract', () => {
    expect(csvJsonConverterTool.id).toBe('csv-json-converter');
    expect(csvJsonConverterTool.version).toBe('1.0.0');
    expect(csvJsonConverterTool.initialState).toEqual(DEFAULT_STATE);
    expect(csvJsonConverterTool.serialize(DEFAULT_STATE)).toBe(
      JSON.stringify({
        mode: 'csvToJson',
        input: '',
        delimiter: ',',
        headerRow: true,
        numberMode: 'smart',
      })
    );
  });
});

describe('presets and helpers', () => {
  it('provides working presets for both modes', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of PRESETS) {
      const result = convert({ ...DEFAULT_STATE, mode: preset.mode, input: preset.input });
      expect(result.error).toBeNull();
      expect(result.hasOutput).toBe(true);
    }
  });

  it('formats bytes and counts UTF-8 length', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB');
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('é')).toBe(2);
  });
});
