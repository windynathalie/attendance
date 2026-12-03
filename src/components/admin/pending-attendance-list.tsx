"use client";

import { decidePendingAttendance, loadPendingAttendance, selectAllPendingAttendance } from "@/app/actions/pending-attendance";
import { AttendanceReviewQueue, type ReviewPage } from "@/components/admin/attendance-review-queue";

type PendingPage = NonNullable<Awaited<ReturnType<typeof loadPendingAttendance>>["page"]>;

function toReviewPage(page: PendingPage): ReviewPage {
  return {
    page: page.page,
    pageCount: page.pageCount,
    totalItems: page.totalClocks,
    rows: page.rows.map((day) => {
      const date = new Intl.DateTimeFormat("id-ID", {
        timeZone: day.clock_in_at ? day.work_timezone : "UTC", day: "2-digit", month: "long", year: "numeric",
      }).format(new Date(day.clock_in_at ?? `${day.work_date}T00:00:00Z`));
      const items = (["clock_in", "clock_out"] as const).flatMap((clock) => {
        const isIn = clock === "clock_in";
        const timestamp = isIn ? day.clock_in_at : day.clock_out_at;
        const eligible = isIn ? day.in_pending : day.out_pending;
        const evidence = day.evidence.find((item) => item.clock === clock);
        if (!eligible || !timestamp || !evidence) return [];
        const time = new Intl.DateTimeFormat("en-GB", {
          timeZone: day.work_timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
        }).format(new Date(timestamp)).replace(":", ".");
        return [{
          key: `${day.id}/${clock}`,
          label: isIn ? "Detail Clock In" : "Detail Clock Out",
          time,
          evidenceUrl: evidence.url,
        }];
      });
      return { id: day.id, workerId: day.worker_id, name: day.full_name, date, items };
    }),
  };
}

async function loadPage(number: number) {
  const result = await loadPendingAttendance(number);
  return { page: result.page && toReviewPage(result.page), error: result.error };
}

export function PendingAttendanceList({ initialPage, initialError }: { initialPage?: PendingPage; initialError?: string }) {
  return <AttendanceReviewQueue kind="clock" initialPage={initialPage && toReviewPage(initialPage)} initialError={initialError}
    loadPage={loadPage} selectAll={selectAllPendingAttendance} decide={decidePendingAttendance} />;
}
