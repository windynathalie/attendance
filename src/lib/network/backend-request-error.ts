export type BackendRequestFailure = "offline" | "timeout";

const backendRequestMessages: Record<BackendRequestFailure, string> = {
  offline: "No internet connection. Check your connection and try again.",
  timeout: "Internet is too slow. Please try again.",
};

export class BackendRequestError extends Error {
  readonly failure: BackendRequestFailure;

  constructor(failure: BackendRequestFailure) {
    super(backendRequestMessages[failure]);
    this.name = "BackendRequestError";
    this.failure = failure;
  }
}

export function getBackendRequestErrorMessage(error: unknown): string | undefined {
  if (error instanceof BackendRequestError) return error.message;
  if (typeof error === "object" && error !== null && "name" in error && "message" in error
    && error.name === "AuthRetryableFetchError" && typeof error.message === "string"
    && Object.values(backendRequestMessages).includes(error.message)) {
    return error.message;
  }
  return undefined;
}

export function createBackendFetch(
  fetchImplementation: typeof fetch,
  isOffline: () => boolean = () => false,
  testDelayMs: number | ((input: RequestInfo | URL, init?: RequestInit) => number) = 0,
): typeof fetch {
  return async (input, init) => {
    if (isOffline()) throw new BackendRequestError("offline");

    const requestSignal = input instanceof Request ? input.signal : undefined;
    const sourceSignal = init?.signal ?? requestSignal;
    const controller = new AbortController();
    let didTimeout = false;
    let timeoutId!: ReturnType<typeof setTimeout>;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        didTimeout = true;
        controller.abort();
        reject(new BackendRequestError("timeout"));
      }, 60_000);
    });
    const forwardAbort = () => controller.abort(sourceSignal?.reason);

    if (sourceSignal?.aborted) forwardAbort();
    else sourceSignal?.addEventListener("abort", forwardAbort, { once: true });

    try {
      const requestPromise = (async () => {
        const delayMs = typeof testDelayMs === "function" ? testDelayMs(input, init) : testDelayMs;
        if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
        return fetchImplementation(input, { ...init, signal: controller.signal });
      })();
      return await Promise.race([requestPromise, timeoutPromise]);
    } catch (error) {
      if (didTimeout) throw new BackendRequestError("timeout");
      if (isOffline() || error instanceof TypeError) throw new BackendRequestError("offline");
      throw error;
    } finally {
      clearTimeout(timeoutId);
      sourceSignal?.removeEventListener("abort", forwardAbort);
    }
  };
}
