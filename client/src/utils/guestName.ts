const ADJECTIVES = [
  'Swift',
  'Clever',
  'Brave',
  'Neon',
  'Quiet',
  'Pixel',
  'Cosmic',
  'Lucky',
  'Nimble',
  'Sharp',
  'Bold',
  'Bright',
  'Calm',
  'Wild',
  'Fuzzy',
  'Rapid',
];

const NOUNS = [
  'Otter',
  'Falcon',
  'Panda',
  'Fox',
  'Badger',
  'Lynx',
  'Koala',
  'Raven',
  'Tiger',
  'Wolf',
  'Hawk',
  'Gecko',
  'Owl',
  'Orca',
  'Finch',
  'Bison',
];

function generateGuestHandle(): string {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const adj = ADJECTIVES[bytes[0] % ADJECTIVES.length];
  const noun = NOUNS[bytes[1] % NOUNS.length];
  const num = 10 + (bytes[2] % 90);
  return `${adj}${noun}${num}`;
}

/**
 * Returns the logged-in username or a persistent per-tab Reddit-style guest handle.
 */
export function getDisplayUsername(): string {
  const accountName = localStorage.getItem('username');
  if (accountName) return accountName;

  const existing = sessionStorage.getItem('guestUsername');
  if (existing) return existing;

  const generated = generateGuestHandle();
  sessionStorage.setItem('guestUsername', generated);
  return generated;
}
