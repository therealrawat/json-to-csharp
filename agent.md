# AGENTS.md: JSON to C# Generator

Instructions for any AI assistant working on this project. Read this fully before changing code. If a request conflicts with the hard constraints below, stop and ask.

## What this is

A single-page web tool. The user pastes JSON, and the page generates C# model classes (or records) instantly. It is for .NET developers who need models for an API response or a microservice payload.

Design reference: the Claude design canvas "JSON to C# Generator" (desktop and mobile screens). Link: https://claude.ai/artifact/4q1Hd5u3hti2AxeL6ESvhp. Match it unless the user says otherwise.

## Hard constraints (never break these)

1. **No login.** No accounts, sessions, or auth of any kind.
2. **No stored data.** No localStorage, sessionStorage, IndexedDB, cookies, or backend. Settings reset on reload. Do not put JSON or settings in the URL either.
3. **User JSON never leaves the tab.** No fetch, XHR, WebSocket, beacons, analytics, or telemetry. Do not log user JSON to the console.
4. **Fully client-side.** It must work as static files with no server logic.
5. **React only at runtime.** No other runtime libraries (no state managers, UI kits, or CSS frameworks). Ask before adding any dependency, runtime or dev.
6. Prefer self-hosted fonts. If Google Fonts is used, it is the only external request allowed.

## Stack and layout

- Vite + React + TypeScript (strict mode). Tests use Vitest.
- Commands: `npm run dev`, `npm run build`, `npm test`. The build outputs static files in `dist/`, deployable to any static host such as Netlify.
- Styling is plain CSS with the design tokens as CSS variables. No CSS framework.

```
index.html
vite.config.ts
tsconfig.json
src/
  core/            pure TypeScript, no React or DOM imports
    parse.ts       JSON text -> value tree (keeps raw number text, reports line/column errors)
    infer.ts       value tree -> type model
    naming.ts      key -> C# identifier, class names
    emit.ts        type model + options -> C# string
    highlight.ts   C# / JSON -> tokens for highlighting
  components/      React UI: Header, OptionsBar, JsonPane, CsharpPane, InferencePanel, MobileTabs
  App.tsx
  main.tsx
  styles.css
public/fonts/      self-hosted font files
tests/
  fixtures/        input JSON and expected .cs output
  *.test.ts
AGENTS.md
```

Everything in `src/core` must be free of React and DOM imports so it can be tested in Node. All React code lives in `src/components` and `App.tsx`.

## Pipeline

`parse` then `infer` then `emit`. Each step is a pure function. Output must be deterministic: the same input and options always produce the same text.

### Parsing

Do not rely on `JSON.parse` alone. It turns `550.00` into `550`, which loses the fact that the number was fractional. Write a small parser that keeps the raw number text, and reports errors with line and column. Show the error under the input pane and keep the last good output visible.

### Type inference

| JSON | C# type |
|---|---|
| string matching UUID format | `Guid` (when "Detect Guid and DateTime" is on) |
| ISO 8601 string, `Z` or no offset | `DateTime` |
| ISO 8601 string with a non-zero offset | `DateTimeOffset` |
| any other string | `string` |
| integer that fits Int32 | `int` |
| integer outside Int32, inside Int64 | `long` |
| number written with `.` or an exponent | `decimal` |
| integer outside Int64 | `decimal` |
| `true` / `false` | `bool` |
| `null` in every sample | `string?` (assumed string, marked nullable) |
| object | its own class or record |
| array of objects | `List<T>`, where all elements are merged into one `T` |
| array of primitives | `List<primitive>` |
| empty array or mixed types | `List<object>` |
| array of arrays | `List<List<T>>` |

Merging rules for arrays of objects and for repeated shapes:

- A key missing from some elements, or `null` in some, becomes nullable.
- `int` in some elements and `decimal` in others becomes `decimal`.
- Conflicting non-numeric types fall back to `object`.

Nullability output:

- Value types that can be absent or null become `T?`.
- Reference types become `T?` only when "Nullable reference types" is on.
- When "Mark non-null as required" is on, non-nullable reference types get the `required` modifier. This needs C# 11 / .NET 7 or later.

### Naming

