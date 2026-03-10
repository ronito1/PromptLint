import type { AnalyzeResponse, Issue, Presence, ScoreBreakdown, StructureCoverage } from "@/lib/schema";
import { DEFAULT_MODEL, estimateCostUsd } from "@/lib/pricing";
import { estimateInputTokens } from "@/lib/token";

type AnalyzeOptions = { model?: string };

const WEIGHTS: Record<keyof ScoreBreakdown, number> = {
  clarity: 0.2,
  specificity: 0.2,
  structure: 0.2,
  constraints: 0.15,
  outputFormat: 0.15,
  tokenEfficiency: 0.1
};

function clamp0to100(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function present(v: boolean): Presence {
  return v ? "present" : "missing";
}

function detectStructure(prompt: string): StructureCoverage {
  const p = prompt.toLowerCase();
  const hasHeading = (name: string) => new RegExp(`(^|\\n)\\s*${name}\\s*:`, "i").test(prompt);
  const hasRole =
    /\b(you are|act as|as an?)\b/i.test(prompt) ||
    hasHeading("role") ||
    hasHeading("system") ||
    /\bpersona\b/i.test(p);
  const hasTask =
    hasHeading("task") ||
    hasHeading("objective") ||
    hasHeading("goal") ||
    /^(write|explain|summarize|generate|classify|extract)\b/i.test(p.trim());
  const hasContext =
    hasHeading("context") ||
    hasHeading("background") ||
    hasHeading("scenario") ||
    /\b(for context|here is)\b/i.test(prompt);
  const hasConstraints =
    hasHeading("constraints") ||
    hasHeading("requirements") ||
    /\b(must\b|must not\b|do not\b|avoid\b|only\b|limit\b|max\b|min\b)\b/i.test(prompt);
  const hasOutputFormat =
    hasHeading("output format") ||
    hasHeading("format") ||
    /\b(return (as|in)|respond (with|in)|json\b|yaml\b|csv\b|table\b|bullet(s)?\b|markdown\b)\b/i.test(prompt);
  const hasExamples = hasHeading("examples") || /\b(input|output)\s*:/i.test(prompt) || /```/.test(prompt);

  return {
    role: present(hasRole),
    task: present(hasTask),
    context: present(hasContext),
    constraints: present(hasConstraints),
    outputFormat: present(hasOutputFormat),
    examples: present(hasExamples)
  };
}

function detectIssues(prompt: string, structure: StructureCoverage): Issue[] {
  const issues: Issue[] = [];
  const trimmed = prompt.trim();

  if (trimmed.length === 0) {
    issues.push({ code: "EMPTY_PROMPT", severity: "high", message: "Prompt is empty." });
    return issues;
  }

  if (trimmed.length < 24) {
    issues.push({
      code: "TOO_SHORT",
      severity: "high",
      message: "Prompt is very short and likely underspecified.",
      suggestion: "Add role, context, constraints, and a response format."
    });
  }

  if (trimmed.length > 6000) {
    issues.push({
      code: "VERY_LONG",
      severity: "medium",
      message: "Prompt is very long and may be costly or dilute the task.",
      suggestion: "Remove redundant context; move long references to attachments or links."
    });
  }

  const vagueWords = /\b(something|somehow|whatever|etc\.?|and so on|asap)\b/i.test(trimmed);
  if (vagueWords) {
    issues.push({
      code: "VAGUE_LANGUAGE",
      severity: "medium",
      message: "Prompt contains vague language that can increase ambiguity.",
      suggestion: "Replace vague terms with concrete requirements and examples."
    });
  }

  if (structure.outputFormat === "missing") {
    issues.push({
      code: "MISSING_OUTPUT_FORMAT",
      severity: "high",
      message: "Missing output format.",
      suggestion: "Specify the exact structure (bullets, JSON schema, sections, length)."
    });
  }

  if (structure.constraints === "missing") {
    issues.push({
      code: "MISSING_CONSTRAINTS",
      severity: "medium",
      message: "Missing constraints.",
      suggestion: "Add boundaries (tone, length, do/don’t, sources, assumptions)."
    });
  }

  const hasAudience = /\b(for|to) (a|an) (beginner|student|cto|developer|non-technical|child|manager)\b/i.test(trimmed);
  if (!hasAudience) {
    issues.push({
      code: "MISSING_AUDIENCE",
      severity: "low",
      message: "Audience is not specified.",
      suggestion: "Define who the response is for and the expected depth."
    });
  }

  if (structure.context === "missing") {
    issues.push({
      code: "MISSING_CONTEXT",
      severity: "low",
      message: "Context is missing or minimal.",
      suggestion: "Add key background (domain, inputs, constraints, what to assume)."
    });
  }

  if (structure.task === "missing") {
    issues.push({
      code: "UNCLEAR_TASK",
      severity: "high",
      message: "Task is unclear.",
      suggestion: "Start with a direct instruction describing the desired output."
    });
  }

  if (structure.examples === "missing" && trimmed.length > 400 && /\b(json|schema|classify|extract|transform)\b/i.test(trimmed)) {
    issues.push({
      code: "MISSING_EXAMPLES",
      severity: "medium",
      message: "No examples found for a likely structured task.",
      suggestion: "Add 1–2 input/output examples to reduce ambiguity."
    });
  }

  return issues;
}

function scoreFromStructure(structure: StructureCoverage) {
  const fields = Object.values(structure);
  const presentCount = fields.filter((v) => v === "present").length;
  return (presentCount / fields.length) * 100;
}

function scorePrompt(prompt: string, structure: StructureCoverage, issues: Issue[], inputTokens: number): ScoreBreakdown {
  const trimmed = prompt.trim();
  const len = trimmed.length;

  const clarity = clamp0to100(100 - issues.filter((i) => i.severity !== "low").length * 18 - (len < 24 ? 35 : 0));
  const specificity = clamp0to100(65 + (structure.context === "present" ? 15 : 0) + (structure.constraints === "present" ? 10 : 0) - (/\b(vague|something|etc)\b/i.test(trimmed) ? 15 : 0));
  const structureScore = clamp0to100(scoreFromStructure(structure));
  const constraints = clamp0to100(structure.constraints === "present" ? 80 : 40);
  const outputFormat = clamp0to100(structure.outputFormat === "present" ? 90 : 35);

  const tokenPenalty = inputTokens > 1200 ? 45 : inputTokens > 700 ? 25 : inputTokens > 350 ? 12 : 0;
  const tokenEfficiency = clamp0to100(92 - tokenPenalty);

  return { clarity, specificity, structure: structureScore, constraints, outputFormat, tokenEfficiency };
}

function overallScore(breakdown: ScoreBreakdown) {
  const weighted = (Object.keys(WEIGHTS) as (keyof ScoreBreakdown)[]).reduce((acc, k) => acc + breakdown[k] * WEIGHTS[k], 0);
  return clamp0to100(weighted);
}

function heuristicOptimizePrompt(original: string, structure: StructureCoverage): string {
  const cleaned = original.replace(/^(?:\s*original prompt\s*:\s*)+/i, "").trim();
  const firstLine = cleaned.split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? cleaned;

  const allPresent = Object.values(structure).every((v) => v === "present");
  if (allPresent) return cleaned;

  const role = structure.role === "present" ? "" : "Role: You are a helpful, careful assistant.\n";
  const task = structure.task === "present" ? "" : `Task: ${firstLine}\n`;
  const context = structure.context === "present" ? "" : "Context: (Add any necessary background, inputs, and assumptions.)\n";
  const constraints =
    structure.constraints === "present"
      ? ""
      : "Constraints:\n- Be specific and avoid vague language.\n- If critical info is missing, ask 1–3 clarifying questions.\n- If you make assumptions, state them explicitly.\n";
  const outputFormat =
    structure.outputFormat === "present"
      ? ""
      : "Output Format:\n- Use clear headings.\n- Keep it concise.\n";

  const examples = structure.examples === "present" ? "" : "Examples: (Optional) Provide 1–2 examples if the task is ambiguous.\n";

  const stitched = `${role}${task}${context}${constraints}${outputFormat}${examples}`.trim();
  return stitched.length ? stitched : cleaned;
}

export async function analyzePrompt(prompt: string, options: AnalyzeOptions = {}): Promise<AnalyzeResponse> {
  const model = options.model ?? DEFAULT_MODEL;
  const structure = detectStructure(prompt);
  const inputTokens = await estimateInputTokens(prompt, model);
  const estimatedOutputTokens = 256;
  const totalTokens = inputTokens + estimatedOutputTokens;

  const issues = detectIssues(prompt, structure);

  const cost = estimateCostUsd(model, inputTokens, estimatedOutputTokens);
  const extraIssues: Issue[] = [];
  if (!cost.supported) {
    extraIssues.push({
      code: "COST_ESTIMATE_UNCONFIGURED",
      severity: "low",
      message: "Pricing table is not configured for this model; cost is reported as $0.000000.",
      suggestion: "Update src/lib/pricing.ts with real per-1K token prices."
    });
  }

  const breakdown = scorePrompt(prompt, structure, issues, inputTokens);
  const score = overallScore(breakdown);

  const optimizedPromptText = heuristicOptimizePrompt(prompt, structure);

  return {
    score,
    scoreBreakdown: breakdown,
    structure,
    issues: extraIssues.length ? [...issues, ...extraIssues] : issues,
    tokenEstimate: { inputTokens, estimatedOutputTokens, totalTokens },
    costEstimate: {
      currency: "USD",
      inputCost: cost.inputCost,
      outputCost: cost.outputCost,
      totalCost: cost.totalCost,
      pricingModel: cost.pricingModel,
      asOf: cost.asOf
    },
    optimizedPrompt: { text: optimizedPromptText, source: "heuristic" }
  };
}
