import type { Issue } from "@/lib/schema";
import { DEFAULT_MODEL } from "@/lib/pricing";

type OptimizeInput = {
  originalPrompt: string;
  heuristicOptimizedPrompt: string;
};

export async function maybeOptimizeWithOpenAI(input: OptimizeInput): Promise<{
  optimizedPrompt: { text: string; source: "heuristic" | "openai" };
  extraIssues: Issue[];
}> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return { optimizedPrompt: { text: input.heuristicOptimizedPrompt, source: "heuristic" }, extraIssues: [] };
  }

  try {
    const mod: any = await import("openai");
    const OpenAI = mod?.default ?? mod?.OpenAI;
    if (!OpenAI) throw new Error("OpenAI SDK not available");

    const client = new OpenAI({ apiKey });

    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 12_000);

    const instruction = [
      "Rewrite the prompt to improve clarity, specificity, constraints, and output format.",
      "Keep the user's intent unchanged.",
      "Return ONLY the improved prompt text (no markdown, no explanation, no quotes)."
    ].join("\n");

    const resp = await client.chat.completions.create(
      {
        model: DEFAULT_MODEL,
        messages: [
          { role: "system", content: instruction },
          {
            role: "user",
            content:
              "Original prompt:\n" +
              input.originalPrompt +
              "\n\nHeuristic draft (optional):\n" +
              input.heuristicOptimizedPrompt
          }
        ],
        temperature: 0.2
      },
      { signal: ac.signal }
    );

    clearTimeout(t);

    const text = (resp?.choices?.[0]?.message?.content as string | undefined)?.trim();
    if (!text) throw new Error("No output text from OpenAI");

    return { optimizedPrompt: { text, source: "openai" }, extraIssues: [] };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown OpenAI error";
    const extraIssues: Issue[] = [
      {
        code: "OPENAI_OPTIMIZATION_FALLBACK",
        severity: "low",
        message: "OpenAI optimization unavailable; used heuristic optimizer.",
        suggestion: message
      }
    ];
    return { optimizedPrompt: { text: input.heuristicOptimizedPrompt, source: "heuristic" }, extraIssues };
  }
}
