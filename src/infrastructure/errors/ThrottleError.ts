export class ThrottleError extends Error {
    status: number;
    retryAfterMs?: number;

    constructor(message: string, status = 429, retryAfterMs?: number) {
        super(message);
        this.status = status;
        this.retryAfterMs = retryAfterMs;
    }
}