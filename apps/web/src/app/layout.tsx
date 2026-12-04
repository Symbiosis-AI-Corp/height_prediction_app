import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ClerkProvider } from "@clerk/nextjs";
import { enUS, zhCN } from "@clerk/localizations";
import { Geist, Geist_Mono } from "next/font/google";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import {
  LOCALE_COOKIE,
  UNITS_COOKIE,
  resolveLocale,
  resolveUnitSystem,
} from "@notch/core";
import { LocaleProvider } from "@/lib/i18n/context";
import { UnitsProvider } from "@/lib/units/context";
import { getDictionary } from "@notch/core";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

async function readLocale() {
  const cookieStore = await cookies();
  return resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value);
}

async function readUnits() {
  const cookieStore = await cookies();
  return resolveUnitSystem(cookieStore.get(UNITS_COOKIE)?.value);
}

/**
 * Clerk renders its own UI — the user menu, sign-in modal, "Manage account",
 * "Sign out" — from its own string catalogue, so our dictionaries do not reach
 * it. These prebuilt bundles cover those components.
 *
 * Passed from the server layout, which means Clerk's language follows the same
 * cookie as the rest of the UI. The language toggle calls `router.refresh()` so
 * this re-resolves when the user switches, rather than staying stale until the
 * next full page load.
 */
const CLERK_LOCALIZATIONS = {
  en: enUS,
  "zh-CN": zhCN,
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = getDictionary(await readLocale());

  return {
    title: t.metadata.title,
    description: t.metadata.description,
  };
}

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await readLocale();
  const units = await readUnits();

  return (
    <ClerkProvider localization={CLERK_LOCALIZATIONS[locale]}>
      <html
        lang={locale}
        className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      >
        <body className="min-h-full flex flex-col bg-canvas">
          <LocaleProvider initialLocale={locale}>
            <UnitsProvider initialUnits={units}>
              <Header />
              {children}
              <Footer />
            </UnitsProvider>
          </LocaleProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
