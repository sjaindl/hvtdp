/** An opponent with its logo (Strapi `team`), found by its name or one of its spelling variants. */
export interface Team {
  name: string;
  aliases: string[];
  logoUrl: string | null;
}
