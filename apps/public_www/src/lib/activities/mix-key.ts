/**
 * SHA-256 hex of an activity id. Matches PostgreSQL
 * `encode(digest(id::text, 'sha256'), 'hex')` and Python
 * `hashlib.sha256` for the ASCII UUID string. The digest only orders
 * search rows. Staging pages are https or localhost, so
 * `crypto.subtle.digest` is available.
 */
export async function activityMixKey(activityId: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(activityId),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
