/**
 * Logging Interceptor
 * Logs all incoming HTTP requests and outgoing responses
 */

import {
    Injectable,
    NestInterceptor,
    ExecutionContext,
    CallHandler,
    Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { Request, Response } from 'express';

interface RequestUser {
    id?: string;
    email?: string;
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
    private readonly logger = new Logger('HTTP');

    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
        const ctx = context.switchToHttp();
        const request = ctx.getRequest<Request>();
        const { method, url, body, ip } = request;

        // Get user info if available (after auth)
        const user = (request as any).user as RequestUser | undefined;
        const userInfo = user?.email || user?.id || 'anonymous';

        // Log request
        const now = Date.now();
        const bodyLog = this.sanitizeBody(body);

        this.logger.log(
            `➡️  ${method} ${url} [${userInfo}] ${ip || ''}`
        );

        if (Object.keys(bodyLog).length > 0 && process.env.LOG_REQUEST_BODY === 'true') {
            this.logger.debug(`   Body: ${JSON.stringify(bodyLog)}`);
        }

        return next.handle().pipe(
            tap(() => {
                const response = ctx.getResponse<Response>();
                const duration = Date.now() - now;

                this.logger.log(
                    `⬅️  ${method} ${url} ${response.statusCode} - ${duration}ms`
                );
            }),
            catchError((error) => {
                const duration = Date.now() - now;
                const status = error.status || error.statusCode || 500;

                this.logger.error(
                    `❌ ${method} ${url} ${status} - ${duration}ms - ${error.message}`
                );

                throw error;
            }),
        );
    }

    /**
     * Remove sensitive fields from body before logging
     */
    private sanitizeBody(body: any): any {
        if (!body || typeof body !== 'object') return {};

        const sanitized = { ...body };
        const sensitiveFields = ['password', 'token', 'secret', 'apiKey', 'api_key'];

        for (const field of sensitiveFields) {
            if (sanitized[field]) {
                sanitized[field] = '[REDACTED]';
            }
        }

        return sanitized;
    }
}
