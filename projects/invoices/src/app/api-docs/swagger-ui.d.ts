// swagger-ui-dist ships no types; the API page only needs these.
declare module 'swagger-ui-dist/swagger-ui-es-bundle.js' {
  export interface SwaggerUi {
    preauthorizeApiKey(scheme: string, value: string): void;
    /** Immutable.js map of the schemes Swagger holds credentials for. */
    authSelectors: { authorized(): { has(scheme: string): boolean } };
  }
  const SwaggerUIBundle: (options: {
    domNode: HTMLElement;
    url: string;
    deepLinking?: boolean;
    docExpansion?: 'list' | 'full' | 'none';
    defaultModelsExpandDepth?: number;
    persistAuthorization?: boolean;
    tryItOutEnabled?: boolean;
    onComplete?: () => void;
  }) => SwaggerUi;
  export default SwaggerUIBundle;
}