- Keys convert to PascalCase: split on `_`, `-`, spaces, and camelCase boundaries (`created_at` becomes `CreatedAt`).
- Always emit the serializer attribute so mapping is explicit: `[JsonPropertyName("created_at")]` for System.Text.Json, `[JsonProperty("created_at")]` for Newtonsoft.
- C# keywords get a `@` prefix. Identifiers starting with a digit get a `_` prefix.
- Two keys that collapse to the same identifier get numeric suffixes (`Name`, `Name2`).
- Class names come from the property name. Array property names are singularized (`items` becomes `Item`). If two different shapes want the same class name, suffix the later one (`Item2`).
- The root class name comes from the "Root class" field. It must be a valid identifier, otherwise show an inline error.

### Output options

- Type: class or record.
- Serializer: System.Text.Json or Newtonsoft.
- Toggles: nullable reference types, required, Guid and DateTime detection.
- Only emit `using` lines that are needed. Assume implicit usings for `System` and `System.Collections.Generic`.
- Records and classes use `{ get; init; }`. Do not use positional records.

## React guidelines

- Function components and hooks only. Keep state in `App` (JSON text and options) with `useState` or `useReducer`. No state libraries.
- Derive the output with `useMemo` from the input and options. Do not store derived output in state.
- Debounce regeneration with `useDeferredValue` or a small debounce effect.
- Syntax highlighting renders tokens as React elements. Never use `dangerouslySetInnerHTML` with anything derived from user input.
- Do not persist anything. No effects that write to storage, the URL, or the network.
- Components take props and render. Parsing, inference, and emitting stay in `src/core`.

## UI behavior

- Regenerate as the user types, debounced around 150 ms. Never block the UI thread on large input.
- States: empty (with a "Load sample" action), valid, invalid (error with line and column), and large input (warn above about 2 MB).
- The sample payload is the e-commerce order shown in the mockup. Its expected C# output is a golden test.
- Copy uses `navigator.clipboard.writeText` inside the click handler, with a fallback that selects the text. Confirm with a short "Copied" message.
- Download .cs uses a Blob and an object URL created in the click handler.
- Footer copy must be accurate: output targets .NET 6 and later, and `required` needs .NET 7 or later.

## Design tokens

| Token | Value |
|---|---|
| Page background | `#f5f7fa` |
| Ink | `#111827` |
| Secondary text | `#4b5565` |
| Muted text | `#5b6475` |
| Border | `rgba(17, 24, 39, 0.09)` |
| Accent | `#1d4ed8` (white text on it) |
| Code background / pane header | `#0d1117` / `#131820` |
| Syntax: keyword, type, string, number, null | `#93c5fd`, `#5eead4`, `#86efac`, `#fdba74`, `#fda4af` |
| JSON key | `#7dd3fc` |

Fonts: IBM Plex Sans (UI and headings), JetBrains Mono (code and type badges). Code panes are dark on a light page. Do not add emoji or decorative gradients.

## Accessibility and responsive

- Use real `<button>`, `<label>`, and `<input>` elements. Icon-only buttons need `aria-label`.
- Text contrast at least 4.5:1. Keyboard focus must be visible.
- Must work at 390 px width with no horizontal page scroll. On mobile, the JSON and C# panes become tabs, and the Copy button stays at the bottom. Touch targets at least 44 px.

## Testing

- Unit tests for `parse`, `infer`, `naming`, and `emit` in `src/core`, using Vitest.
- Golden test: the sample JSON must produce exactly the C# shown in the mockup.
- Cover edge cases: root array, empty array, mixed array, all-null field, key collisions, C# keywords as keys, deeply nested objects, `100.0` versus `100`, integer overflow, invalid JSON error positions.
- Run all tests before saying a task is done.

## How to work on this

- Make small, focused changes. Do not add features that are not listed here.
- Change behavior in the pure modules first, with a test, then wire it into the UI.
- Do not add dependencies, storage, or network calls without asking.
- If you change a rule in this file's scope, update this file in the same change.

## Out of scope for v1

EF Core entities, FluentValidation rules, saved history, shareable links, accounts, `double` instead of `decimal`, other target languages.

## Open decisions

- Whether to offer `double` as an alternative to `decimal` for fractional numbers.
- Whether to add a Newtonsoft-specific `[JsonObject]` / default-value handling option.