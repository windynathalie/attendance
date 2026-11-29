import { NextResponse, type NextRequest } from "next/server";
import { AuthorizationGuardError, requireAdmin } from "@/lib/auth/guards";

const workerStatuses = ["active", "pending", "deactivated", "rejected", "deleted"] as const;
const pageSize = 10;

type WorkerStatus = typeof workerStatuses[number];

export async function POST(request: NextRequest, context: { params: Promise<{ status: string }> }) {
  const { status: requestedStatus } = await context.params;
  if (!workerStatuses.includes(requestedStatus as WorkerStatus)) {
    return NextResponse.json({ error: "Unknown worker status." }, { status: 404 });
  }

  let body: { page?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const page = body.page;
  if (typeof page !== "number" || !Number.isSafeInteger(page) || page < 1 || page > 100_000) {
    return NextResponse.json({ error: "Page must be a positive integer." }, { status: 400 });
  }

  try {
    const { client } = await requireAdmin();
    const fetchPage = (targetPage: number) => client.from("workers")
      .select("id, full_name, normalized_email, status, worker_type, created_at", { count: "exact" })
      .eq("status", requestedStatus)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range((targetPage - 1) * pageSize, targetPage * pageSize - 1);
    let requestedPage = page;
    let result = await fetchPage(requestedPage);

    if (result.error) {
      return NextResponse.json({ error: "Could not load workers for this status." }, { status: 500 });
    }

    const total = result.count ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    if (requestedPage > pageCount) {
      requestedPage = pageCount;
      result = await fetchPage(requestedPage);
      if (result.error) {
        return NextResponse.json({ error: "Could not load workers for this status." }, { status: 500 });
      }
    }
    return NextResponse.json({
      status: requestedStatus,
      page: requestedPage,
      pageCount,
      count: total,
      workers: result.data ?? [],
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationGuardError) {
      const status = error.code === "admin_required" ? 403 : 401;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: "Could not load the worker directory." }, { status: 500 });
  }
}
