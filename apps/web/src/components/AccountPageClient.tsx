"use client";

import { useState } from "react";
import { useClerk } from "@clerk/nextjs";

import { deleteAccount } from "@notch/core";
import { useI18n } from "@/lib/i18n/context";
import { displayError } from "@notch/core";
import { ParentDefaultsForm } from "@/components/ParentDefaultsForm";

const PREMIUM_COPY = {
  en: {
    title: "Premium subscription",
    free: "All features are currently available for free.",
    active: "Active · Stripe sandbox",
    inactive: "No active Premium subscription",
    disabled: "Premium subscriptions are currently unavailable.",
    unavailable: "Couldn’t check your subscription status. Refresh to try again.",
    subscribe: "Subscribe to Premium (test mode)",
    sandbox: "Stripe test checkout uses test payment details.",
    pending: "Stripe is confirming your subscription. Refresh this page in a moment.",
  },
  "zh-CN": {
    title: "高级版订阅",
    free: "目前所有功能均可免费使用。",
    active: "已开通 · Stripe 测试环境",
    inactive: "暂无有效的高级版订阅",
    disabled: "暂时无法订阅高级版。",
    unavailable: "无法查询订阅状态，请刷新后重试。",
    subscribe: "订阅高级版（测试模式）",
    sandbox: "Stripe 测试结账使用测试付款信息。",
    pending: "Stripe 正在确认订阅，请稍后刷新此页面。",
  },
} as const;

export function AccountPageClient({ premiumStatus, checkoutReturned }: {
  premiumStatus: "free" | "active" | "inactive" | "disabled" | "unavailable";
  checkoutReturned: boolean;
}) {
  const { t, locale } = useI18n();
  const premium = PREMIUM_COPY[locale];
  const { signOut } = useClerk();
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmed =
    confirmation.trim().toUpperCase() === t.account.confirmWord.toUpperCase();

  async function handleDelete() {
    if (!confirmed) return;
    setDeleting(true);
    setError(null);

    try {
      await deleteAccount();
      // The Clerk user no longer exists, so the local session has to be cleared
      // too — otherwise the app keeps rendering as if signed in until the stale
      // token is rejected.
      await signOut({ redirectUrl: "/" });
    } catch (err) {
      setError(displayError(err, t.account.failed));
      setDeleting(false);
    }
  }

  return (
    <div className="w-full max-w-lg space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-text-primary">
          {t.account.title}
        </h1>
        <p className="text-sm text-text-secondary">{t.account.subtitle}</p>
      </header>

      <section id="premium" className="space-y-3 rounded-lg border border-border bg-surface p-5"
        aria-labelledby="premium-heading">
        <h2 id="premium-heading" className="text-sm font-medium text-text-primary">{premium.title}</h2>
        <p className="text-sm text-text-secondary">{premium[premiumStatus]}</p>
        {premiumStatus === "inactive" && (checkoutReturned ? (
          <p role="status" className="text-sm text-text-secondary">{premium.pending}</p>
        ) : (
          <form action="/api/billing/checkout" method="post" className="space-y-2">
            <button type="submit" className="rounded-md bg-primary-700 px-4 py-2 text-sm font-medium text-white">
              {premium.subscribe}
            </button>
            <p className="text-xs text-text-secondary">{premium.sandbox}</p>
          </form>
        ))}
      </section>

      {/*
        Collected at sign-up, but that step is skippable and people move house,
        remeasure, or simply change their mind — so the same values have to be
        reachable afterwards. Placed above the danger zone so the destructive
        control stays last on the page.
      */}
      <section className="space-y-4 rounded-lg border border-border bg-surface p-5">
        <div className="space-y-1">
          <h2 className="text-sm font-medium text-text-primary">
            {t.parents.legend}
          </h2>
          <p className="text-sm text-text-secondary">{t.parents.accountHelp}</p>
        </div>
        <ParentDefaultsForm />
      </section>

      <section className="space-y-4 rounded-lg border border-danger-600/20 bg-surface p-5">
        <h2 className="text-sm font-medium text-danger-700">
          {t.account.dangerHeading}
        </h2>
        <p className="text-sm text-text-secondary">{t.account.dangerBody}</p>

        <label className="block space-y-1">
          <span className="text-sm text-text-secondary">
            {t.account.confirmPrompt(t.account.confirmWord)}
          </span>
          <input
            type="text"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder={t.account.confirmPlaceholder}
            autoComplete="off"
            disabled={deleting}
            className="w-full rounded-md border border-border px-3 py-2 text-sm"
          />
        </label>

        {error && (
          <p className="rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-700">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleDelete}
          disabled={!confirmed || deleting}
          className="rounded-md bg-danger-600 px-4 py-2 text-sm font-medium text-white hover:bg-danger-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {deleting ? t.account.deleting : t.account.deleteButton}
        </button>
      </section>
    </div>
  );
}
