import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { Title, Meta } from '@angular/platform-browser';

@Component({
  selector: 'app-zehnjahresfeier',
  templateUrl: './zehnjahresfeier.component.html',
  styleUrls: ['./zehnjahresfeier.component.css'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
})
export class ZehnjahresfeierComponent implements OnInit {
  private titleService = inject(Title);
  private metaTagService = inject(Meta);

  ngOnInit() {
    this.titleService.setTitle('HV TDP Stainz: 10-Jahresjubiläum');
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Bestelle hier deine Tickets für das 10-Jahresjubiläum des HV TDP Stainz.',
    });

    this.metaTagService.addTags([
      {
        name: 'keywords',
        content: 'Fußballverein, Stainz, SC Stainz, Fußballverein Stainz, HVTDP, HVTDP Stainz',
      },
      { name: 'author', content: 'Stefan Jaindl' },
      { charset: 'UTF-8' },
    ]);
  }
}
