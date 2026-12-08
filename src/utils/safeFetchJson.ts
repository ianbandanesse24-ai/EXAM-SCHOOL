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
      throw new Error('Ukuran file atau permintaan terlalu besar untuk diproses server (maksimal 50 MB).');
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
