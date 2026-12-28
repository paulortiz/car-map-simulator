export class HttpError extends Error {
  constructor(status, detail) {
    super(detail || `The map service answered ${status}`);
    this.status = status;
  }
}

/** There is no drivable way between two places. */
export class NoRoad extends Error {
  constructor() { super('There is no road between these places.'); }
}

export async function getJSON(url, options = {}) {
  const timeout = AbortSignal.timeout(20000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const res = await fetch(url, { ...options, signal });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new HttpError(res.status, body?.error);
  return body;
}
