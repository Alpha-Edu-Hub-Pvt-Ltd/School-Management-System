export function requireSigningSecret(name: 'JWT_SECRET' | 'SESSION_SECRET'): string {
  const secret = (name === 'JWT_SECRET' ? process.env.JWT_SECRET : process.env.SESSION_SECRET)?.trim();
  if (!secret || secret.length < 32 || secret.startsWith('replace-with-')) {
    throw new Error(`${name} must be set to a random secret of at least 32 characters`);
  }
  return secret;
}
