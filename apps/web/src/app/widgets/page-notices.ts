import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { inNoticePlace, NOTICE_PLACES } from '../core/notice-places';
import { Notices } from '../core/notices';
import { Icon } from '../ui/icon';

/** Los avisos pendientes de una página del menú, con el paso a ellos. Si no hay, no ocupa. */
@Component({
  selector: 'mw-page-notices',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (count()) {
      <a
        class="hover:bg-sunken rounded-plot flex min-h-11 shrink-0 items-center gap-2 px-3 text-sm font-medium whitespace-nowrap"
        routerLink="/avisos"
        [queryParams]="{ ver: 'pendientes', seccion: place()!.id }"
      >
        <mw-icon class="text-(--on-sand)" name="bell" [size]="18" />
        <span
          >{{ count() }}
          <span class="max-sm:sr-only">{{
            count() === 1 ? 'aviso pendiente' : 'avisos pendientes'
          }}</span></span
        >
      </a>
    }
  `,
})
export class PageNotices {
  readonly path = input.required<string>();
  private readonly notices = inject(Notices);
  protected readonly place = computed(() => NOTICE_PLACES.find((p) => p.path === this.path()));
  protected readonly count = computed(() => {
    const place = this.place();
    return place ? this.notices.pending().filter((n) => inNoticePlace(n, place)).length : 0;
  });
}
