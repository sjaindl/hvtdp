// The file contents for the current environment will overwrite these during build.
// The build system defaults to the dev environment which uses `environment.ts`, but if you do
// `ng build --env=prod` then `environment.prod.ts` will be used instead.
// The list of which env maps to which file can be found in `.angular-cli.json`.

export const environment = {
  production: false,
  cmsUrl: 'http://localhost:1337',
  /** Turnierplaner (projects/turnier): schedules, tables and live results of the club's tournaments. */
  turnierUrl: 'http://localhost:4201',
  /** Strapi instance of the invoices (projects/invoices), separate from the club CMS. */
  invoicesCmsUrl: 'http://localhost:1338',
};
