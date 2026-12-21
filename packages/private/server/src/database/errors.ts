/** Whether a write failed on a foreign key, e.g. a row that is still referenced. */
const isForeignKeyViolation = (error: unknown) => {
  const { code, cause } = (error ?? {}) as { code?: unknown; cause?: { code?: unknown } };

  return code === "23503" || cause?.code === "23503";
};

export { isForeignKeyViolation };
