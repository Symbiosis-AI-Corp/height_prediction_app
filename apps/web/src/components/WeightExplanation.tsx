"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/context";

export function WeightExplanation({ childId }: { childId: string }) {
  const { locale } = useI18n();
  const chinese = locale === "zh-CN";
  const [busy, setBusy] = useState(false);
  const [explanation, setExplanation] = useState("");
  const [error, setError] = useState("");

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/billing/weight-explanation/${encodeURIComponent(childId)}`, { method: "POST" });
      if (response.status === 429) {
        setError(chinese ? "已达到 AI 使用上限，请稍后再试。" : "You’ve reached the AI usage limit. Try again later.");
        return;
      }
      if (!response.ok) throw new Error("Explanation unavailable");
      const result = await response.json();
      setExplanation(result.explanation);
    } catch {
      setError(chinese ? "暂时无法生成解读，请稍后再试。" : "The explanation is temporarily unavailable. Try again later.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {explanation ? <p aria-live="polite">{explanation}</p> : (
        <>
          <p className="text-sm text-text-secondary">
            {chinese ? "生成解读时，仅将计算所得的体重变化和 BMI 筛查结果发送给 AI 服务。" :
              "Generating an explanation sends the calculated weight change and BMI screening results to the AI provider."}
          </p>
          <button type="button" onClick={generate} disabled={busy}
            className="rounded-md bg-primary-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
            {busy ? (chinese ? "生成中…" : "Generating…") : (chinese ? "生成 AI 解读" : "Generate AI explanation")}
          </button>
        </>
      )}
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    </div>
  );
}
