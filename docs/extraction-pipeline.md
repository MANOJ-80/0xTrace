# Extraction pipeline

The upload route turns a PDF into an experience draft in four stages. Only the
middle stage uses a model, and every step before it is deterministic, so a
provider outage downgrades detail instead of losing the upload.

```
PDF → text lines → document model → LLM detail pass → validation → preview
```

## 1. Text layer

`apps/web/src/app/api/extract/route.ts` extracts text in order:

1. `unpdf` (`apps/web/src/lib/pdf-extract.ts`) — pure-JS extraction, runs first on both Vercel serverless and local dev.
2. Python (`apps/api/app/pdf_text.py`) — local fallback when `unpdf` returns no text, trying `pdftotext -layout`, `pypdf`, and `pdftoppm` + `tesseract` OCR.
3. `pdftotext -layout` — direct binary fallback if Python is unavailable.

In the Python parser, text is normalised first: CRLF, zero-width characters, soft hyphens, non-breaking spaces, control characters, and runs of blank lines. The result carries a `method` of `unpdf`, `layout`, `native`, `ocr`, or `pdftotext`.

`route.ts` spawns any local fallback with the PDF on stdin, so nothing is written to disk.

## 2. Document model

`apps/web/src/lib/extraction/` turns the text into a line-oriented model:

| File | Responsibility |
|---|---|
| `text-lines.ts` | lines, indentation, bullets, zero-width removal |
| `fields.ts` | `Label: value` parsing, alias resolution, confidence, sanitizers |
| `rounds.ts` | heading grammar, round type, date/platform/duration |
| `outcome.ts` | result and advice section detection, selection counts |

Field confidence:

- `high` — an explicit label (`Company:`, `Package:`, `Role:`).
- `medium` — a document banner or the line under the title.
- `low` — missing or rejected by a sanitizer.

Round headings accept `Round 3: X`, `Round-1`, `Round - 1`, `1st Round`,
`SECOND ROUND`, and word ordinals.

## 3. LLM stage

The provider chain is Groq → Cohere → NVIDIA → OpenRouter, with retries and a
deadline (`apps/web/src/lib/llm-providers.ts`).

- **Header** runs when company, candidate, or role is not `high` confidence, and
  receives the header plus the first 700 characters of round 1. High-confidence
  regex values are kept; the model only repairs the rest.
- **Rounds** extract questions, coding problems, and section counts. Rounds
  longer than `MAX_ROUND_CHARS` are split and merged.
- **Tips/result** extract advice and the conclusion.

### Question metadata

The round prompt asks for `topic`, `difficulty`, and `category` per question and
shows `null` in the schema. It never embeds a pipe-joined enum, because models
echo that list back as a literal topic.

`apps/web/src/lib/question-metadata.ts` owns the vocabulary and the post-check:

- 19 topic labels: Operating Systems, DBMS & SQL, Data Structures & Algorithms,
  Object Oriented Programming, Computer Networks, Cloud Computing, DevOps &
  Containers, Frontend & React, Backend & APIs, Security & Authentication,
  System Design, Java, Python, JavaScript, C/C++, Machine Learning, Projects &
  Experience, Aptitude & Puzzles, HR & Behavioral.
- Keyword inference runs first: AWS/S3/EC2 → Cloud Computing, Docker and
  containerization → DevOps & Containers, JWT/signature/password → Security &
  Authentication, and so on. A model label is only a fallback when no keyword
  matches, so a narrow prompt cannot force an obvious question into the wrong
  bucket.
- Labels longer than 80 characters, containing a pipe, or reading `null`,
  `none`, `unknown`, `technical`, `core cs` and similar are rejected.
- Difficulty accepts easy, medium, hard, and combined labels such as
  `Easy-Medium`; anything else becomes `null`.
- Category is `technical` when a topic is present, and `behavioral` or `hr` for
  HR & Behavioral questions.

Missing metadata stays `null` end to end. The preview and question bank render
nothing for an unknown topic or difficulty instead of inventing `Core CS` or
`medium`. Coding problems get the same difficulty normalisation, and their
topic tags drop pipe strings and empty values.

## 4. Validation

`parseExtractionResult` applies the zod schema; `cleanExtractedExperience`
normalises round names, deduplicates, and redacts contact details. Question and
coding-problem metadata pass through the normalisers above before merging.
Problems are pushed into `pipeline.warnings` and shown in the preview instead of
being silently published.

## Evaluation

```bash
node eval/extraction/run.js                    # unpdf, the path Vercel runs
node eval/extraction/run.js --extractor=python # pdftotext layout text
node eval/extraction/run.js --extractor=both   # compare pass rates
node eval/extraction/run.js --verbose          # per-round detail
```

- `expectations.example.json` provides the schema for local `expectations.json`
  files, splitting fixtures into a **tuning** set and a **holdout** set so
  holdouts do not drive rule changes.
- Fixture PDFs are local files under `samplepdfs/` and `data/`. The runner
  prints `fixture not present, skipped` for any that are missing, so a fresh
  clone reports the cases it can run.
- The runner compiles the TypeScript chunker and PDF extractor, then checks
  company, candidate, role, CTC, round count, outcome, counts, tips, and
  structural invariants.
- `company_llm` / `candidate_llm` mark fields that the deterministic pass may
  leave empty because only the LLM can recover them.
- Default to `unpdf` because that is what production uses. The layout path can
  read a glyph that `unpdf` misses, and the reverse also happens when `pdftotext`
  drops a leading character on a round heading.

A fix that only makes one PDF pass is not a fix. Change a general rule, then run
the whole set on both extractors, holdouts included.

## Extraction quota

`apps/web/src/lib/extraction-quota.ts` caps `POST /api/extract` at five runs
per account per hour. Counters live in the `extraction_usage` collection with
one document per user and hour, guarded by a TTL index. Admins are exempt.
Override the limit with `EXTRACTION_HOURLY_LIMIT`. A rejected request returns
429 with a `Retry-After` header.
