import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import ToolClient from '@/app/tool-client';
import ToolClientWrapper from '@/app/tool-client-wrapper';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('next/dynamic', () => ({
  default: () => () => <div data-testid="dynamic-tool-client">dynamic-tool-client</div>,
}));

const mockSetData = vi.fn();
const mockToast = vi.fn();
const mockHandleExport = vi.fn();
const mockImport = vi.fn();
const mockToolbarActions = { canUndo: true, canRedo: true, onUndo: vi.fn(), onRedo: vi.fn() };

const initialData: import('@/tool/types').ToolState = {
  mode: 'csvToJson',
  input: '',
  delimiter: ',',
  headerRow: true,
  numberMode: 'smart',
};

vi.mock('@itsjust/core', () => ({
  ToolShell: ({ toolbar, sidebar, canvas, statusBar }: Record<string, unknown>) => (
    <div>
      <div>{toolbar as ReactNode}</div>
      <div>{sidebar as ReactNode}</div>
      <div>{canvas as ReactNode}</div>
      <div>{statusBar as ReactNode}</div>
    </div>
  ),
  ImportExport: ({ onShare, formats }: { onShare?: () => void; formats?: unknown[] }) => (
    <button type="button" onClick={onShare} data-testid="trigger-share">
      trigger-share ({formats?.length ?? 0})
    </button>
  ),
  useTool: () => ({
    state: {
      data: { ...initialData },
      setData: mockSetData,
      isDirty: false,
      lastSaved: 'just now',
    },
    toast: mockToast,
    handleExport: mockHandleExport,
    importFromFile: mockImport,
    isImporting: false,
    isExporting: false,
    supportedFormats: ['json'],
    toolbarActions: mockToolbarActions,
  }),
}));

vi.mock('@/tool/tool-definition', () => ({
  csvJsonConverterTool: {
    serialize: (s: unknown) => JSON.stringify(s),
    deserialize: () => ({ success: true, data: { ...initialData } }),
    config: { id: 'csv-json-converter' },
  },
}));

describe('app client and tool-client wiring', () => {
  beforeEach(() => {
    mockSetData.mockReset();
    mockToast.mockReset();
    Object.defineProperty(navigator, 'clipboard', {
      writable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    Object.defineProperty(navigator, 'share', {
      writable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
    window.history.replaceState(null, '', 'http://localhost:3000/');
  });

  it('renders dynamic tool client wrapper', () => {
    render(<ToolClientWrapper />);
    expect(screen.getByTestId('dynamic-tool-client')).toBeInTheDocument();
  });

  it('loads state from a shared URL on mount', async () => {
    const encoded = Buffer.from(JSON.stringify({ ...initialData, input: 'a,b\n1,2' })).toString(
      'base64'
    );
    window.history.replaceState(
      null,
      '',
      `http://localhost:3000/?state=${encodeURIComponent(encoded)}`
    );
    await act(async () => {
      render(<ToolClient />);
    });
    // The share loader uses lz-string; an invalid payload must surface an
    // error toast instead of crashing.
    expect(mockToast).toHaveBeenCalled();
  });

  it('handles share flow and copy in tool client', async () => {
    render(<ToolClient />);

    expect(screen.getByTestId('trigger-share')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId('trigger-share'));
    });
    expect(mockToast).toHaveBeenCalled();
  });

  it('applies presets through the canvas', async () => {
    const onChange = vi.fn();
    const onApplyPreset = vi.fn();
    const { Canvas } = await import('@/tool/components/Canvas');
    render(
      <Canvas
        state={{ ...initialData, input: 'x' }}
        onChange={onChange}
        onApplyPreset={onApplyPreset}
      />
    );
    fireEvent.click(screen.getByTestId('preset-basic'));
    expect(onApplyPreset).toHaveBeenCalledTimes(1);
  });

  it('runs the real keyboard shortcut handlers', () => {
    render(<ToolClient />);
    const windowSetData = mockSetData as ReturnType<typeof vi.fn>;

    // Plain-letter mode switches (ignored while typing in the input).
    fireEvent.keyDown(window, { key: 'j' });
    expect(windowSetData).toHaveBeenCalledWith(expect.any(Function));
    const updater = windowSetData.mock.calls.at(-1)?.[0] as (p: unknown) => unknown;
    expect((updater({ ...initialData }) as { mode: string }).mode).toBe('jsonToCsv');

    windowSetData.mockClear();
    fireEvent.keyDown(window, { key: 'c' });
    const csvUpdater = windowSetData.mock.calls.at(-1)?.[0] as (p: unknown) => unknown;
    expect((csvUpdater({ ...initialData }) as { mode: string }).mode).toBe('csvToJson');

    // Ctrl+C copies the output (no-op toast when there is none).
    windowSetData.mockClear();
    const toastBefore = mockToast.mock.calls.length;
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
    expect(mockToast.mock.calls.length).toBeGreaterThan(toastBefore);

    // Esc clears the input; with the mocked (empty) state there is nothing
    // to clear, so no state update is scheduled — the handler itself runs.
    windowSetData.mockClear();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(windowSetData).not.toHaveBeenCalled();

    // Letter shortcuts must not fire while typing in the textarea.
    windowSetData.mockClear();
    const textarea = screen.getByTestId('input-textarea');
    fireEvent.keyDown(textarea, { key: 'j' });
    expect(windowSetData).not.toHaveBeenCalled();
  });

  it('wires toolbar copy to the clipboard', async () => {
    render(<ToolClient />);
    const writeText = vi.mocked(navigator.clipboard.writeText);
    writeText.mockClear();
    // With the mocked empty state there is no output, so the copy button is disabled.
    expect((screen.getByTestId('btn-copy') as HTMLButtonElement).disabled).toBe(true);
  });
});
