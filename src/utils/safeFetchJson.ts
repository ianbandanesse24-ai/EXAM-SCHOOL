/**
 * Returns true if an error is a browser network/CORS/reset error from window.fetch.
 */
export function isNetworkFetchError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '');
  return (
    err instanceof TypeError ||
    /failed to fetch|networkerror|load failed|network request failed|err_connection/i.test(msg)
  );
}

export interface SafeFetchOptions {
  /** Number of automatic retries on transient network resets (default: 1) */
  retries?: number;
  /** Delay before retry in ms (default: 700) */
  retryDelayMs?: number;
  /** Optional custom friendly error message if all retries fail at network layer */
  networkErrorMessage?: string;
}

/**
 * Resilient wrapper around window.fetch that retries transient connection drops
 * (e.g. dev server restart or keep-alive socket reset) and translates raw
 * "Failed to fetch" errors into clear, actionable Indonesian messages.
 */
export async function safeFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  options?: SafeFetchOptions
): Promise<Response> {
  const maxRetries = Math.max(0, options?.retries ?? 1);
  const retryDelayMs = options?.retryDelayMs ?? 700;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const startedAt = Date.now();
    try {
      return await fetch(input, init);
    } catch (err) {
      lastError = err;
      const elapsed = Date.now() - startedAt;
      // Only retry transient network drops that failed quickly (< 8s) and weren't explicitly aborted
      const aborted = Boolean((init?.signal as AbortSignal | undefined)?.aborted);
      if (attempt < maxRetries && !aborted && isNetworkFetchError(err) && elapsed < 8000) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (attempt + 1)));
        continue;
      }
      break;
    }
  }

  if (isNetworkFetchError(lastError)) {
    throw new Error(
      options?.networkErrorMessage ||
        'Koneksi ke server terputus sementara (jaringan tidak stabil atau server sedang memuat ulang). Silakan coba lagi beberapa detik lagi.'
    );
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError || 'Permintaan jaringan gagal.'));
}

/**
 * Safely parses a Fetch Response body as JSON.
 * Prevents `SyntaxError: Unexpected token '<', "<!doctype "... is not valid JSON`
 * when a backend, reverse proxy, or SPA fallback returns an HTML document
 * (e.g., 413 Payload Too Large, 502/504 Gateway Error, 404 index.html fallback).
 */
export async function safeParseResponseJson<T = any>(res: Response): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();
  const contentType = (res.headers.get('content-type') || '').toLowerCase();

  const looksLikeHtml =
    trimmed.startsWith('<!') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<HTML') ||
    (contentType.includes('text/html') && !trimmed.startsWith('{') && !trimmed.startsWith('['));

  if (looksLikeHtml) {
    if (res.status === 413) {
      throw new Error('Ukuran file atau permintaan terlalu besar untuk diproses server (maksimal 25 MB).');
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error('Server sedang sibuk atau waktu tunggu habis (Gateway Timeout). Silakan coba sesaat lagi.');
    }
    if (res.status === 404) {
      throw new Error('Endpoint layanan server tidak ditemukan (404).');
    }
    throw new Error(
      'Server merespons dengan halaman HTML, bukan data JSON. Pastikan server backend aktif atau ulangi tindakan beberapa saat lagi.'
    );
  }

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(`Permintaan gagal (${res.status} ${res.statusText || 'Error'}).`);
    }
    return {} as T;
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(
      res.ok
        ? 'Format respons server bukan JSON yang valid.'
        : `Terjadi kesalahan server (${res.status}): ${trimmed.slice(0, 140)}`
    );
  }
}
