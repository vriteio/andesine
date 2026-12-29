// Postgres 18 reports RESTRICT keys with their own code, 23001.
const FOREIGN_KEY_CODES: unknown[] = ["23503", "23001"];

/** Whether a write failed on a foreign key, e.g. a row that is still referenced. */
const isForeignKeyViolation = (error: unknown) => {
  const { code, cause } = (error ?? {}) as { code?: unknown; cause?: { code?: unknown } };

  return FOREIGN_KEY_CODES.includes(code) || FOREIGN_KEY_CODES.includes(cause?.code);
};

export { isForeignKeyViolation };
