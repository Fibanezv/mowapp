import 'dotenv/config';

const DEV_DATABASE = 'mysql://root:mowapp_dev@127.0.0.1:3307/mowapp_dev';

export const isProduction = () => process.env['NODE_ENV'] === 'production';

/** En desarrollo usa la base de compose.yaml; en producción hay que indicarla siempre. */
export function databaseUrl(): string {
  const url = process.env['API_DATABASE_URL'];
  if (url) return url;
  if (isProduction()) throw new Error('Falta API_DATABASE_URL');
  return DEV_DATABASE;
}
