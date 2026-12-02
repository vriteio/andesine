const getErrorCode = (error: unknown): unknown => (error as { code?: unknown } | null)?.code;

export { getErrorCode };
