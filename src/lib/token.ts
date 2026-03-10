export async function estimateInputTokens(text: string, model?: string): Promise<number> {
  const trimmed = text ?? "";
  if (trimmed.length === 0) return 0;

  try {
    const mod: any = await import("js-tiktoken");
    const encoding =
      (typeof mod.encodingForModel === "function" && model ? mod.encodingForModel(model) : null) ||
      (typeof mod.getEncoding === "function" ? mod.getEncoding("cl100k_base") : null) ||
      (typeof mod.get_encoding === "function" ? mod.get_encoding("cl100k_base") : null);

    if (!encoding || typeof encoding.encode !== "function") throw new Error("Tokenizer unavailable");
    const tokens = encoding.encode(trimmed).length;
    if (typeof encoding.free === "function") encoding.free();
    return tokens;
  } catch {
    // Fallback heuristic: rough average (English) token ~= 4 chars.
    return Math.max(1, Math.ceil(trimmed.length / 4));
  }
}

