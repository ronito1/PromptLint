# PromptLint v0

Single-page Next.js web app to analyze and improve LLM prompts (score, issues, structure coverage, token + cost estimate, optimized prompt).

## Prereqs

- Node.js 20+ (works with newer)

## Setup

```bash
npm install
# or: pnpm install
```

## Run

```bash
npm run dev
```

Open http://localhost:3000

## Optional: OpenAI optimization

Set `OPENAI_API_KEY` in your environment before running the dev server:

```bash
export OPENAI_API_KEY="..."
```

If the key (or the `openai` optional dependency) is missing, PromptLint falls back to a deterministic heuristic optimizer.

