const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const ALPHABET = LETTERS + DIGITS;

/**
 * Generates a 6-character uppercase alphanumeric room code
 * guaranteed to contain both letters and numbers (e.g. "K7P9A2").
 */
export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length + 4);
  crypto.getRandomValues(bytes);

  const chars: string[] = [
    LETTERS[bytes[0] % LETTERS.length],
    DIGITS[bytes[1] % DIGITS.length],
  ];

  for (let i = 2; i < length; i++) {
    chars.push(ALPHABET[bytes[i] % ALPHABET.length]);
  }

  // Fisher-Yates shuffle using remaining random bytes
  for (let i = chars.length - 1; i > 0; i--) {
    const j = bytes[length + (i % 4)] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}
