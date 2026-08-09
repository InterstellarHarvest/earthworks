const errorMessage = error => error instanceof Error ? error.message : String(error);

export function acquireLocalStorage(scope = globalThis) {
  try {
    const storage = scope?.localStorage;
    if (!storage) {
      return {
        available: false,
        storage: null,
        error: "Local storage is not exposed by this browser.",
      };
    }
    return { available: true, storage, error: null };
  } catch (error) {
    return {
      available: false,
      storage: null,
      error: errorMessage(error),
    };
  }
}
