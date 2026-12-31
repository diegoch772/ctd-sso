/** Por cliente: qué puede pedir una aplicación. Por scope: quién puede pedir un servicio. */
export type ListGrantsQuery = { readonly clientKey: string } | { readonly scope: string };
