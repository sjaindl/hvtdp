import { Component, OnInit, inject, ChangeDetectionStrategy, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ClubService } from '../services/club.service';
import { Chef } from '../shared/chefs';
import { FittedImageComponent } from '../ui/fitted-image/fitted-image.component';
import { ZoomableDirective } from '../ui/image-viewer/zoomable.directive';
import { PageIntroComponent } from '../ui/page-intro/page-intro.component';

@Component({
  selector: 'app-about',
  templateUrl: './about.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageIntroComponent, FittedImageComponent, ZoomableDirective],
})
export class AboutComponent implements OnInit {
  private clubService = inject(ClubService);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);

  readonly facts = [
    { value: '2014', label: 'gegründet in Stainz' },
    { value: 'e. V.', label: 'eingetragener Verein seit 12/2017' },
    { value: '2020', label: 'seit dieser Saison in der STT-Meisterschaft' },
    { value: '30+', label: 'aktive Kicker im Verein' },
  ];

  readonly achievements = [
    { icon: 'emoji_events', title: '3x Meister Süd-Weststeirercup', years: '2015, 2016, 2018' },
    {
      icon: 'emoji_events',
      title: '3x Kleinfeldturniersieger Leibnitz',
      years: '2014, 2015, 2016',
    },
    {
      icon: 'emoji_events',
      title: '3x Kleinfeld-Jux-Turniersieger Freibad Stainz',
      years: '2016, 2017, 2018',
    },
    {
      icon: 'emoji_events',
      title: '2x Turniersieger des Hobbyhallenmasters in Leibnitz',
      years: '2015, 2016',
    },
    {
      icon: 'emoji_events',
      title: '2x Volleyball- und Boccia-Eröffnungsturniersieger',
      years: '2016, 2017',
    },
    { icon: 'military_tech', title: '1x Vizemeister Süd-Weststeirercup', years: '2017' },
    { icon: 'directions_run', title: '1x Sieger beim „Stainz in Motion AUFLAUF“', years: '2017' },
    {
      icon: 'emoji_events',
      title: '1x Turniersieg beim Hallenturnier des SVU St. Stefan',
      years: '2023',
    },
    {
      icon: 'sports_soccer',
      title: 'Testspielerfolg gegen die Kampfmannschaft des SC Stainz',
      years: '2015',
    },
    { icon: 'sports_soccer', title: 'Testspiel gegen den FC Red Bull Salzburg', years: '2017' },
    { icon: 'sports_soccer', title: 'Testspiel gegen FK Austria Wien Allstars', years: '2024' },
    { icon: 'star', title: 'Stammtischcup Finaltag', years: '2018' },
    { icon: 'favorite', title: 'Österreichischer Fan Meister', years: '2021' },
  ];

  readonly teamPhotos = [
    ['2026', '2026_Mannschaft.jpg'],
    ['2025', '2025_Mannschaft.jpg'],
    ['2024', '2024_Mannschaft.jpg'],
    ['2023', '2023_Mannschaft.jpg'],
    ['2022', '2022_Mannschaft.jpg'],
    ['2021', '2021_Mannschaft.jpg'],
    ['2020', '2020_Mannschaft.jpg'],
    ['2018/19', '2018_2019_Mannschaft.jpg'],
    ['2017/18', '2017_2018_Mannschaft.jpg'],
    ['2016/17', '2016_2017_Mannschaft.jpg'],
    ['2015/16', '2015_2016_Mannschaft.jpg'],
    ['2014', '2014_Mannschaft.jpg'],
  ].map(([season, file]) => ({
    season,
    src: 'assets/images/aboutus/' + file,
    alt: 'Mannschaftsfoto ' + season,
  }));

  readonly board = signal<Chef[]>([]);

  ngOnInit() {
    // Sorted by the order maintained in Strapi.
    this.clubService.getBoard().subscribe((board) => this.board.set(board));

    this.titleService.setTitle('HV TDP Stainz: Über uns');
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Informationen über den HV TDP Stainz',
    });
  }
}
