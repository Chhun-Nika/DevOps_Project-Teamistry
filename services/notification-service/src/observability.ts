import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

export function correlationId(request: { get(name: string): string | undefined }): string {
  return request.get('x-correlation-id') ?? request.get('x-request-id') ?? randomUUID();
}

export function requestLogging(service: string): RequestHandler {
  return (request, response, next) => {
    const id = correlationId(request);
    const started = Date.now();
    response.setHeader('X-Correlation-ID', id);
    response.on('finish', () => console.log(JSON.stringify({ timestamp: new Date().toISOString(), level: 'info', service, message: 'http_request', correlationId: id, method: request.method, path: request.path, status: response.statusCode, durationMs: Date.now() - started })));
    next();
  };
}
