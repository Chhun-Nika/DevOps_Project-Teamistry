import { timingSafeEqual } from 'node:crypto';

import jwt from 'jsonwebtoken';
import { z } from 'zod';

export function readAccessSubject(authorization: string | undefined) {
  const token = authorization?.match(/^Bearer (\S+)$/i)?.[1];
  const secret = process.env.JWT_SECRET;
  if (!token || !secret || secret.startsWith('replace-with-') || Buffer.byteLength(secret.trim()) < 32) return;

  try {
    const claims = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof claims === 'string' || claims.tokenUse !== 'access' || typeof claims.exp !== 'number') return;

    const subject = z.uuid().safeParse(claims.sub);
    return subject.success ? subject.data : undefined;
  } catch {
    return;
  }
}

export function hasServiceToken(value: string | undefined) {
  const configured = process.env.INTERNAL_SERVICE_TOKEN;
  if (!value || !configured || configured.startsWith('replace-with-')) return false;

  const received = Buffer.from(value);
  const expected = Buffer.from(configured);
  return received.length === expected.length && timingSafeEqual(received, expected);
}
