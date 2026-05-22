import type {
  CanUseTool,
  PermissionResult,
} from "@anthropic-ai/claude-agent-sdk";

type RuleResult =
  | { decision: "allow"; updatedInput?: Record<string, unknown> }
  | { decision: "deny"; reason: string }
  | { decision: "ask"; reason: string };

type Rule = (
  toolName: string,
  input: Record<string, unknown>
) => RuleResult | null;

const READ_ONLY_OBSIDIAN = new Set([
  "mcp__obsidian__obsidian_get_file_contents",
  "mcp__obsidian__obsidian_batch_get_file_contents",
  "mcp__obsidian__obsidian_list_files_in_dir",
  "mcp__obsidian__obsidian_list_files_in_vault",
  "mcp__obsidian__obsidian_simple_search",
  "mcp__obsidian__obsidian_complex_search",
  "mcp__obsidian__obsidian_get_periodic_note",
  "mcp__obsidian__obsidian_get_recent_changes",
  "mcp__obsidian__obsidian_get_recent_periodic_notes",
]);

const OBSIDIAN_WRITE = new Set([
  "mcp__obsidian__obsidian_append_content",
  "mcp__obsidian__obsidian_patch_content",
  "mcp__obsidian__obsidian_delete_file",
]);

function obsidianRule(allowWrites: boolean): Rule {
  return (toolName) => {
    if (READ_ONLY_OBSIDIAN.has(toolName)) return { decision: "allow" };
    if (OBSIDIAN_WRITE.has(toolName)) {
      return allowWrites
        ? { decision: "allow" }
        : {
            decision: "deny",
            reason: "obsidian write tools require --allow-write at startup",
          };
    }
    return null;
  };
}

const stripeRule: Rule = (toolName) => {
  if (!toolName.startsWith("mcp__stripe__")) return null;
  if (toolName.includes("create") || toolName.includes("update") || toolName.includes("delete")) {
    return { decision: "deny", reason: "stripe mutations are blocked" };
  }
  return { decision: "allow" };
};

const supabaseRule: Rule = (toolName) => {
  if (toolName === "mcp__supabase__execute_sql") {
    return {
      decision: "deny",
      reason: "raw sql is blocked; use the typed save_* tools",
    };
  }
  if (toolName.startsWith("mcp__supabase__")) return { decision: "allow" };
  return null;
};

const codeExecRule: Rule = (toolName, input) => {
  if (toolName !== "mcp__code__run_python") return null;
  const timeout = (input["timeout_s"] as number) ?? 30;
  if (timeout > 60) {
    return {
      decision: "deny",
      reason: "code execution wall clock capped at 60s",
    };
  }
  return { decision: "allow" };
};

const bashRule: Rule = (toolName) => {
  if (toolName === "Bash" || toolName === "BashOutput") {
    return {
      decision: "deny",
      reason: "bash is disabled. use code-runner sub-agent + mcp__code__run_python.",
    };
  }
  return null;
};

const fileRule: Rule = (toolName) => {
  if (toolName === "Write" || toolName === "Edit") {
    return {
      decision: "deny",
      reason: "agent does not edit code at runtime",
    };
  }
  if (toolName === "Read" || toolName === "Glob" || toolName === "Grep") {
    return { decision: "allow" };
  }
  return null;
};

const taskRule: Rule = (toolName) => {
  if (toolName === "Task") return { decision: "allow" };
  return null;
};

export function buildCanUseTool(opts: {
  allowObsidianWrites: boolean;
}): CanUseTool {
  const rules: Rule[] = [
    obsidianRule(opts.allowObsidianWrites),
    stripeRule,
    supabaseRule,
    codeExecRule,
    bashRule,
    fileRule,
    taskRule,
  ];

  return async (toolName, input): Promise<PermissionResult> => {
    for (const rule of rules) {
      const result = rule(toolName, input);
      if (result) {
        if (result.decision === "allow") {
          return {
            behavior: "allow",
            updatedInput: result.updatedInput ?? input,
          };
        }
        return { behavior: "deny", message: result.reason };
      }
    }
    return {
      behavior: "deny",
      message: `tool ${toolName} not in allowlist`,
    };
  };
}
