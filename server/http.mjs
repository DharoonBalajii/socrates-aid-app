// Small helpers for requests and answers.
export class Problem extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function readJson(req, limit) {
  if (Number(req.headers['content-length']) > limit) throw new Problem(413, 'too_large', 'That file is too big.');
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > limit) throw new Problem(413, 'too_large', 'That file is too big.');
    parts.push(part);
  }
  if (size === 0) return {};
  let value;
  try {
    value = JSON.parse(Buffer.concat(parts).toString());
  } catch {
    // answered below
  }
  if (typeof value !== 'object' || value === null) throw new Problem(400, 'bad_json', 'That request could not be read.');
  return value;
}

// Allows `max` calls for each key in a window of time.
export function limiter(max, seconds) {
  const seen = new Map();
  setInterval(() => {
    for (const [key, entry] of seen) if (entry.until < Date.now()) seen.delete(key);
  }, 60_000).unref();
  return (key) => {
    let entry = seen.get(key);
    if (!entry || entry.until < Date.now()) seen.set(key, (entry = { count: 0, until: Date.now() + seconds * 1000 }));
    if (++entry.count > max) throw new Problem(429, 'over_request_rate_limit', 'Too many tries. Wait a few minutes.');
  };
}
