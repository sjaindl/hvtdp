import {
  Component,
  OnDestroy,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  signal,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Observable, Subscription, combineLatest, switchMap } from 'rxjs';
import { GalleryService } from '../services/gallery.service';
import { Album, AlbumWithPhotos, Photo } from '../shared/photos';
import { DateUtil } from '../shared/utils/date.util';
import { ErrorUtil } from '../shared/utils/error.util';
import { ContentSwapDirective } from '../ui/content-swap/content-swap.directive';
import { EmptyStateComponent } from '../ui/empty-state/empty-state.component';
import { FittedImageComponent } from '../ui/fitted-image/fitted-image.component';
import { ImageViewerService, ViewerImage } from '../ui/image-viewer/image-viewer.service';
import { PageIntroComponent } from '../ui/page-intro/page-intro.component';
import { SlidingIndicatorDirective } from '../ui/sliding-indicator/sliding-indicator.directive';

const PHOTO_PAGE_SIZE = 24;

@Component({
  selector: 'app-gallery',
  templateUrl: './gallery.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterModule,
    EmptyStateComponent,
    FittedImageComponent,
    PageIntroComponent,
    SlidingIndicatorDirective,
    ContentSwapDirective,
  ],
})
export class GalleryComponent implements OnInit, OnDestroy {
  private galleryService = inject(GalleryService);
  private route = inject(ActivatedRoute);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);
  private imageViewer = inject(ImageViewerService);

  readonly formatDate = DateUtil.formatDate;

  /** Years with albums, newest first (season chips). */
  readonly seasons = signal<string[]>([]);
  readonly albums = signal<Album[]>([]);
  readonly season = signal('');
  readonly selectedAlbum = signal<AlbumWithPhotos | null>(null);
  readonly selectedAlbumSlug = signal<string | null>(null);
  readonly loaded = signal(false);
  readonly failed = signal(false);
  readonly loading = signal(false);
  /** Season of the content on screen; changing it plays the content entrance animation. */
  readonly contentKey = signal('');
  readonly errorText = signal('');

  readonly visiblePhotos = signal(PHOTO_PAGE_SIZE);

  private sub?: Subscription;

  ngOnInit() {
    this.loadAlbums();

    this.titleService.setTitle('HV TDP Stainz: Galerie');
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Die wichtigsten Events des HV TDP Stainz in der Galerie.',
    });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  get photos(): Photo[] {
    return this.selectedAlbum()?.photos ?? [];
  }

  showMorePhotos() {
    this.visiblePhotos.update((count) => count + PHOTO_PAGE_SIZE);
  }

  /** Opens the photo in the fullscreen viewer, browsable through the whole album. */
  openPhoto(index: number) {
    const album = this.selectedAlbum()?.name ?? '';
    const images: ViewerImage[] = this.photos.map((photo) => ({
      src: photo.fullUrl,
      alt: photo.caption || album,
      caption: photo.caption ?? undefined,
    }));
    this.imageViewer.open(images, index);
  }

  loadAlbums() {
    this.sub?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    // Without a year in the URL (/gallery) the newest year is shown.
    this.sub = combineLatest([this.route.params, this.galleryService.getYears()])
      .pipe(
        switchMap(([params, years]): Observable<Album[] | AlbumWithPhotos | null> => {
          this.seasons.set(years);
          this.season.set(params['season'] ?? years[0] ?? '');
          this.selectedAlbumSlug.set(
            params['albumId'] ? decodeURIComponent(params['albumId']) : null
          );
          this.visiblePhotos.set(PHOTO_PAGE_SIZE);
          this.loading.set(true);
          const albumSlug = this.selectedAlbumSlug();
          return albumSlug
            ? this.galleryService.getAlbum(this.season(), albumSlug)
            : this.galleryService.getAlbums(this.season());
        })
      )
      .subscribe({
        next: (result) => {
          if (Array.isArray(result)) {
            this.albums.set(result);
            this.selectedAlbum.set(null);
          } else {
            this.selectedAlbum.set(result);
          }
          // Back in the year view (or for a missing album) the album name must not stay in the title.
          const album = this.selectedAlbum();
          this.titleService.setTitle(
            album ? `HV TDP Stainz: ${album.name}` : 'HV TDP Stainz: Galerie'
          );
          this.loaded.set(true);
          this.loading.set(false);
          this.contentKey.set(this.selectedAlbumSlug() ?? this.season());
        },
        error: (error: unknown) => {
          this.loaded.set(true);
          this.loading.set(false);
          this.failed.set(true);
          this.errorText.set(ErrorUtil.message(error));
        },
      });
  }
}
