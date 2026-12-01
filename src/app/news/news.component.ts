import {
  AfterViewChecked,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
  ChangeDetectionStrategy,
  computed,
  signal,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Marked } from 'marked';
import { Subscription } from 'rxjs';
import { CmsService } from '../services/cms.service';
import { NEWS_CATEGORIES, News, NewsCategory } from '../shared/news';
import { DateUtil } from '../shared/utils/date.util';
import { ErrorUtil } from '../shared/utils/error.util';
import { TextUtil } from '../shared/utils/text.util';
import { ContentSwapDirective } from '../ui/content-swap/content-swap.directive';
import { EmptyStateComponent } from '../ui/empty-state/empty-state.component';
import { ImageViewerService } from '../ui/image-viewer/image-viewer.service';
import { ZoomableDirective } from '../ui/image-viewer/zoomable.directive';
import { NewsCardComponent } from '../ui/news-card/news-card.component';
import { NewsRowComponent } from '../ui/news-row/news-row.component';
import { PageIntroComponent } from '../ui/page-intro/page-intro.component';
import { SlidingIndicatorDirective } from '../ui/sliding-indicator/sliding-indicator.directive';
import { ToastService } from '../ui/toast/toast.service';

const PAGE_SIZE = 12;

@Component({
  selector: 'app-news',
  templateUrl: './news.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterModule,
    EmptyStateComponent,
    NewsCardComponent,
    NewsRowComponent,
    PageIntroComponent,
    ZoomableDirective,
    SlidingIndicatorDirective,
    ContentSwapDirective,
  ],
})
export class NewsComponent implements OnInit, OnDestroy, AfterViewChecked {
  private cmsService = inject(CmsService);
  private route = inject(ActivatedRoute);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);
  private toastService = inject(ToastService);
  private imageViewer = inject(ImageViewerService);

  readonly news = signal<News[]>([]);
  readonly loaded = signal(false);
  readonly failed = signal(false);
  readonly errorText = signal('');

  readonly categories = NEWS_CATEGORIES;
  /** Category chips (main filter) and year select. */
  readonly selectedCategory = signal<NewsCategory | null>(null);
  readonly years = signal<string[]>([]);
  readonly selectedYear = signal<string | null>(null);
  readonly pageSize = PAGE_SIZE;
  readonly visibleCount = signal(PAGE_SIZE);

  readonly newsId = signal<number | null>(null);
  readonly selectedNews = computed(() => {
    const newsId = this.newsId();
    return newsId ? (this.news().find((item) => item.newsId === newsId) ?? null) : null;
  });
  /** Rendered HTML is bound via [innerHTML], so Angular's sanitizer cleans it. */
  readonly selectedHtml = computed(() => {
    const selected = this.selectedNews();
    return selected
      ? this.markdown.parse(this.stripLeadingHeading(selected.content), { async: false })
      : '';
  });
  @ViewChild('content') content?: ElementRef<HTMLElement>;
  private enhancedHtml = '';

  private sub?: Subscription;

  private readonly markdown = new Marked({
    breaks: true,
    gfm: true,
    walkTokens: (token) => {
      // Images and media links live on the CMS; other relative links point to this site.
      const isMedia =
        token.type === 'image' || (token.type === 'link' && token.href.startsWith('/uploads/'));
      if (isMedia) {
        token.href = this.cmsService.resolveUrl(token.href);
      }
    },
    renderer: {
      // External links open in a new tab; links within the site (e.g. /#/news/12) stay in it.
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        const escapeAttr = (value: string) =>
          value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        const titleAttr = title ? ` title="${escapeAttr(title)}"` : '';
        const external =
          /^https?:\/\//.test(href) && !/^https?:\/\/(www\.)?hvtdpstainz\.at/.test(href);
        const targetAttr = external ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${escapeAttr(href)}"${titleAttr}${targetAttr}>${text}</a>`;
      },
    },
  });

  formatDate = DateUtil.formatDate;

  ngOnInit() {
    this.load();
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Die aktuellsten News über den HV TDP Stainz',
    });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  load() {
    this.failed.set(false);
    this.cmsService.getNews().subscribe({
      next: (news) => {
        this.news.set(news);
        this.years.set([...new Set(news.map((item) => String(item.newsDate.getFullYear())))]);
        this.loaded.set(true);
        this.sub?.unsubscribe();
        this.sub = this.route.params.subscribe((params) => this.selectNews(params['newsId']));
      },
      error: (error: unknown) => {
        this.loaded.set(true);
        this.failed.set(true);
        this.errorText.set(ErrorUtil.message(error));
      },
    });
  }

  readonly filteredNews = computed(() => {
    const category = this.selectedCategory();
    const year = this.selectedYear();
    return this.news().filter(
      (item) =>
        (!category || item.category === category) &&
        (!year || String(item.newsDate.getFullYear()) === year)
    );
  });

  /** Changes of the filter play the content entrance animation. */
  readonly filterKey = computed(
    () => `${this.selectedCategory() ?? ''}|${this.selectedYear() ?? ''}`
  );

  readonly visibleNews = computed(() => this.filteredNews().slice(0, this.visibleCount()));

  readonly relatedNews = computed(() =>
    this.news()
      .filter((item) => item.newsId !== this.selectedNews()?.newsId)
      .slice(0, 3)
  );

  selectCategory(category: NewsCategory | null) {
    this.selectedCategory.set(category);
    this.visibleCount.set(PAGE_SIZE);
  }

  selectYear(year: string | null) {
    this.selectedYear.set(year);
    this.visibleCount.set(PAGE_SIZE);
  }

  resetFilters() {
    this.selectedCategory.set(null);
    this.selectYear(null);
  }

  showMore() {
    this.visibleCount.update((count) => count + PAGE_SIZE);
  }

  readonly readingMinutes = computed(() =>
    TextUtil.readingMinutes(this.selectedNews()?.content ?? '')
  );

  readonly weekdayDate = computed(() => {
    const date = this.selectedNews()?.newsDate;
    if (!date) {
      return '';
    }
    return `${date.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')}, ${DateUtil.formatDate(date)}`;
  });

  async copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      this.toastService.show('Link kopiert');
    } catch {
      this.toastService.show('Link konnte nicht kopiert werden', 'error');
    }
  }

  /** Makes the images inside the rendered Markdown reachable by keyboard once the HTML is in the DOM. */
  ngAfterViewChecked() {
    if (!this.content || this.enhancedHtml === this.selectedHtml()) {
      return;
    }
    this.enhancedHtml = this.selectedHtml();
    for (const image of this.contentImages()) {
      image.tabIndex = 0;
      image.setAttribute('role', 'button');
      image.setAttribute('aria-label', image.alt ? `${image.alt} vergrößern` : 'Bild vergrößern');
    }
  }

  /** Images inside the Markdown content open in the fullscreen viewer (linked images keep their link). */
  openContentImage(event: Event) {
    const target = event.target;
    if (!(target instanceof HTMLImageElement) || target.closest('a')) {
      return;
    }
    event.preventDefault();
    const images = this.contentImages();
    this.imageViewer.open(
      images.map((image) => ({ src: image.currentSrc || image.src, alt: image.alt })),
      images.indexOf(target)
    );
  }

  private contentImages(): HTMLImageElement[] {
    const images = this.content?.nativeElement.querySelectorAll('img') ?? [];
    return Array.from(images).filter((image) => !image.closest('a'));
  }

  get whatsappUrl(): string {
    return (
      'https://wa.me/?text=' + encodeURIComponent(`${this.selectedNews()?.title} ${location.href}`)
    );
  }

  get facebookUrl(): string {
    return 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(location.href);
  }

  private selectNews(newsIdParam: string | undefined) {
    this.newsId.set(newsIdParam ? +newsIdParam : null);
    const selected = this.selectedNews();
    this.titleService.setTitle(
      selected ? `HV TDP Stainz: ${selected.title}` : 'HV TDP Stainz: News'
    );
  }

  /** The page shows the CMS title already, so a leading "# Title" in the body would duplicate it. */
  private stripLeadingHeading(markdown: string): string {
    return (markdown ?? '').replace(/^\s*#\s[^\n]*\n+/, '');
  }
}
