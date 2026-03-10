import { z } from "zod";
import { NextResponse } from "next/server";
import { analyzePrompt } from "@/lib/analyzePrompt";
import { analyzeRequestSchema, type AnalyzeResponse, type AnalyzeRequest } from "@/lib/schema";
import { rateLimitOrThrow } from "@/lib/rateLimit";
import { maybeOptimizeWithOpenAI } from "@/lib/optimizePrompt";

const MAX_PROMPT_CHARS = 20_000;

const bodySchema = analyzeRequestSchema.extend({
  prompt: z.string().min(1).max(MAX_PROMPT_CHARS),
  model: z.string().optional()
});

function clientIpFromHeaders(headers: Headers) {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  const realIp = headers.get("x-real-ip");
  return realIp?.trim() || "unknown";
}

export async function POST(request: Request) {
  try {
    const ip = clientIpFromHeaders(request.headers);
    rateLimitOrThrow(ip, { windowMs: 60_000, max: 30 });

    const json = await request.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request body", details: parsed.error.flatten() }, { status: 400 });
    }

    const body = parsed.data as AnalyzeRequest;
    const base = await analyzePrompt(body.prompt, { model: body.model });
    const optimized = await maybeOptimizeWithOpenAI({
      originalPrompt: body.prompt,
      heuristicOptimizedPrompt: base.optimizedPrompt.text
    });

    const response: AnalyzeResponse = {
      ...base,
      optimizedPrompt: optimized.optimizedPrompt,
      issues: optimized.extraIssues.length ? [...base.issues, ...optimized.extraIssues] : base.issues
    };

    return NextResponse.json(response);
  } catch (err) {
    if (err instanceof Error && err.name === "RateLimitError") {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    return NextResponse.json({ error: err instanceof Error ? err.message : "Unknown error" }, { status: 500 });
  }
}
