/** Solo rutas propias: evita que un enlace lleve a otro sitio después de entrar. */
export const safeReturn = (path: unknown) =>
  typeof path === 'string' && /^\/(?![/\\])/.test(path) && !path.startsWith('/entrar') ? path : '/';
