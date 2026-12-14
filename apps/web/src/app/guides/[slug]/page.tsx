import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LOCALE_COOKIE, resolveLocale } from "@notch/core";
import { growthGuides, guideLabels } from "@/lib/growth-guides";

type GuidePageProps = { params: Promise<{ slug: string }> };

async function readGuide(params: GuidePageProps["params"]) {
  const { slug } = await params;
  const guide = growthGuides.find((entry) => entry.slug === slug);
  if (!guide) notFound();

  const locale = resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  return { guide, locale, copy: guide.copy[locale] };
}

export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  const { guide, copy } = await readGuide(params);
  return {
    title: `${copy.title} | Heightmaxxing AI`,
    description: copy.description,
    alternates: { canonical: `https://www.heightmaxxing-ai.app/guides/${guide.slug}` },
  };
}

export default async function GuidePage({ params }: GuidePageProps) {
  const { guide, locale, copy } = await readGuide(params);
  const labels = guideLabels[locale];
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:py-16">
      <Link href="/#growth-guides" className="text-sm font-medium underline underline-offset-2">
        {labels.home}
      </Link>
      <article className="mt-5 rounded-2xl border border-border bg-surface p-6 sm:p-10">
        <h1 className="text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">{copy.title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-text-secondary">{copy.description}</p>
        {copy.sections.map(([heading, body]) => (
          <section key={heading} className="mt-8">
            <h2 className="text-xl font-semibold text-text-primary">{heading}</h2>
            <p className="mt-2 leading-relaxed text-text-secondary">{body}</p>
          </section>
        ))}
        {guide.source && (
          <p className="mt-8 text-sm">
            <a href={guide.source.url} className="underline underline-offset-2">{guide.source.label}</a>
          </p>
        )}
      </article>
      <nav aria-label={labels.more} className="mt-8">
        <h2 className="text-lg font-semibold text-text-primary">{labels.more}</h2>
        <ul className="mt-3 space-y-2">
          {growthGuides.filter((entry) => entry.slug !== guide.slug).map((entry) => (
            <li key={entry.slug}>
              <Link href={`/guides/${entry.slug}`} className="underline underline-offset-2">
                {entry.copy[locale].title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Link href="/assessment" className="mt-8 inline-block rounded-lg bg-primary-700 px-5 py-3 font-semibold text-white hover:bg-primary-800">
        {labels.assessment}
      </Link>
    </main>
  );
}
