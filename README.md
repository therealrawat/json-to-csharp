# JSON to C#

Paste JSON, get C# classes or records. Runs entirely in your browser: no login, no storage, nothing uploaded.

![JSON to C# screenshot](docs/screenshot.png)

> **Status:** in development.

## Why

Integrating with an API usually means turning a sample JSON response into C# models by hand. For a payload with nested objects and dozens of fields, that is slow, and mistakes (a wrong type, a missed optional field) tend to show up later as silent nulls at runtime. This tool does it in one paste.

## Features

- Nested objects become their own classes or records, named from the property.
- Types are inferred from the data: `Guid`, `DateTime`, `DateTimeOffset`, `int`, `long`, `decimal`, `bool`, and `List<T>`.
- Optional fields are detected. A key that is missing or null in some array items becomes nullable.
- Output as class or record, with `System.Text.Json` or Newtonsoft attributes.
- Options for nullable reference types, `required` members, and Guid/DateTime detection.
- A short explanation of every inference, so you can see why a field got its type.
- Copy to clipboard or download as a `.cs` file.
- Works on desktop and phone.

## Privacy

Everything happens in your browser tab.

- Your JSON is never sent anywhere. The app makes no network requests with your data.
- There is no login, no account, no cookies, and no analytics.
- Nothing is saved. Close the tab and your input is gone.

The code is open so you can check this yourself.

## Example

Input:

```json
{
  "order_id": "9f1c2d7e-4a8b-4c3e-9d21-6b7a0e5f1a42",
  "total": 1849.50,
  "customer": { "email": "meera@example.com", "phone": null }
}
```

Output (record, System.Text.Json, nullable and required on):

```csharp
using System.Text.Json.Serialization;

public record OrderResponse
{
    [JsonPropertyName("order_id")]
    public Guid OrderId { get; init; }

    [JsonPropertyName("total")]
    public decimal Total { get; init; }

    [JsonPropertyName("customer")]
    public required Customer Customer { get; init; }
}

public record Customer
{
    [JsonPropertyName("email")]
    public required string Email { get; init; }

    [JsonPropertyName("phone")]
    public string? Phone { get; init; }
}
```

## Getting started

You need Node.js 18 or later.

```bash
npm install
npm run dev      # start the dev server
npm test         # run the tests
npm run build    # build static files into dist/
```

The build output is plain static files, so it can be hosted anywhere (Netlify, GitHub Pages, any web server).

## Tech

Vite, React, and TypeScript. Tests use Vitest. The conversion logic lives in `src/core` as plain TypeScript with no React or DOM code, so it is easy to test and reuse.

```
src/
  core/         parse, infer, naming, emit
  components/   React UI
```

## Generated code and .NET versions

Generated code targets .NET 6 and later. The `required` modifier needs C# 11 (.NET 7 or later), so turn that option off for older projects.

## Not included yet

EF Core entities, FluentValidation rules, saved history, shareable links, and languages other than C#.

## Contributing

Read [AGENTS.md](AGENTS.md) first. It lists the project rules (including the privacy constraints that must not be broken) and how the code is organized. That file is written for AI assistants, but it is the best summary for people too.

## License

MIT