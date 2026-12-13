function port(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1024 || value > 65535)
    throw new Error(`${name} must be a port between 1024 and 65535.`);
  return value;
}

export const testOrigin = `http://127.0.0.1:${port("DIRECTAPPLY_TEST_APP_PORT", 5174)}`;
export const testDatabasePort = port("DIRECTAPPLY_TEST_DB_PORT", 55434);
export const testMailOrigin = `http://127.0.0.1:${port("DIRECTAPPLY_TEST_MAIL_PORT", 8026)}`;
