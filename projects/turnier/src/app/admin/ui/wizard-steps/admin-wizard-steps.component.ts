import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { AdminTournamentService } from '../../admin-tournament.service';
import { WIZARD_STEPS, WizardStep } from './wizard-steps';

/**
 * Step bar of the settings page (1 Basisdaten, 2 Format, 3 Wertung). Once the tournament is saved, every step is
 * checked and can be opened directly.
 */
@Component({
  selector: 'app-admin-wizard-steps',
  templateUrl: './admin-wizard-steps.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgTemplateOutlet],
  host: { class: 'block' },
})
export class AdminWizardStepsComponent {
  private store = inject(AdminTournamentService);

  readonly current = input.required<WizardStep>();

  readonly steps = computed(() => {
    const id = this.store.id();
    return WIZARD_STEPS.map((step, index) => ({
      ...step,
      number: index + 1,
      current: step.key === this.current(),
      done: !!id,
      // Before the tournament is saved, the steps can't be opened yet.
      route: id ? { link: ['/admin', id, 'einstellungen'], query: { schritt: step.key } } : null,
    }));
  });

  constructor() {
    // Phones show only part of the bar: keep the current step in view.
    const host = inject(ElementRef<HTMLElement>);
    afterRenderEffect(() => {
      this.current();
      host.nativeElement
        .querySelector('[aria-current="step"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
  }
}
