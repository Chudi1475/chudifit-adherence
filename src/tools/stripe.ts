import Stripe from "stripe";
import { z } from "zod";
import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "", {
  apiVersion: "2024-10-28.acacia" as Stripe.LatestApiVersion,
  maxNetworkRetries: 3,
});

export const stripeServer = createSdkMcpServer({
  name: "stripe",
  version: "1.0.0",
  tools: [
    tool(
      "active_subscriptions",
      "Active subscriptions with customer name + email, paged.",
      { limit: z.number().int().min(1).max(100).default(100) },
      async ({ limit }) => {
        const subs: { id: string; customer_name: string; email: string; status: string; created: number }[] = [];
        for await (const sub of stripe.subscriptions.list({
          status: "active",
          limit,
          expand: ["data.customer"],
        })) {
          const customer = sub.customer as Stripe.Customer;
          subs.push({
            id: sub.id,
            customer_name: customer.name ?? "",
            email: customer.email ?? "",
            status: sub.status,
            created: sub.created,
          });
        }
        return {
          content: [{ type: "text", text: JSON.stringify(subs, null, 2) }],
        };
      }
    ),

    tool(
      "recent_invoice_failures",
      "Invoices that failed in the last N days, by customer.",
      { days: z.number().int().min(1).max(90).default(30) },
      async ({ days }) => {
        const cutoff = Math.floor(Date.now() / 1000) - days * 86400;
        const failures: { customer: string; amount_usd: number; created: number; reason: string }[] = [];
        for await (const inv of stripe.invoices.list({
          status: "open",
          created: { gte: cutoff },
          limit: 100,
        })) {
          if (inv.attempt_count > 0) {
            failures.push({
              customer:
                typeof inv.customer === "string"
                  ? inv.customer
                  : (inv.customer?.id ?? "unknown"),
              amount_usd: Math.round((inv.amount_due ?? 0) / 100),
              created: inv.created,
              reason: inv.last_finalization_error?.message ?? "unpaid",
            });
          }
        }
        return {
          content: [{ type: "text", text: JSON.stringify(failures, null, 2) }],
        };
      }
    ),
  ],
});
