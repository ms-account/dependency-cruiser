/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [

    // ────────────────────────────────────────────────────────────────────────
    // 1. DOMAIN — strato più interno, deve essere completamente isolato
    //    Non può importare nulla dagli altri layer interni.
    // ────────────────────────────────────────────────────────────────────────
    {
      name: 'no-domain-imports-application',
      comment: 'Domain non può dipendere da Application.',
      severity: 'error',
      from: { path: '^src/domain' },
      to:   { path: '^src/application' },
    },
    {
      name: 'no-domain-imports-infrastructure',
      comment: 'Domain non può dipendere da Infrastructure.',
      severity: 'error',
      from: { path: '^src/domain' },
      to:   { path: '^src/infrastructure' },
    },
    {
      name: 'no-domain-imports-interfaces',
      comment: 'Domain non può dipendere da Interfaces/UI.',
      severity: 'error',
      from: { path: '^src/domain' },
      to:   { path: '^src/interfaces' },
    },

    // ────────────────────────────────────────────────────────────────────────
    // 2. APPLICATION — può importare solo da Domain
    //    Non può conoscere i dettagli implementativi (IoC / Dependency Inversion).
    // ────────────────────────────────────────────────────────────────────────
    {
      name: 'no-application-imports-infrastructure',
      comment:
        'Application non può dipendere direttamente da Infrastructure. ' +
        'Usa interfacce (porte) definite in Domain e inietta le implementazioni via IoC.',
      severity: 'error',
      from: { path: '^src/application' },
      to:   { path: '^src/infrastructure' },
    },
    {
      name: 'no-application-imports-interfaces',
      comment: 'Application non può dipendere dal layer Interfaces/UI.',
      severity: 'error',
      from: { path: '^src/application' },
      to:   { path: '^src/interfaces' },
    },

    // ────────────────────────────────────────────────────────────────────────
    // 3. INTERFACES / UI — può usare Domain e Application,
    //    ma non deve toccare direttamente Infrastructure (es. Prisma, driver DB).
    // ────────────────────────────────────────────────────────────────────────
    {
      name: 'no-interfaces-imports-infrastructure',
      comment:
        'Interfaces/UI non può importare direttamente da Infrastructure. ' +
        'I controller devono ricevere i servizi/use-case tramite injection.',
      severity: 'error',
      from: { path: '^src/interfaces' },
      to:   { path: '^src/infrastructure' },
    },

    // ────────────────────────────────────────────────────────────────────────
    // 4. CATCH-ALL — protegge Infrastructure da qualsiasi altro modulo
    //    non già coperto dalle regole specifiche sopra (es. src/shared, src/utils).
    //    Eccezione: il composition root (main/bootstrap) deve poter cablare
    //    le dipendenze reali, quindi è escluso.
    // ────────────────────────────────────────────────────────────────────────
    {
      name: 'no-outside-infrastructure-imports',
      comment:
        'Catch-all: solo Infrastructure stessa e il composition root ' +
        'possono importare da Infrastructure.',
      severity: 'error',
      from: {
        path: '^src',
        pathNot: [
          '^src/infrastructure',
          '^src/domain',
          '^src/application',
          '^src/interfaces',
          // composition root — l'unico punto dove le dipendenze reali vengono cablate
          '^src/(main|app|bootstrap|server)\\.(ts|js)$',
        ],
      },
      to: { path: '^src/infrastructure' },
    },

    // ────────────────────────────────────────────────────────────────────────
    // 5. DIPENDENZE CIRCOLARI — vietate in qualsiasi layer
    // ────────────────────────────────────────────────────────────────────────
    {
      name: 'no-circular',
      comment:
        'Le dipendenze circolari rendono il grafo imprevedibile e ' +
        'rendono impossibile il tree-shaking e il testing isolato.',
      severity: 'error',
      from: {},
      to:   { circular: true },
    },

    // ────────────────────────────────────────────────────────────────────────
    // 6. MODULI ORFANI — warning, non bloccante (utile in review)
    //    Un modulo "orfano" non è importato da nessuno e non importa nulla.
    // ────────────────────────────────────────────────────────────────────────
    {
      name: 'no-orphan',
      comment: 'Modulo non referenziato da nessun entry point.',
      severity: 'warn',
      from: { orphan: true, pathNot: '\\.d\\.ts$' },
      to:   {},
    },
  ],

  options: {
    /* Non seguire le dipendenze dentro node_modules */
    doNotFollow: {
      path: 'node_modules',
    },

    /* Usa tsconfig.json per risolvere path alias (@domain, @app, ecc.) */
    tsConfig: {
      fileName: './tsconfig.json',
    },

    /*
     * Opzioni di risoluzione avanzata (necessarie per ESM + path alias moderni).
     * Se usi solo CJS puoi rimuovere questo blocco.
     */
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },

    /* Evidenzia il modulo analizzato nel report testo */
    reporterOptions: {
      text: {
        highlightFocused: true,
      },
    },
  },
};
