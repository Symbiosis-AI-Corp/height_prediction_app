import { BirthPredictionClient } from "@/components/BirthPredictionClient";
import { GuestAssessmentEntry } from "@/components/GuestAssessmentEntry";

export default function BirthPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <div className="px-4 py-10">
      <main className="mx-auto flex justify-center">
        <GuestAssessmentEntry path="/birth" searchParams={searchParams}>
          <BirthPredictionClient />
        </GuestAssessmentEntry>
      </main>
    </div>
  );
}
