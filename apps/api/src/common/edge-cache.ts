import { applyDecorators, CallHandler, ExecutionContext, Injectable, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { tap } from 'rxjs';

export const EDGE_CACHE_KEY = 'edgeCache';

export interface EdgeCacheOptions {
  /** Seconds the CDN serves the response as fresh. */
  fresh: number;
  /** Extra seconds the CDN may serve a stale copy while it fetches a new one in the background. */
  stale: number;
}

/**
 * Lets the CDN (Vercel's edge, close to the user) answer this GET for anonymous visitors, so they
 * never wait for the function or the database. Stale-while-revalidate: after `fresh` seconds the
 * next visitor still gets the cached copy instantly and the edge refreshes it in the background.
 *
 * Only for responses that are the same for every anonymous visitor. Requests with an Authorization
 * header are never stored by the CDN, and `Vary: Authorization` keeps them from ever matching an
 * anonymous entry, so a logged-in user always gets their own fresh answer.
 */
export const EdgeCache = (opts: EdgeCacheOptions) => applyDecorators(SetMetadata(EDGE_CACHE_KEY, opts));

@Injectable()
export class EdgeCacheInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const opts = this.reflector.getAllAndOverride<EdgeCacheOptions | undefined>(EDGE_CACHE_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!opts || ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest<Request>();
    const res = ctx.switchToHttp().getResponse<Response>();
    // Headers are set only once the handler succeeded: errors are never cached.
    return next.handle().pipe(
      tap(() => {
        if (res.headersSent) return;
        res.vary('Authorization'); // appended: keeps CORS's "Vary: Origin"
        res.setHeader('Cache-Control', edgeCacheHeader(req, opts));
      }),
    );
  }
}

export function edgeCacheHeader(req: Pick<Request, 'method' | 'headers'>, opts: EdgeCacheOptions): string {
  if (req.method !== 'GET' || req.headers.authorization) return 'private, no-store';
  return `public, max-age=0, s-maxage=${opts.fresh}, stale-while-revalidate=${opts.stale}`;
}
