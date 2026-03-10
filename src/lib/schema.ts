import { z } from "zod";

export const analyzeRequestSchema = z.object({
  prompt: z.string(),
  model: z.string().optional()
});

export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>;

export type Presence = "present" | "missing";

export type StructureCoverage = {
  role: Presence;
  task: Presence;
  context: Presence;
  constraints: Presence;
  outputFormat: Presence;
  examples: Presence;
};

export type Issue = {
  code: string;
  severity: "low" | "medium" | "high";
  message: string;
  suggestion?: string;
};

export type ScoreBreakdown = {
  clarity: number;
  specificity: number;
  structure: number;
  constraints: number;
  outputFormat: number;
  tokenEfficiency: number;
};

export type AnalyzeResponse = {
  score: number;
  scoreBreakdown: ScoreBreakdown;
  structure: StructureCoverage;
  issues: Issue[];
  tokenEstimate: {
    inputTokens: number;
    estimatedOutputTokens: number;
    totalTokens: number;
  };
  costEstimate: {
    currency: "USD";
    inputCost: number;
    outputCost: number;
    totalCost: number;
    pricingModel: string;
    asOf: string;
  };
  optimizedPrompt: {
    text: string;
    source: "heuristic" | "openai";
  };
};

