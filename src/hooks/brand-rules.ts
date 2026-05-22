import type { HookCallback } from "@anthropic-ai/claude-agent-sdk";

const FORBIDDEN: { pattern: RegExp; reason: string }[] = [
  { pattern: /—/g, reason: "em dash banned" },
  { pattern: /–/g, reason: "en dash banned" },
  {
    pattern: /\b(claude|anthropic|gpt|openai|ai-generated)\b/gi,
    reason: "no ai/vendor attribution",
  },
  { pattern: /!{1,}/g, reason: "no exclamation points" },
];

export const brandRulesPostToolUse: HookCallback = async (input) => {
  if (input.hook_event_name !== "PostToolUse") return {};
  const text =
    typeof input.tool_response === "string"
      ? input.tool_response
      : JSON.stringify(input.tool_response);

  const hits: string[] = [];
  for (const { pattern, reason } of FORBIDDEN) {
    if (pattern.test(text)) {
      hits.push(reason);
      pattern.lastIndex = 0;
    }
  }
  if (hits.length === 0) return {};
  return {
    decision: "block",
    reason: `brand voice violation: ${hits.join("; ")}. retry without these.`,
  };
};
