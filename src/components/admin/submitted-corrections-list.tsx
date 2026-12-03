"use client";

import { decideSubmittedCorrections, loadSubmittedCorrections, selectAllSubmittedCorrections } from "@/app/actions/submitted-corrections";
import { AttendanceReviewQueue, type ReviewPage } from "@/components/admin/attendance-review-queue";

export function SubmittedCorrectionsList({ initialPage, initialError }: { initialPage?: ReviewPage; initialError?: string }) {
  return <AttendanceReviewQueue kind="correction" initialPage={initialPage} initialError={initialError}
    loadPage={loadSubmittedCorrections} selectAll={selectAllSubmittedCorrections} decide={decideSubmittedCorrections} />;
}
