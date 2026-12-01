import { Component, Input, ChangeDetectionStrategy } from '@angular/core';

/**
 * Page header band (navy hero) with eyebrow, title and lead text.
 * Content projection: default slot below the text (chips, buttons), [aside] slot on the right on desktop.
 */
@Component({
  selector: 'app-page-intro',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './page-intro.component.html',
})
export class PageIntroComponent {
  @Input() eyebrow = '';
  @Input({ required: true }) title = '';
  @Input() lead = '';
  @Input() alignEnd = false;
}
