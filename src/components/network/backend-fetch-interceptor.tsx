"use client";

import { useEffect } from "react";
import { createBackendFetch } from "@/lib/network/backend-request-error";

const INTERCEPTOR_MARKER = "__attendanceBackendFetchInterceptorInstalled" as const;
type MarkedFetch = typeof fetch & { [INTERCEPTOR_MARKER]?: boolean };

function isBackendRequest(input: RequestInfo | URL, init?: RequestInit) {
  const request = input instanceof Request ? input : undefined;
  const url = new URL(request?.url ?? String(input), window.location.origin);
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
  return url.origin !== window.location.origin || url.pathname.startsWith("/api/") || method !== "GET";
}

export function BackendFetchInterceptor() {
  useEffect(() => {
    const originalFetch = window.fetch;
    if ((originalFetch as MarkedFetch)[INTERCEPTOR_MARKER]) return;

    const testDelayMs = process.env.NODE_ENV === "development"
      ? Number(process.env.NEXT_PUBLIC_BACKEND_TEST_DELAY_MS ?? "0")
      : 0;
    const validTestDelayMs = Number.isFinite(testDelayMs) ? Math.max(0, testDelayMs) : 0;
    const interceptedFetch = createBackendFetch(
      originalFetch.bind(window),
      () => navigator.onLine === false,
      (input, init) => isBackendRequest(input, init) ? validTestDelayMs : 0,
    );

    Object.defineProperty(interceptedFetch, INTERCEPTOR_MARKER, { value: true });
    window.fetch = interceptedFetch;

    return () => {
      if (window.fetch === interceptedFetch) window.fetch = originalFetch;
    };
  }, []);

  return null;
}
