import type { McpServerConfig } from "@anthropic-ai/claude-agent-sdk";

export const obsidianServer: McpServerConfig = {
  type: "stdio",
  command: "uvx",
  args: ["mcp-obsidian"],
  env: {
    OBSIDIAN_HOST: process.env.OBSIDIAN_HOST ?? "",
    OBSIDIAN_API_KEY: process.env.OBSIDIAN_API_KEY ?? "",
  },
};
