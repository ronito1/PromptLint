"use client";

import { useEffect, useMemo, useState } from "react";
import type { AnalyzeResponse } from "@/lib/schema";

type UiState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; data: AnalyzeResponse }
  | { kind: "error"; message: string };

function pillClass(value: "present" | "missing") {
  return value === "present" ? "pillOk" : "pillBad";
}

function severityPill(sev: "low" | "medium" | "high") {
  if (sev === "high") return "pillBad";
  if (sev === "medium") return "pillWarn";
  return "pillOk";
}

type CraftFields = {
  role: string;
  task: string;
  context: string;
  constraints: string;
  outputFormat: string;
  examples: string;
};

const STRUCTURE_TIPS: Record<
  keyof AnalyzeResponse["structure"],
  { label: string; tooltip: string }
> = {
  role: {
    label: "Role",
    tooltip: "Add a role/persona.\nExample: Role: You are a senior backend engineer."
  },
  task: {
    label: "Task",
    tooltip: "State the task as a direct instruction.\nExample: Task: Summarize the text in 5 bullet points."
  },
  context: {
    label: "Context",
    tooltip: "Provide key background and inputs.\nExample: Context: Audience is a beginner; topic is Node.js streams."
  },
  constraints: {
    label: "Constraints",
    tooltip: "Add boundaries and do/don't rules.\nExample: Constraints: Keep under 200 words; avoid speculation."
  },
  outputFormat: {
    label: "OutputFormat",
    tooltip: "Specify an explicit response format.\nExample: Output Format: Return JSON {\"summary\":\"...\",\"risks\":[...] }."
  },
  examples: {
    label: "Examples",
    tooltip: "Include 1–2 input/output examples.\nExample: Input: ... Output: ..."
  }
};

function buildPromptFromParts(fields: CraftFields) {
  const parts: string[] = [];
  const push = (label: string, value: string) => {
    const v = value.trim();
    if (!v) return;
    parts.push(`${label}: ${v}`);
  };

  push("Role", fields.role);
  push("Task", fields.task);

  if (fields.context.trim()) parts.push(`Context:\n${fields.context.trim()}`);
  if (fields.constraints.trim()) parts.push(`Constraints:\n${fields.constraints.trim()}`);
  if (fields.outputFormat.trim()) parts.push(`Output Format:\n${fields.outputFormat.trim()}`);
  if (fields.examples.trim()) parts.push(`Examples:\n${fields.examples.trim()}`);

  return parts.join("\n\n").trim();
}

