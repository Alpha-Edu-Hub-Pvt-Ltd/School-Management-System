const characterGroups = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%^&*'];

function randomIndex(size: number): number {
  const sample = new Uint32Array(1);
  const range = 2 ** 32;
  const limit = range - (range % size);
  do {
    globalThis.crypto.getRandomValues(sample);
  } while (sample[0] >= limit);
  return sample[0] % size;
}

export function generateRandomPassword(length = 10): string {
  const password = characterGroups.map((group) => group[randomIndex(group.length)]);
  const alphabet = characterGroups.join('');
  while (password.length < length) password.push(alphabet[randomIndex(alphabet.length)]);
  for (let index = password.length - 1; index > 0; index--) {
    const swap = randomIndex(index + 1);
    [password[index], password[swap]] = [password[swap], password[index]];
  }
  return password.join('');
}
