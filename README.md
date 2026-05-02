# Architecture Linter — Clean Architecture + dependency-cruiser

> Automatically validates architectural constraints in a TypeScript project structured around **Clean Architecture** principles. Integrates seamlessly into CI/CD pipelines to block violations before they reach the main branch.

---

## Table of Contents

- [Overview](#overview)
- [Layer Structure](#layer-structure)
- [Implemented Rules](#implemented-rules)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Output Examples](#output-examples)
- [CI/CD Integration](#cicd-integration)
- [FAQ](#faq)
- [Author](#author)
- [License](#license)

---

## Overview

In a Clean Architecture project, layer separation is not merely a convention — it is an **architectural contract**. Without automated enforcement, violations accumulate silently until the codebase becomes untestable and unmaintainable.

This linter uses [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) to analyze the dependency graph and **fail immediately** (exit code 1) as soon as a module violates a defined rule.

```
src/domain         ← innermost layer, zero internal dependencies
src/application    ← may only import from domain
src/infrastructure ← may import from domain and application
src/interfaces     ← may import from domain and application, NEVER from infrastructure
src/main.ts        ← composition root, the only place where real wiring happens
```

---

## Layer Structure

```
src/
├── domain/
│   ├── entities/          # Pure business entities (e.g. Order, User)
│   ├── value-objects/     # Immutable value objects (e.g. Money, Email)
│   ├── repositories/      # Repository interfaces (ports, not implementations)
│   └── events/            # Domain events
│
├── application/
│   ├── use-cases/         # One file per use case (e.g. CreateOrderUseCase.ts)
│   ├── services/          # Orchestrating application services
│   └── dtos/              # Data Transfer Objects for use case I/O
│
├── infrastructure/
│   ├── database/          # Prisma / TypeORM / MongoDB implementations
│   ├── http/              # External HTTP clients, third-party APIs
│   ├── email/             # Email service adapters (SendGrid, SES, etc.)
│   └── config/            # Environment variables and secrets loading
│
├── interfaces/
│   ├── http/              # Express / Fastify / NestJS controllers
│   ├── graphql/           # GraphQL resolvers
│   └── cli/               # CLI command handlers
│
└── main.ts                # Composition root — bootstrap and IoC wiring
```

---

## Implemented Rules

| # | Rule name | From | To | Severity |
|---|---|---|---|---|
| 1 | `no-domain-imports-application` | `domain` | `application` | error |
| 2 | `no-domain-imports-infrastructure` | `domain` | `infrastructure` | error |
| 3 | `no-domain-imports-interfaces` | `domain` | `interfaces` | error |
| 4 | `no-application-imports-infrastructure` | `application` | `infrastructure` | error |
| 5 | `no-application-imports-interfaces` | `application` | `interfaces` | error |
| 6 | `no-interfaces-imports-infrastructure` | `interfaces` | `infrastructure` | error |
| 7 | `no-outside-infrastructure-imports` | any other module | `infrastructure` | error |
| 8 | `no-circular` | any | any (circular) | error |
| 9 | `no-orphan` | orphan modules | — | warn |

### Allowed dependency diagram

```
┌──────────────────────────────────────────────────────┐
│  src/interfaces  (controllers, resolvers, CLI)       │
└────────────────────────┬─────────────────────────────┘
                         │ ✅ may import
                         ▼
┌──────────────────────────────────────────────────────┐
│  src/application  (use cases, application services)  │
└────────────────────────┬─────────────────────────────┘
                         │ ✅ may import
                         ▼
┌──────────────────────────────────────────────────────┐
│  src/domain  (entities, value objects, repo ports)   │
└──────────────────────────────────────────────────────┘
                         ▲
                         │ ✅ may import
┌──────────────────────────────────────────────────────┐
│  src/infrastructure  (Prisma, DB drivers, adapters)  │
│                                                      │
│  ⛔ NO layer may import from Infrastructure          │
│     (except main.ts for IoC wiring)                  │
└──────────────────────────────────────────────────────┘
```

---

## Installation

```bash
# npm
npm install --save-dev dependency-cruiser

# yarn
yarn add --dev dependency-cruiser

# pnpm
pnpm add -D dependency-cruiser
```

> **Requirements:** Node.js >= 16, TypeScript >= 4. No additional peer dependencies are needed as long as a `tsconfig.json` is present in the project root.

---

## Configuration

All rules live in `.dependency-cruiser.js` at the project root.

### Adapting paths to your project

If your folder structure differs, update the regular expressions in the `path` fields:

```js
// Default (this project)
from: { path: '^src/domain' }

// If you use a "layers/domain" structure
from: { path: '^layers/domain' }

// Monorepo with multiple packages
from: { path: '^packages/[^/]+/src/domain' }
```

### TypeScript path aliases

If you use aliases such as `@domain/*` in `tsconfig.json`, dependency-cruiser resolves them automatically via the `tsConfig` option — no extra configuration needed:

```json
// tsconfig.json
{
  "compilerOptions": {
    "paths": {
      "@domain/*": ["src/domain/*"],
      "@application/*": ["src/application/*"]
    }
  }
}
```

### Excluding test files

To skip test files (which may intentionally cross layer boundaries):

```js
// Add pathNot to any rule where you want to exclude tests
from: {
  path: '^src/domain',
  pathNot: '\\.(spec|test)\\.(ts|js)$'
}
```

---

## Usage

### Terminal

```bash
# Run the linter — exits 0 if clean, exits 1 if errors are found
npm run lint:arch

# Generate a navigable HTML report
npm run lint:arch:report
```

### package.json scripts

```json
{
  "scripts": {
    "lint:arch":        "depcruise src --config .dependency-cruiser.js --output-type text",
    "lint:arch:report": "depcruise src --config .dependency-cruiser.js --output-type err-html > arch-report.html",
    "lint:arch:dot":    "depcruise src --config .dependency-cruiser.js --output-type dot | dot -T svg > arch-graph.svg"
  }
}
```

| Script | Output | Best used for |
|---|---|---|
| `lint:arch` | Text in the terminal | Local development and CI/CD |
| `lint:arch:report` | Interactive HTML file | Code review, documentation |
| `lint:arch:dot` | SVG graph (requires Graphviz) | Architecture visualization |

---

## Output Examples

### No violations

```
✔  No violations found in 47 modules.
```

Exit code: `0` — the pipeline continues.

---

### Violation: Application imports Infrastructure

```
error  no-application-imports-infrastructure
       src/application/services/OrderService.ts
       → src/infrastructure/database/PrismaOrderRepository.ts

1 error, 0 warnings found in 47 modules.
```

**Root cause:** `OrderService` imports `PrismaOrderRepository` directly instead of depending on the repository interface.

**Fix:**

```typescript
// ❌ BEFORE — violation: Application knows about Prisma
// src/application/services/OrderService.ts
import { PrismaOrderRepository } from '../../infrastructure/database/PrismaOrderRepository';

export class OrderService {
  private repo = new PrismaOrderRepository();
}
```

```typescript
// ✅ AFTER — Application depends only on the interface (defined in Domain)
// src/application/services/OrderService.ts
import { IOrderRepository } from '../../domain/repositories/IOrderRepository';

export class OrderService {
  constructor(private readonly repo: IOrderRepository) {}
}
```

```typescript
// src/main.ts — real wiring happens only here
import { PrismaOrderRepository } from './infrastructure/database/PrismaOrderRepository';
import { OrderService } from './application/services/OrderService';

const orderRepo    = new PrismaOrderRepository();
const orderService = new OrderService(orderRepo); // injection
```

---

### Violation: Interfaces imports Infrastructure

```
error  no-interfaces-imports-infrastructure
       src/interfaces/http/OrderController.ts
       → src/infrastructure/database/PrismaClient.ts

1 error, 0 warnings found.
```

**Root cause:** The controller accesses the Prisma client directly instead of going through a use case.

**Fix:**

```typescript
// ❌ BEFORE
import { prisma } from '../../infrastructure/database/PrismaClient';

export class OrderController {
  async getOrder(req: Request, res: Response) {
    const order = await prisma.order.findUnique({ where: { id: req.params.id } });
    res.json(order);
  }
}
```

```typescript
// ✅ AFTER
import { GetOrderUseCase } from '../../application/use-cases/GetOrderUseCase';

export class OrderController {
  constructor(private readonly getOrder: GetOrderUseCase) {}

  async handle(req: Request, res: Response) {
    const order = await this.getOrder.execute(req.params.id);
    res.json(order);
  }
}
```

---

### Violation: circular dependency

```
error  no-circular
       src/application/services/UserService.ts
       → src/application/services/AuthService.ts
       → src/application/services/UserService.ts

1 error, 0 warnings found.
```

**Root cause:** Two services reference each other. Extract the shared logic into a third service or move it to the Domain layer.

---

### Warning: orphan module

```
warn   no-orphan
       src/domain/value-objects/OldCurrency.ts

0 errors, 1 warning found.
```

**Root cause:** The file exists but is not imported anywhere — likely dead code to be removed.

---

## CI/CD Integration

### GitHub Actions

```yaml
# .github/workflows/architecture.yml
name: Architecture Lint

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  arch-lint:
    name: Validate Clean Architecture
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run Architecture Linter
        run: npm run lint:arch

      - name: Generate HTML report (on failure only)
        if: failure()
        run: npm run lint:arch:report

      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: arch-report
          path: arch-report.html
```

### GitLab CI

```yaml
# .gitlab-ci.yml
architecture-lint:
  stage: validate
  script:
    - npm ci
    - npm run lint:arch
  artifacts:
    when: on_failure
    paths:
      - arch-report.html
    expire_in: 7 days
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH == "main"
```

### Pre-commit hook (Husky)

```bash
npx husky init
echo "npm run lint:arch" >> .husky/pre-commit
```

---

## FAQ

**Can I use this linter with a monorepo (Nx, Turborepo)?**

Yes. Update the path patterns in the config to point to the specific packages, or create a separate `.dependency-cruiser.js` per package with paths relative to its own `src/`.

**What if a `shared` module needs to be imported by all layers?**

Add a `pathNot` exception in the `no-outside-infrastructure-imports` rule and create dedicated rules for `src/shared` to prevent it from importing from upper layers.

**Does the linter analyze compiled `.js` files?**

No. By default it analyzes `.ts` sources. To analyze compiled output, point `depcruise` to `dist/` instead of `src/`.

**Can I generate an architecture graph?**

Yes, using the `--output-type dot` flag with Graphviz installed:

```bash
npm run lint:arch:dot
# produces arch-graph.svg — open it in any browser
```

---

## Author

Built and maintained by **Michele Selvaggio**.

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Michele%20Selvaggio-0077B5?style=flat&logo=linkedin)](https://www.linkedin.com/in/michele-selvaggio/)

---

## License

Distributed under the **MIT License**. See the [LICENSE](./LICENSE) file for details.
