/** The steps of setting up a tournament on the settings page (`?schritt=`). */
export type WizardStep = 'basis' | 'format' | 'wertung';

export const WIZARD_STEPS: { key: WizardStep; label: string }[] = [
  { key: 'basis', label: 'Basisdaten' },
  { key: 'format', label: 'Format' },
  { key: 'wertung', label: 'Wertung' },
];

export const SETTING_STEPS: WizardStep[] = WIZARD_STEPS.map((step) => step.key);
