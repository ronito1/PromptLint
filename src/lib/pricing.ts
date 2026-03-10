export type ModelPricing = {
  inputUsdPer1K: number;
  outputUsdPer1K: number;
  pricingModel: string;
  asOf: string;
};

// v0 note: Keep this explicit and date-stamped. If left at 0, PromptLint will
// still return a schema-stable estimate (0) and add an issue suggesting config.
const PRICING: Record<string, ModelPricing> = {
  "gpt-4o-mini": {
    inputUsdPer1K: 0,
    outputUsdPer1K: 0,
    pricingModel: "configure_pricing_table",
    asOf: "2026-03-10"
  },
  "gpt-4o": {
    inputUsdPer1K: 0,
    outputUsdPer1K: 0,
    pricingModel: "configure_pricing_table",
    asOf: "2026-03-10"
  }
};

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number) {
  const pricing = PRICING[model];
  if (!pricing) {
    return {
      supported: false as const,
      currency: "USD" as const,
      inputCost: 0,
      outputCost: 0,
      totalCost: 0,
      pricingModel: "unsupported_model",
      asOf: "2026-03-10"
    };
  }

  const inputCost = (inputTokens / 1000) * pricing.inputUsdPer1K;
  const outputCost = (outputTokens / 1000) * pricing.outputUsdPer1K;
  const totalCost = inputCost + outputCost;

  const configured = pricing.inputUsdPer1K > 0 || pricing.outputUsdPer1K > 0;

  return {
    supported: configured as boolean,
    currency: "USD" as const,
    inputCost,
    outputCost,
    totalCost,
    pricingModel: pricing.pricingModel,
    asOf: pricing.asOf
  };
}

export const DEFAULT_MODEL = "gpt-4o-mini";

