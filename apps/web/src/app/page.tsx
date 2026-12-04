import { Suspense } from "react";
import { GuestAssessmentEntry } from "@/components/GuestAssessmentEntry";
import { PredictionForm } from "@/components/PredictionForm";

export default function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <div className="px-4 py-10">
      <main className="mx-auto flex justify-center">
        <GuestAssessmentEntry path="/" searchParams={searchParams}>
          <Suspense>
            <PredictionForm />
          </Suspense>
        </GuestAssessmentEntry>
      </main>
    </div>
  );
}
