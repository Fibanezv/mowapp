import { HttpClient, type HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { can, type LoginInput, type PasswordInput, type Permission, type SessionView } from '@mowapp/shared';
import { apiMessage } from '../ui/form';
import { Toasts } from '../ui/toasts';
import { catchError, firstValueFrom, throwError } from 'rxjs';

/** Quién ha entrado y qué puede hacer. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(Toasts);
  private readonly state = signal<SessionView | null>(null);
  readonly view = this.state.asReadonly();
  /** Con sesión y sin nada pendiente: ya se puede usar la aplicación. */
  readonly ready = computed(() => !!this.view() && !this.view()!.mustChangePassword);
  private loading: Promise<SessionView | null> | null = null;

  can(permission: Permission) {
    const view = this.view();
    return !!view && can(view.role, permission);
  }

  /** Pregunta al servidor una sola vez. Un fallo de conexión no se toma por sesión cerrada. */
  load(): Promise<SessionView | null> {
    if (this.view()) return Promise.resolve(this.view());
    this.loading ??= firstValueFrom(this.http.get<SessionView>('/api/v1/auth/session'))
      .then((view) => (this.state.set(view), view))
      .catch((error: HttpErrorResponse) => {
        if (error.status === 401) return null;
        throw error;
      })
      .finally(() => (this.loading = null));
    return this.loading;
  }

  async login(data: LoginInput) {
    this.state.set(await firstValueFrom(this.http.post<SessionView>('/api/v1/auth/login', data)));
  }
  async changePassword(data: PasswordInput) {
    this.state.set(await firstValueFrom(this.http.post<SessionView>('/api/v1/auth/password', data)));
  }
  set(view: SessionView) {
    this.state.set(view);
  }
  setOrganization(change: Partial<SessionView['organization']>) {
    this.state.update((v) => v && { ...v, organization: { ...v.organization, ...change } });
  }

  async logout() {
    await firstValueFrom(this.http.post('/api/v1/auth/logout', {}));
    this.leave('/entrar');
  }
  /** Para botones: avisa si no se ha podido. */
  async exit() {
    try {
      await this.logout();
    } catch (error) {
      this.toasts.show(apiMessage(error), 'error');
    }
  }
  /** Recarga la página, para que no quede en memoria ningún dato de la sesión anterior. */
  leave(to: string) {
    location.assign(to);
  }
}

export const sessionInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(Session);
  const token = session.view()?.csrfToken;
  const ours = req.url.startsWith('/api/');
  const signed =
    ours && token && req.method !== 'GET' ? req.clone({ setHeaders: { 'X-CSRF-Token': token } }) : req;
  return next(signed).pipe(
    catchError((error: HttpErrorResponse) => {
      // La sesión ha caducado o alguien la ha cerrado mientras se usaba la aplicación.
      if (ours && error.status === 401 && session.view())
        session.leave(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
      return throwError(() => error);
    }),
  );
};

export const signedIn: CanActivateFn = async (_, state) => {
  const router = inject(Router);
  const view = await inject(Session).load();
  if (!view)
    return router.createUrlTree(['/entrar'], state.url === '/' ? {} : { queryParams: { volver: state.url } });
  return view.mustChangePassword ? router.createUrlTree(['/contrasena']) : true;
};
export const signedOut: CanActivateFn = async () => {
  const router = inject(Router);
  // Si el servidor no responde, se muestra igualmente la entrada y el error sale al enviar.
  const view = await inject(Session)
    .load()
    .catch(() => null);
  return view ? router.createUrlTree(['/']) : true;
};
export const passwordPending: CanActivateFn = async () => {
  const router = inject(Router);
  const view = await inject(Session).load();
  return view?.mustChangePassword ? true : router.createUrlTree([view ? '/' : '/entrar']);
};
export const allowed =
  (permission: Permission): CanActivateFn =>
  () =>
    inject(Session).can(permission) || inject(Router).createUrlTree(['/']);
/** Quien no ve las ventas solo tiene los datos de la empresa. */
export const companyFigures: CanActivateFn = () =>
  inject(Session).can('sales.view') || inject(Router).createUrlTree(['/empresa/datos']);
