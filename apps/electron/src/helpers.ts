export function backendBaseUrl(port: number): string {
  return `http://127.0.0.1:${port}`;
}

export async function backendReadyCheck(baseUrl: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await fetchImpl(`${baseUrl}/health`, { signal: AbortSignal.timeout(3000) });
    return r.ok;
  } catch {
    return false;
  }
}