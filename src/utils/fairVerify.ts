/**
 * Independent browser-side SHA-256 Provably Fair verification using Web Crypto API.
 * Proves that SHA-256(serverSeed + ":" + deckOrder) matches the commitHash announced BEFORE cards were played.
 */
export async function verifyProvablyFairHash(
  commitHash: string,
  serverSeed: string,
  deckOrder: string
): Promise<{ verified: boolean; computedHash: string }> {
  const payload = `${serverSeed}:${deckOrder}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(payload);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const computedHash = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  return {
    verified: computedHash.toLowerCase() === commitHash.toLowerCase(),
    computedHash,
  };
}
