export function sanitizeUrlForLogs(raw?: string): string {
  if (!raw) return '<empty>';

  try {
    const url = new URL(raw);
    if (url.password) url.password = '****';
    return url.toString();
  } catch {
    // Fallback: best-effort redact `:password@` patterns
    return raw.replace(/:([^:@/]+)@/g, ':****@');
  }
}

