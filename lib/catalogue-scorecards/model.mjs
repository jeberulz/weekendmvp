import { createSynthesisProvider } from "../engine/providers/openai.ts";
import { estimateSynthesisUsd } from "../engine/providers/pricing.ts";
import { scorecardInstructions, scorecardOutputTokens } from "./rubric.ts";

export function budgetedModel(maxUsd, remote) {
  let spent = 0;
  const provider = remote
    ? null
    : createSynthesisProvider({
        fetchImpl: (url, init) =>
          fetch(url, { ...init, signal: AbortSignal.timeout(90000) }),
      });
  return {
    spent: () => spent,
    complete: async (phase, prompt, idea) => {
      const instructions = scorecardInstructions[phase];
      const maxOutputTokens = scorecardOutputTokens[phase];
      const upper = estimateSynthesisUsd({
        inputTokens: Buffer.byteLength(prompt + instructions) + 200,
        cachedInputTokens: 0,
        outputTokens: maxOutputTokens,
      });
      if (upper + spent > maxUsd) throw Error("Run model budget exhausted");
      spent += upper;
      const result = remote
        ? await remote({
            slug: idea.slug,
            inputHash: idea.inputHash,
            phase,
            prompt,
          })
        : await provider
            .complete({ instructions, input: prompt, maxOutputTokens })
            .then((r) => ({ text: r.value.text, usd: r.cost.usd }));
      if (Number.isFinite(result.usd) && result.usd >= 0)
        spent += result.usd - upper;
      return result.text;
    },
  };
}