export default function HomePage() {
  const [prompt, setPrompt] = useState<string>("");
  const [state, setState] = useState<UiState>({ kind: "idle" });
  const [craftOpen, setCraftOpen] = useState(false);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [craft, setCraft] = useState<CraftFields>({
    role: "",
    task: "",
    context: "",
    constraints: "",
    outputFormat: "",
    examples: ""
  });

  useEffect(() => {
    try {
      const seen = window.sessionStorage.getItem("promptlint:entryChooserSeen");
      if (!seen) setChooserOpen(true);
    } catch {
      // ignore
    }
  }, []);

  const canAnalyze = prompt.trim().length > 0 && state.kind !== "loading";
  const optimizedSameAsInput =
    state.kind === "done" && state.data.optimizedPrompt.text.trim() === prompt.trim();

  const scoreTone = useMemo(() => {
    if (state.kind !== "done") return "pillWarn";
    const s = state.data.score;
    if (s >= 80) return "pillOk";
    if (s >= 55) return "pillWarn";
    return "pillBad";
  }, [state]);

  const scoreNumberTone = useMemo(() => {
    if (state.kind !== "done") return "scoreWarn";
    const s = state.data.score;
    if (s >= 80) return "scoreOk";
    if (s >= 55) return "scoreWarn";
    return "scoreBad";
  }, [state]);

  async function onAnalyze(promptOverride?: string) {
    const promptToAnalyze = (promptOverride ?? prompt).trim();
    if (!promptToAnalyze) return;
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: promptToAnalyze })
      });
      const json = (await res.json()) as unknown;
      if (!res.ok) {
        const message = typeof (json as any)?.error === "string" ? (json as any).error : `Request failed (${res.status})`;
        setState({ kind: "error", message });
        return;
      }
      setState({ kind: "done", data: json as AnalyzeResponse });
    } catch (err) {
      setState({ kind: "error", message: err instanceof Error ? err.message : "Unknown error" });
    }
  }

  async function onCraftBuildAndAnalyze() {
    const built = buildPromptFromParts(craft);
    if (!built) return;
    setPrompt(built);
    setCraftOpen(false);
    await onAnalyze(built);
  }

  async function onCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
  }

  function closeChooser() {
    setChooserOpen(false);
    try {
      window.sessionStorage.setItem("promptlint:entryChooserSeen", "1");
    } catch {
      // ignore
    }
  }

  return (
    <main className="container">
      <div className="header">
        <div>
          <h1 className="title">PromptLint</h1>
          <p className="subtitle">ESLint-style prompt analysis: structure, issues, tokens/cost, and an optimized prompt.</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button className="btnSecondary" onClick={() => setCraftOpen(true)}>
            Craft Prompt
          </button>
          {state.kind === "done" ? (
            <div className="badge" title="Prompt quality score">
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <div className={`score ${scoreNumberTone}`}>{state.data.score}</div>
                <div className="scoreLabel">/ 100</div>
              </div>
              <div className={scoreTone} style={{ borderStyle: "solid" }}>
                {state.data.score >= 80 ? "Strong" : state.data.score >= 55 ? "OK" : "Risky"}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {chooserOpen ? (
        <div className="modalOverlay" role="dialog" aria-modal="true" aria-label="Choose how to start">
          <div className="modalPanel modalPanelSmall">
            <div className="modalHeader">
              <div>
                <div className="modalTitle">How do you want to start?</div>
                <div className="small">Paste/type a prompt directly, or craft it step-by-step.</div>
              </div>
              <button className="btnSecondary" onClick={closeChooser}>
                Close
              </button>
            </div>

            <div className="chooserActions">
              <button
                className="btn"
                onClick={() => {
                  closeChooser();
                  // user stays on main textarea
                }}
              >
                Paste / Type Prompt
              </button>
              <button
                className="btnSecondary"
                onClick={() => {
                  closeChooser();
                  setCraftOpen(true);
                }}
              >
                Craft Step-by-Step
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {craftOpen ? (
        <div className="modalOverlay" role="dialog" aria-modal="true" aria-label="Craft your prompt">
          <div className="modalPanel">
            <div className="modalHeader">
              <div>
                <div className="modalTitle">Craft your prompt</div>
                <div className="small">Fill sections to generate a structured prompt.</div>
              </div>
              <button className="btnSecondary" onClick={() => setCraftOpen(false)}>
                Close
              </button>
            </div>

            <div className="modalGrid">
              <label className="field">
                <div className="fieldLabel">
                  Role
                  <span className="tooltipHint tooltipWrap" data-tooltip={STRUCTURE_TIPS.role.tooltip}>
                    ?
                  </span>
                </div>
                <input
                  className="input"
                  value={craft.role}
                  onChange={(e) => setCraft((c) => ({ ...c, role: e.target.value }))}
                  placeholder="You are a senior backend engineer…"
                />
              </label>

              <label className="field">
                <div className="fieldLabel">
                  Task
                  <span className="tooltipHint tooltipWrap" data-tooltip={STRUCTURE_TIPS.task.tooltip}>
                    ?
                  </span>
                </div>
                <input
                  className="input"
                  value={craft.task}
                  onChange={(e) => setCraft((c) => ({ ...c, task: e.target.value }))}
                  placeholder="Summarize the text in 5 bullets…"
                />
              </label>

              <label className="field">
                <div className="fieldLabel">
                  Context
                  <span className="tooltipHint tooltipWrap" data-tooltip={STRUCTURE_TIPS.context.tooltip}>
                    ?
                  </span>
                </div>
                <textarea
                  className="textarea textareaSmall"
                  value={craft.context}
                  onChange={(e) => setCraft((c) => ({ ...c, context: e.target.value }))}
                  placeholder="- Audience is a beginner&#10;- Topic is Node.js streams&#10;- Time limit: 10 minutes"
                />
              </label>

              <label className="field">
                <div className="fieldLabel">
                  Constraints
                  <span className="tooltipHint tooltipWrap" data-tooltip={STRUCTURE_TIPS.constraints.tooltip}>
                    ?
                  </span>
                </div>
                <textarea
                  className="textarea textareaSmall"
                  value={craft.constraints}
                  onChange={(e) => setCraft((c) => ({ ...c, constraints: e.target.value }))}
                  placeholder="- Keep it under 200 words&#10;- Avoid speculation&#10;- Ask clarifying questions if needed"
                />
              </label>

              <label className="field">
                <div className="fieldLabel">
                  Output format
                  <span className="tooltipHint tooltipWrap" data-tooltip={STRUCTURE_TIPS.outputFormat.tooltip}>
                    ?
                  </span>
                </div>
                <textarea
                  className="textarea textareaSmall"
                  value={craft.outputFormat}
                  onChange={(e) => setCraft((c) => ({ ...c, outputFormat: e.target.value }))}
                  placeholder="- 5 bullet points&#10;- Then a 1-line takeaway"
                />
              </label>

              <label className="field">
                <div className="fieldLabel">
                  Examples
                  <span className="tooltipHint tooltipWrap" data-tooltip={STRUCTURE_TIPS.examples.tooltip}>
                    ?
                  </span>
                </div>
                <textarea
                  className="textarea textareaSmall"
                  value={craft.examples}
                  onChange={(e) => setCraft((c) => ({ ...c, examples: e.target.value }))}
                  placeholder="Input: ...&#10;Output: ..."
                />
              </label>
            </div>

            <div className="modalFooter">
              <button
                className="btnSecondary"
                onClick={() => {
                  const built = buildPromptFromParts(craft);
                  if (!built) return;
                  setPrompt(built);
                  setCraftOpen(false);
                }}
                disabled={!buildPromptFromParts(craft)}
              >
                Build prompt
              </button>
              <button className="btn" onClick={onCraftBuildAndAnalyze} disabled={!buildPromptFromParts(craft) || state.kind === "loading"}>
                Build & Analyze
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid">
        <section className="panel">
          <h2 className="panelTitle">Prompt</h2>
          <textarea
            className="textarea"
            value={prompt}
            placeholder="Paste your prompt here…"
            onChange={(e) => setPrompt(e.target.value)}
          />
          <div className="row">
            <div className="small">
              {prompt.length.toLocaleString()} chars{state.kind === "done" ? ` • ${state.data.tokenEstimate.inputTokens} tokens` : ""}
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btnSecondary" onClick={() => onCopy(prompt)} disabled={prompt.trim().length === 0}>
                Copy
              </button>
              <button className="btn" onClick={() => void onAnalyze()} disabled={!canAnalyze}>
                {state.kind === "loading" ? "Analyzing…" : "Analyze"}
              </button>
            </div>
          </div>

          {state.kind === "error" ? <div className="error" style={{ marginTop: 12 }}>{state.message}</div> : null}
        </section>

        <aside className="panel">
          <h2 className="panelTitle">Results</h2>

          {state.kind !== "done" ? (
            <div className="small">Run an analysis to see score, issues, structure coverage, and an optimized prompt.</div>
          ) : (
            <>
              <div className="kv">
                <div>Token estimate</div>
                <div className="small">
                  {state.data.tokenEstimate.inputTokens} in + {state.data.tokenEstimate.estimatedOutputTokens} out ={" "}
                  {state.data.tokenEstimate.totalTokens}
                </div>
              </div>
              <div className="kv">
                <div>Cost estimate</div>
                <div className="small">
                  ${state.data.costEstimate.totalCost.toFixed(6)} (as of {state.data.costEstimate.asOf})
                </div>
              </div>

              <div className="kv">
                <div>Structure</div>
                <div className="small">present / missing</div>
              </div>
              {Object.entries(state.data.structure).map(([k, v]) => (
                <div
                  key={k}
                  className="kv"
                  style={{ background: "rgba(255,255,255,0.02)", borderRadius: 10, padding: 10 }}
                >
                  <div className="structureLabel">
                    <span>{STRUCTURE_TIPS[k as keyof AnalyzeResponse["structure"]]?.label ?? k}</span>
                    <span
                      className="tooltipHint tooltipWrap"
                      data-tooltip={STRUCTURE_TIPS[k as keyof AnalyzeResponse["structure"]]?.tooltip ?? ""}
                      aria-label={`Help for ${k}`}
                      role="note"
                    >
                      ?
                    </span>
                  </div>
                  <div className={pillClass(v)}>{v}</div>
                </div>
              ))}

              <div className="kv">
                <div>Issues</div>
                <div className="small">{state.data.issues.length}</div>
              </div>
              {state.data.issues.length === 0 ? (
                <div className="small">No obvious issues detected.</div>
              ) : (
                <ul className="issues">
                  {state.data.issues.map((issue) => (
                    <li key={issue.code} className="issueItem">
                      <span className={severityPill(issue.severity)}>{issue.severity}</span>
                      <span className="issueText">
                        <span className="issueStrong">{issue.message}</span>
                        {issue.suggestion ? (
                          <span className="issueSuggestion">
                            {" "}
                            — {issue.suggestion}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </aside>
      </div>

      {state.kind === "done" ? (
        <section className="panel" style={{ marginTop: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <h2 className="panelTitle" style={{ marginBottom: 0 }}>
              Optimized Prompt
            </h2>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <span className="small">
                source: {state.data.optimizedPrompt.source}
                {optimizedSameAsInput ? " • no changes suggested" : ""}
              </span>
              <button className="btnSecondary" onClick={() => onCopy(state.data.optimizedPrompt.text)}>
                Copy
              </button>
            </div>
          </div>
          <div className="mono" style={{ marginTop: 10 }}>
            {state.data.optimizedPrompt.text}
          </div>
        </section>
      ) : null}

      {state.kind === "done" ? (
        <section className="panel" style={{ marginTop: 16 }}>
          <h2 className="panelTitle">Score Breakdown</h2>
          {Object.entries(state.data.scoreBreakdown).map(([k, v]) => (
            <div className="kv" key={k}>
              <div style={{ textTransform: "capitalize" }}>{k}</div>
              <div className="small">{v}</div>
            </div>
          ))}
        </section>
      ) : null}
    </main>
  );
}
