/**
 * Structured server-side error logging. Never log request bodies, headers,
 * tokens, PINs, passwords, emails, or other PII/secrets here — only the route,
 * organization id (an opaque tenant id, when already known), and the error
 * name/message. Error messages from the database layer can contain constraint
 * details, so they stay server-side and are never returned to clients.
 *
 * Sentry is intentionally not a hard dependency. To enable it later, install
 * @sentry/nextjs, gate initialisation on SENTRY_DSN, and forward the same
 * redacted fields from logRouteError (see docs/backup-and-restore.md).
 */
export function logRouteError(route: string, err: unknown, organizationId?: string): void {
  const name = err instanceof Error ? err.name : "UnknownError";
  const message = err instanceof Error ? err.message : "Non-Error thrown";
  console.error(
    JSON.stringify({
      level: "error",
      event: "api_route_error",
      route,
      ...(organizationId ? { organizationId } : {}),
      errorName: name,
      errorMessage: message.slice(0, 500),
      at: new Date().toISOString(),
    })
  );
}
