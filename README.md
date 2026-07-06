# Lumen

> Turn any topic into a publication-quality research report, powered by MiniMax M3.

Lumen is a multi-agent research engine. Give it a topic and a depth level, and four specialized agents — each calling MiniMax M3 — collaborate to plan, research, synthesize, and review a complete report. The output is a self-contained, cinematic HTML document with a table of contents, an executive summary, inline citations, and a referenced bibliography, alongside structured JSON and Markdown exports.

## The Problem

Producing a well-structured research brief on an unfamiliar topic is slow and fragmented. You search, read, take notes, organize sections, draft prose, and chase down citations — often across many disconnected tools. A single language-model call, by contrast, produces a flat wall of text with no structure, no sourcing, and no quality control.

Lumen closes that gap. It decomposes the work the way a research team would: a director plans the sections, analysts research each one in parallel, an editor synthesizes the findings, and a reviewer checks the result. The reader gets a structured, sourced, presentation-ready report instead of an undifferentiated block of text.

## What Lumen Does

Lumen runs a four-stage pipeline over MiniMax M3:

1. **Planner** decomposes the topic into a structured outline (4 sections for `quick`, 7 for `standard`, 10 for `deep`).
2. **Researcher** writes each section in parallel, with inline `[n]` citation markers and a per-section reference list. Concurrency is capped at four in-flight calls.
3. **Synthesizer** writes a three-paragraph executive summary and merges every section's citations into a single deduplicated, renumbered bibliography.
4. **Reviewer** assesses the assembled draft and records quality notes and any flags in the report metadata. The reviewer is non-destructive — it never overwrites researched content.

The orchestrator assembles the result into a `ResearchReport` and writes an HTML and a JSON file to the output directory.

## Quickstart

```bash
npm install
npm run build

# Set your credentials (see Environment Variables below)
cp .env.example .env
# edit .env to add MINIMAX_API_KEY and MINIMAX_BASE_URL

# Generate a report
node dist/src/index.js generate --topic "Renewable Energy Transition in West Africa" --depth standard --output demo-output

# Or start the web UI
npm run serve
# then open http://localhost:3000
```

## CLI Usage

```bash
lumen generate --topic <string> --depth <quick|standard|deep> --output <dir>
lumen serve --port <number>
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--topic` | string | (required) | The research topic to report on |
| `--depth` | enum | `standard` | Report depth: `quick` (4 sections), `standard` (7), `deep` (10) |
| `--output` | string | `output` | Directory where the HTML and JSON files are written |
| `--port` | number | `3000` | Port for the `serve` command's web UI |

The `generate` command shows a per-stage progress spinner and prints a summary block on completion: report title, output path, token usage, generation time, depth, model, and a preview of the executive summary.

## Web UI

Run `npm run serve` and open `http://localhost:3000`. The landing page has a dark, animated interface where you enter a topic, pick a depth, and watch a live progress tracker move through the four pipeline stages over a Server-Sent Events stream. When generation completes, the page shows the executive summary, download buttons for the HTML and JSON outputs, and an inline preview of the rendered report.

## Output Format

Every report conforms to the `ResearchReport` interface:

```typescript
interface ResearchReport {
  metadata: ReportMetadata;
  title: string;
  topic: string;
  depth: "quick" | "standard" | "deep";
  executiveSummary: string;
  sections: ReportSection[];
  citations: Citation[];        // deduped, renumbered union of section citations
}

interface ReportSection {
  id: string;                   // s1, s2, ...
  title: string;
  content: string;              // prose with inline [n] markers
  citations: Citation[];
  expectedLength: "short" | "medium" | "long";
}

interface Citation {
  index: number;                // 1-based display number
  title: string;                // institutional source name
  url: string;                  // empty when no verifiable URL is available
  snippet?: string;
}

interface ReportMetadata {
  reportId: string;
  topic: string;
  depth: "quick" | "standard" | "deep";
  model: "MiniMax-M3";
  totalTokens: number;
  agentRuns: 4;
  generationMs: number;
  createdAt: string;            // ISO-8601
  failedSectionIds: string[];
  reviewFlags: string[];
}
```

The HTML renderer produces a single self-contained file. The only external request it makes is the Google Fonts stylesheet link; all CSS, the animated particle field, the table-of-contents logic, and the scroll animations are inlined.

## Pipeline Architecture

```
                       topic + depth
                            |
                            v
                   +-----------------+
                   |     Planner     |   M3, temp 0.3, JSON mode
                   +-----------------+
                            | ReportPlan (N sections)
                            v
                   +-----------------+
                   |   Researcher    |   M3, temp 0.7, up to 4 concurrent
                   +-----------------+
                            | ReportSection[]
                            v
                   +-----------------+
                   |  Synthesizer    |   M3, temp 0.5
                   +-----------------+
                            | executive summary + deduped citations
                            v
                   +-----------------+
                   |    Reviewer     |   M3, temp 0.2, JSON mode
                   +-----------------+
                            | ResearchReport
                            v
                   +-----------------+
                   |  Orchestrator   |
                   +-----------------+
                       /         \
                      v           v
                +----------+  +----------+
                |   HTML   |  |   JSON   |   (Markdown renderer also available)
                +----------+  +----------+
```

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `MINIMAX_API_KEY` | yes | — | Bearer token for the MiniMax M3 endpoint |
| `MINIMAX_BASE_URL` | no | `https://api.minimaxi.com/v1` | OpenAI-compatible base URL for chat completions |
| `PORT` | no | `3000` | Port for the web UI server |

Environment variables are read from the process environment first, then from a `.env` file in the working directory. No `dotenv` dependency is used — the loader parses `.env` directly.

## Running Verification Scripts

```bash
npm run verify
```

This runs two scripts in sequence:

- `scripts/verify-pipeline.ts` runs the full pipeline with a test topic and asserts the `Result` shape at each stage, that the HTML output contains the particle canvas, table of contents, executive summary, and at least one citation, and that the JSON validates against `ResearchReport`. Network-dependent checks print `SKIP` when no API key is set, so the script never crashes in a keyless environment.
- `scripts/verify-output.ts` walks `demo-output/` and validates each HTML file (particle canvas, table of contents, footer metadata bar) and each JSON file (all required fields present).

Each assertion prints `PASS`, `FAIL`, or `SKIP`, and the runner exits non-zero on any failure.

## Demo Reports

The `demo-output/` directory contains three reports generated by the pipeline:

- `renewable-energy-west-africa.{html,json}` — standard depth, 7 sections
- `quantum-computing-foundations.{html,json}` — standard depth, 7 sections
- `urban-planning-lagos.{html,json}` — deep depth, 10 sections

All three are real MiniMax M3 output. None of the content is hand-written.

## Tech Stack

- **Language:** TypeScript (strict mode, no `any`)
- **Model:** MiniMax M3 via an OpenAI-compatible `chat/completions` endpoint
- **CLI:** commander, ora
- **Web server:** Express with Server-Sent Events for progress streaming
- **Runtime:** Node.js 20+
- **Dependencies:** no LLM SDK, no bundler, no `dotenv` — the client is a thin `fetch` wrapper and the HTML output has zero runtime dependencies
