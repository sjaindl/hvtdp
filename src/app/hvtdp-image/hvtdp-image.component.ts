import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { ZoomableDirective } from '../ui/image-viewer/zoomable.directive';

@Component({
  selector: 'app-hvtdp-image',
  templateUrl: './hvtdp-image.component.html',
  styleUrls: ['./hvtdp-image.component.css'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ZoomableDirective],
})
export class HvtdpImageComponent {
  @Input({ required: true }) imagePath = '';
  @Input() altText = '';
}
