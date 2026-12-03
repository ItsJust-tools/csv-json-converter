import type { Tool, DeserializeResult } from '@itsjust/core';
import toolConfig from './tool.config';
import {
  DEFAULT_STATE,
  MAX_INPUT_LENGTH,
  type ConvertMode,
  type NumberMode,
  type ToolState,
} from './types';

const VALID_MODES: ConvertMode[] = ['csvToJson', 'jsonToCsv'];
const VALID_NUMBER_MODES: NumberMode[] = ['smart', 'always'];
const VALID_DELIMITERS = new Set([',', ';', '\t', '|']);

/** Serialize tool state into a compact JSON string for share/import. */
export function serializeState(state: ToolState): string {
  return JSON.stringify({
    mode: state.mode,
    input: state.input,
    delimiter: state.delimiter,
    headerRow: state.headerRow,
    numberMode: state.numberMode,
  });
}

/** Validate and recover tool state from an arbitrary payload. */
export function deserializeState(data: unknown): DeserializeResult<ToolState> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return {
      success: false,
      error: 'Invalid data format: expected CSV JSON Converter state object',
    };
  }
  const v = data as Record<string, unknown>;
  const mode: ConvertMode = VALID_MODES.includes(v.mode as ConvertMode)
    ? (v.mode as ConvertMode)
    : DEFAULT_STATE.mode;
  const numberMode: NumberMode = VALID_NUMBER_MODES.includes(v.numberMode as NumberMode)
    ? (v.numberMode as NumberMode)
    : DEFAULT_STATE.numberMode;
  const delimiter =
    typeof v.delimiter === 'string' && VALID_DELIMITERS.has(v.delimiter)
      ? v.delimiter
      : DEFAULT_STATE.delimiter;
  let input = typeof v.input === 'string' ? v.input : DEFAULT_STATE.input;
  if (input.length > MAX_INPUT_LENGTH) {
    input = input.slice(0, MAX_INPUT_LENGTH);
  }
  const headerRow = typeof v.headerRow === 'boolean' ? v.headerRow : DEFAULT_STATE.headerRow;
  return { success: true, data: { mode, input, delimiter, headerRow, numberMode } };
}

/** True when a serialized string round-trips back to the same state. */
export function roundTrips(state: ToolState): boolean {
  try {
    const restored = deserializeState(JSON.parse(serializeState(state)));
    return restored.success && JSON.stringify(restored.data) === JSON.stringify(state);
  } catch {
    return false;
  }
}

export const csvJsonConverterTool: Tool<ToolState> = {
  id: toolConfig.id,
  name: toolConfig.name,
  version: toolConfig.version,
  config: toolConfig,
  initialState: { ...DEFAULT_STATE },
  serialize: serializeState,
  deserialize: deserializeState,
};
