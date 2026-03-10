import { analyzePrompt } from "@/lib/analyzePrompt";

describe("analyzePrompt", () => {
  test("detects structure and produces high score for well-structured prompt", async () => {
    const prompt = `
Role: You are a senior TypeScript engineer.
Task: Refactor the function to be more readable.
Context: This code runs in a Node.js API.
Constraints:
- Do not change behavior.
- Keep the output under 120 lines.
Output Format: Return a unified diff.
Examples:
Input: function x(){return 1}
Output: (diff)
`.trim();

    const res = await analyzePrompt(prompt, { model: "gpt-4o-mini" });
    expect(res.structure.role).toBe("present");
    expect(res.structure.task).toBe("present");
    expect(res.structure.context).toBe("present");
    expect(res.structure.constraints).toBe("present");
    expect(res.structure.outputFormat).toBe("present");
    expect(res.structure.examples).toBe("present");
    expect(res.score).toBeGreaterThanOrEqual(60);
    expect(res.tokenEstimate.inputTokens).toBeGreaterThan(0);
    expect(res.optimizedPrompt.source).toBe("heuristic");
    expect(res.optimizedPrompt.text.trim()).toBe(prompt.trim());
  });

  test("flags missing output format for underspecified prompt", async () => {
    const res = await analyzePrompt("Explain blockchain");
    const codes = res.issues.map((i) => i.code);
    expect(codes).toContain("MISSING_OUTPUT_FORMAT");
    expect(res.score).toBeLessThan(90);
    expect(res.optimizedPrompt.text).toMatch(/Role:\s/i);
  });
});
