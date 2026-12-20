import { cookies } from "next/headers";
import { LOCALE_COOKIE, resolveLocale } from "@notch/core";
import { requireDbUser } from "@/lib/auth";
import { getSandboxBilling, hasSandboxPremium } from "@/lib/billing";
import { readGrowthChatContext } from "@/lib/growth-chat-context";
import {
  GROWTH_CHAT_CONTEXT_TURNS, GROWTH_CHAT_QUESTION_LIMIT, parseGrowthChatBlocks, type GrowthChatTurn,
} from "@/lib/growth-chat-sources";
import { answerGrowthChat } from "@/lib/llm-predictor";
import { getOwnedChild } from "@/lib/owned-child";
import { enforceLlmLimit } from "@/lib/prediction-limits";

function validQuestion(value: unknown): value is string {
  return typeof value === "string" && value.length <= GROWTH_CHAT_QUESTION_LIMIT && Boolean(value.trim());
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const billing = getSandboxBilling();
  if (!billing) return new Response(null, { status: 404 });
  if (request.headers.get("origin") !== billing.origin) return new Response(null, { status: 403 });
  const { user, errorResponse } = await requireDbUser();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const child = await getOwnedChild(user.id, id);
    if (!child) return new Response(null, { status: 404 });
    if (!await hasSandboxPremium(user.id)) return new Response(null, { status: 403 });
    const body = await request.json().catch(() => null);
    if (!validQuestion(body?.question) || !Array.isArray(body.history) ||
        body.history.length > GROWTH_CHAT_CONTEXT_TURNS) return new Response(null, { status: 400 });
    const history: GrowthChatTurn[] = [];
    for (const turn of body.history) {
      const answer = parseGrowthChatBlocks(turn?.answer);
      if (!validQuestion(turn?.question) || !answer) return new Response(null, { status: 400 });
      history.push({ question: turn.question.trim(), answer });
    }
    if (!process.env.OPENAI_API_KEY) return new Response(null, { status: 503 });
    const limited = await enforceLlmLimit(request);
    if (limited) return limited;

    const locale = resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);
    const context = await readGrowthChatContext(child);
    const blocks = await answerGrowthChat({ locale, context, history, question: body.question.trim() });
    return Response.json({ blocks }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 502 });
  }
}
