# CSV JSON Converter

Convert between CSV and JSON entirely in your browser. Paste CSV, get a JSON array of objects — or paste a JSON array and get clean CSV back — with instant live output and a table preview.

**Live:** [csv-json-converter.itsjust.tools](https://csv-json-converter.itsjust.tools)

## Features

- 100% client-side CSV ⇄ JSON conversion with instant live output
- Full RFC-4180 style quoting: embedded commas, escaped quotes (`""`) and line breaks inside quoted fields
- Automatic delimiter detection (comma, semicolon, tab, pipe) with a one-click "Detected: …" toolbar button
- Header-row toggle and smart value typing (numbers, `true`/`false`, `null` detected) or plain-text mode
- Live table preview of the first 200 rows of the result
- Sample presets, clear input, undo/redo, copy-to-clipboard, JSON import/export and shareable URL state
- Real working keyboard shortcuts (no fake hotkeys) and 44×44px touch targets

## Keyboard shortcuts

| Key                    | Action                         |
| ---------------------- | ------------------------------ |
| `C`                    | CSV → JSON mode                |
| `J`                    | JSON → CSV mode                |
| `Ctrl`/`⌘`+`C`         | Copy output (when not editing) |
| `Esc`                  | Clear input                    |
| `Ctrl`/`⌘`+`Z`         | Undo                           |
| `Ctrl`/`⌘`+`Shift`+`Z` | Redo                           |

Letter shortcuts are ignored while you are typing in the input field.

## Development

```bash
npm ci
npm run build
npm test
npm run test:e2e
```

## License

MIT
