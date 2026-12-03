import type { ReactNode } from "react";

export function PredictionIntro({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string;
  subtitle: string;
  badge?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="prediction-intro relative self-start overflow-hidden rounded-xl bg-primary-900 px-6 py-7 text-neutral-0 shadow-lg sm:p-8 lg:sticky lg:top-24">
      <div className="relative flex flex-col items-start gap-4">
        <h1 className="text-3xl leading-[1.1] font-bold tracking-tight text-balance sm:text-4xl lg:text-[2.75rem]">
          {title}
        </h1>
        <p className="max-w-prose leading-relaxed text-primary-100">{subtitle}</p>
        {badge}
        {children}
      </div>
      <div className="prediction-ruler" aria-hidden="true" />
    </header>
  );
}
