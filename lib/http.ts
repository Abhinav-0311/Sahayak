export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const supplied = new URL(origin);
    const target = new URL(request.url);
    return (
      supplied.protocol === target.protocol &&
      supplied.host === (request.headers.get("host") || target.host)
    );
  } catch {
    return false;
  }
}

export function jsonError(message: string, status: number) {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
