import jwt from 'jsonwebtoken';

export function signToken(userId: string, secret: string, expiresIn: `${number}${'s' | 'm' | 'h' | 'd'}` = '1h') {
  return jwt.sign({}, secret, { subject: userId, expiresIn, algorithm: 'HS256' });
}

export function verifyToken(token: string, secret: string): string | null {
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}
