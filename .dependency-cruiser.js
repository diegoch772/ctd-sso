/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'domain-is-pure',
      comment: 'El dominio solo importa dominio: ni otras capas, ni paquetes, ni módulos de Node.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/domain/' },
      to: { pathNot: '^src/modules/[^/]+/domain/' },
    },
    {
      name: 'application-depends-on-domain-only',
      comment: 'La aplicación importa dominio y aplicación, nunca infraestructura ni paquetes.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/application/' },
      to: { pathNot: '^src/modules/[^/]+/(domain|application)/' },
    },
    {
      name: 'no-cross-module-imports',
      comment:
        'Un módulo solo importa de sí mismo y de common. La raíz de composición los conecta.',
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/' },
      to: { path: '^src/modules/', pathNot: '^src/modules/($1|common)/' },
    },
    {
      name: 'modules-do-not-know-the-entry-points',
      comment: 'Los módulos no importan la composición, la configuración ni el arranque.',
      severity: 'error',
      from: { path: '^src/modules/' },
      to: { path: '^src/(routers|config|server|cli)/' },
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'not-to-dev-dep',
      comment: 'El código de producción no puede depender de devDependencies.',
      severity: 'error',
      from: { path: '^src/' },
      to: { dependencyTypes: ['npm-dev'], dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'node', 'types'],
    },
  },
};
