import { POST } from "./route";

describe("POST /api/analyze", () => {
  test("returns analysis schema for valid prompt", async () => {
    const req = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4" },
      body: JSON.stringify({ prompt: "Summarize this article in 5 bullets.", model: "gpt-4o-mini" })
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(typeof json.score).toBe("number");
    expect(json.scoreBreakdown).toBeTruthy();
    expect(json.structure).toBeTruthy();
    expect(Array.isArray(json.issues)).toBe(true);
    expect(json.tokenEstimate?.totalTokens).toBeGreaterThan(0);
    expect(json.costEstimate?.currency).toBe("USD");
    expect(typeof json.optimizedPrompt?.text).toBe("string");
    expect(["heuristic", "openai"]).toContain(json.optimizedPrompt?.source);
  });

  test("rejects invalid body", async () => {
    const req = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.5" },
      body: JSON.stringify({ prompt: "" })
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});

