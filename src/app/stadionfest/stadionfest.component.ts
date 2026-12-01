import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { Title, Meta } from '@angular/platform-browser';

@Component({
  selector: 'app-stadionfest',
  templateUrl: './stadionfest.component.html',
  styleUrls: ['./stadionfest.component.css'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
})
export class StadionFestComponent implements OnInit {
  private titleService = inject(Title);
  private metaTagService = inject(Meta);

  ngOnInit() {
    this.titleService.setTitle('HV TDP Stainz: Das legendäre Stadionfest');
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Bestelle hier deine Tickets für das legendäre Stadionfest des HV TDP Stainz.',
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
