import { HttpErrorResponse } from '@angular/common/http';

import { fieldErrorSummary, fieldErrors } from './field-errors';

const validationError = (errors: { path: string[]; message: string }[]) =>
  new HttpErrorResponse({
    status: 400,
    error: {
      error: {
        status: 400,
        name: 'ValidationError',
        message: errors[0]?.message ?? 'Invalid',
        details: { errors },
      },
    },
  });

describe('fieldErrors', () => {
  it('names the fields of a Strapi validation error in German', () => {
    const errors = fieldErrors(
      validationError([
        { path: ['slug'], message: 'This attribute must be unique' },
        { path: ['name'], message: 'name must be defined.' },
      ])
    );
    expect(errors).toEqual({
      slug: 'Schon vergeben – bitte eine andere wählen.',
      name: 'Bitte ausfüllen.',
    });
    expect(fieldErrorSummary(errors)).toBe(
      'Adresse: schon vergeben – bitte eine andere wählen. Name: bitte ausfüllen.'
    );
  });

  it('is empty for other errors', () => {
    expect(fieldErrors(new HttpErrorResponse({ status: 500, error: 'kaputt' }))).toEqual({});
    expect(fieldErrors(new Error('offline'))).toEqual({});
    expect(fieldErrorSummary({})).toBeNull();
  });
});
