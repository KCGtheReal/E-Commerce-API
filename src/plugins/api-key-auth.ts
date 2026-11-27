import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  HTTP_STATUS,
  RESPONSE_SOURCE,
  type ApiErrorCode,
  type ApiErrorResponse,
} from '../../contracts/firebase-api.js';

function constantTimeMatch(provided: string, expected: string): boolean {
  const hashA = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function sendAuthError(
  reply: FastifyReply,
  statusCode: number,
  code: ApiErrorCode,
  message: string,
): FastifyReply {
  const payload: ApiErrorResponse = {
    success: false,
    source: RESPONSE_SOURCE,
    message,
    code,
  };
  return reply.code(statusCode).send(payload);
}

export function createApiKeyGuard(expectedApiKey: string | undefined) {
  return async function verifyApiKey(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    if (!expectedApiKey || expectedApiKey.trim() === '') {
      sendAuthError(
        reply,
        HTTP_STATUS.SERVICE_UNAVAILABLE,
        'SERVER_ERROR',
        'Gateway protected routes are unavailable because GATEWAY_API_KEY is not configured.',
      );
      return;
    }

    const rawHeader = request.headers['x-api-key'];
    const provided = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

    if (typeof provided !== 'string' || provided.trim() === '') {
      sendAuthError(
        reply,
        HTTP_STATUS.UNAUTHORIZED,
        'UNAUTHORIZED',
        'Missing X-API-Key authentication header.',
      );
      return;
    }

    if (!constantTimeMatch(provided.trim(), expectedApiKey.trim())) {
      sendAuthError(
        reply,
        HTTP_STATUS.FORBIDDEN,
        'FORBIDDEN',
        'Invalid X-API-Key credential.',
      );
      return;
    }
  };
}
