import { z } from "zod";
import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { Sandbox } from "e2b";

const E2B_KEY = process.env.E2B_API_KEY ?? "";
const TEMPLATE = process.env.E2B_TEMPLATE ?? "base";

type RunResult = {
  stdout: string;
  stderr: string;
  exit_code: number;
  wall_ms: number;
  output_files?: { path: string; size: number }[];
};

export const codeServer = createSdkMcpServer({
  name: "code",
  version: "1.0.0",
  tools: [
    tool(
      "run_python",
      "Execute a Python script in an isolated E2B sandbox. The script has network access and a writable /workspace dir. Use this for batched data work (looping clients, joining APIs, pandas aggregations). Pre-installed: pandas, numpy, requests, supabase-py, stripe, python-dotenv. Env vars `STRIPE_SECRET_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `OBSIDIAN_HOST`, `OBSIDIAN_API_KEY` are forwarded.",
      {
        code: z.string().describe("python source to execute"),
        timeout_s: z
          .number()
          .int()
          .min(1)
          .max(60)
          .default(30)
          .describe("wall clock seconds before kill"),
      },
      async ({ code, timeout_s }): Promise<{ content: { type: "text"; text: string }[] }> => {
        const start = Date.now();
        const sandbox = await Sandbox.create(TEMPLATE, {
          apiKey: E2B_KEY,
          envs: {
            STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? "",
            SUPABASE_URL: process.env.SUPABASE_URL ?? "",
            SUPABASE_SERVICE_ROLE_KEY:
              process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
            OBSIDIAN_HOST: process.env.OBSIDIAN_HOST ?? "",
            OBSIDIAN_API_KEY: process.env.OBSIDIAN_API_KEY ?? "",
          },
        });

        try {
          await sandbox.files.write("/workspace/main.py", code);
          const exec = await sandbox.commands.run(
            "cd /workspace && python main.py",
            { timeoutMs: timeout_s * 1000 }
          );
          const result: RunResult = {
            stdout: exec.stdout,
            stderr: exec.stderr,
            exit_code: exec.exitCode,
            wall_ms: Date.now() - start,
          };
          return {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          };
        } finally {
          await sandbox.kill();
        }
      }
    ),
  ],
});
