"use client";

import Script from "next/script";
import { useRef } from "react";

export function DisplayAd({ publisher, slot }: { publisher: string; slot: string }) {
  const requested = useRef(false);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-10">
      <ins
        className="adsbygoogle block"
        data-ad-client={publisher}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
      <Script
        src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${publisher}`}
        crossOrigin="anonymous"
        onReady={() => {
          if (requested.current) return;
          requested.current = true;
          const page = window as Window & { adsbygoogle?: object[] };
          (page.adsbygoogle ??= []).push({});
        }}
      />
    </div>
  );
}
