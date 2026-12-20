"use client";

import { useState, type FormEvent } from "react";
import {
  GROWTH_CHAT_CONTEXT_TURNS, GROWTH_CHAT_QUESTION_LIMIT, growthChatSources,
  parseGrowthChatBlocks, type GrowthChatTurn,
} from "@/lib/growth-chat-sources";
import { useI18n } from "@/lib/i18n/context";

const COPY = {
  en: {
    intro: "Ask about this child’s growth, measurements, or height estimates. Answers use a small library of pediatric guidance and research.",
    privacy: "The AI provider receives your question, recent replies, and selected height, weight, BMI, age, and prediction values. Messages clear when you leave this page. Leave out names and contact details.",
    starters: ["What can support healthy growth?", "What do the height measurements tell us?", "How should I read the weight trend and BMI?"],
    question: "Your question",
    followUp: "Ask a follow-up",
    send: "Send",
    busy: "Generating an answer…",
    reset: "Clear chat",
    failed: "Couldn’t generate an answer. Try again.",
    access: "Sign in with an active Premium account to continue.",
    limit: "You’ve reached the AI usage limit. Try again later.",
    conversation: "Conversation",
    you: "You",
    assistant: "Growth Chat",
  },
  "zh-CN": {
    intro: "可以询问这个孩子的生长、测量记录或身高估算。回答依据精选的儿科指南和研究。",
    privacy: "AI 服务会收到你的问题、近期对话以及部分身高、体重、BMI、年龄和预测数据。离开此页后对话会清除。请勿输入姓名和联系方式。",
    starters: ["怎样支持健康生长？", "这些身高记录说明了什么？", "如何解读体重趋势和 BMI？"],
    question: "你的问题",
    followUp: "继续提问",
    send: "发送",
    busy: "正在生成回答…",
    reset: "清除对话",
    failed: "暂时无法生成回答，请重试。",
    access: "请登录有高级版权限的账户后继续。",
    limit: "已达到 AI 使用上限，请稍后再试。",
    conversation: "对话",
    you: "你",
    assistant: "生长问答",
  },
} as const;

export function GrowthChat({ childId }: { childId: string }) {
  const { locale } = useI18n();
  const copy = COPY[locale];
  const [turns, setTurns] = useState<GrowthChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");

  async function send(value: string) {
    const question = value.trim();
    if (pending || !question || question.length > GROWTH_CHAT_QUESTION_LIMIT) return;
    setPending(question);
    setDraft("");
    setError("");
    try {
      const response = await fetch(`/api/billing/growth-chat/${encodeURIComponent(childId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, history: turns.slice(-GROWTH_CHAT_CONTEXT_TURNS) }),
      });
      if (!response.ok) {
        setError(response.status === 429 ? copy.limit :
          response.status === 401 || response.status === 403 ? copy.access : copy.failed);
        setDraft(question);
        return;
      }
      const answer = parseGrowthChatBlocks((await response.json())?.blocks);
      if (!answer) throw new Error("Invalid answer");
      setTurns(previous => [...previous, { question, answer }]);
    } catch {
      setError(copy.failed);
      setDraft(question);
    } finally {
      setPending("");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(draft);
  }

  return (
    <div className="space-y-5">
      <p>{copy.intro}</p>
      <p className="text-sm text-text-secondary">{copy.privacy}</p>
      {!turns.length && !pending && (
        <div className="flex flex-wrap gap-2">
          {copy.starters.map(question => (
            <button key={question} type="button" onClick={() => void send(question)}
              className="rounded-lg border border-border px-3 py-2 text-sm text-primary-700 hover:border-primary-500">
              {question}
            </button>
          ))}
        </div>
      )}
      <div role="log" aria-label={copy.conversation} className="space-y-4">
        {turns.map((turn, index) => (
          <div className="space-y-3" key={index}>
            <div className="ml-auto max-w-[90%] rounded-lg border border-border p-3">
              <p className="text-xs font-semibold">{copy.you}</p>
              <p className="whitespace-pre-wrap break-words">{turn.question}</p>
            </div>
            <div className="space-y-3 rounded-lg bg-surface p-4">
              <p className="text-xs font-semibold">{copy.assistant}</p>
              {turn.answer.map((block, blockIndex) => (
                <div key={blockIndex} className="space-y-1">
                  <p className="whitespace-pre-wrap break-words">{block.text}</p>
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-primary-700">
                    {block.sources.map(id => (
                      <li key={id}>
                        <a href={growthChatSources[id].url} target="_blank" rel="noreferrer"
                          className="underline underline-offset-2">
                          {growthChatSources[id].title} · {growthChatSources[id].publisher}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        ))}
        {pending && <div><p className="whitespace-pre-wrap break-words">{pending}</p><p role="status">{copy.busy}</p></div>}
      </div>
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      <form className="space-y-2" onSubmit={submit}>
        <label htmlFor="growth-chat-question" className="block text-sm font-medium">{turns.length ? copy.followUp : copy.question}</label>
        <textarea id="growth-chat-question" rows={3} required maxLength={GROWTH_CHAT_QUESTION_LIMIT}
          className="w-full rounded-lg border border-border bg-surface px-3 py-2"
          value={draft} onChange={event => setDraft(event.target.value)} disabled={Boolean(pending)} />
        <div className="flex items-center gap-4">
          <button type="submit" disabled={!draft.trim() || Boolean(pending)}
            className="rounded-md bg-primary-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{copy.send}</button>
          {turns.length > 0 && (
            <button type="button" disabled={Boolean(pending)} onClick={() => { setTurns([]); setDraft(""); setError(""); }}
              className="text-sm underline underline-offset-2 disabled:opacity-60">{copy.reset}</button>
          )}
        </div>
      </form>
    </div>
  );
}
