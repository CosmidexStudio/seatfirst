/** "SF-7KQ2MF": no 0/O or 1/I, so it reads well aloud. */
export function bookingReference(random: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += alphabet[Math.floor(random() * alphabet.length)];
  return `SF-${code}`;
}
