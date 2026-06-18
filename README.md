# Campaign Management QA Automation Assignment

Welcome to my Playwright testing framework submission! This repository elevates the `codex_try` mock application into a full-scale SDET ecosystem. It proves production-readiness through strict Page Object Models, API abstraction layers, CI/CD automation, and custom dashboard reporting integrations.

---

## Architecture Diagram

Our framework cleanly separates the test intent from the underlying automation logic, ensuring high maintainability.

```mermaid
graph TD
    A[Test Specs] -->|Calls domain actions| B(Page Object Model)
    A -->|Calls API logic| C(API Helper Layer)
    
    B -->|Encapsulates locators| D[Playwright Runner]
    C -->|Uses raw HTTP context| D
    
    D -->|Drives UI & Network| E((Server Under Test))
    
    E --> F[Vercel Backend / Mock Express API]
    E --> G[Custom QA Dashboard]
```

---

## Design Decisions

To exceed the standard take-home assignment expectations, I implemented the following enterprise practices:
1. **Dynamic Test Data Mapping**: By appending timestamps to entity creation payloads (`tests/data/campaignData.js`), the framework avoids collisions when executed in parallel CI environments.
2. **Deterministic Reset Strategy**: A global fixture clears the state via `POST /api/test-controls/reset` before *every* test, allowing them to run cleanly and repeatedly without complex teardown logic.
3. **Full-Stack Dashboard Integration**: I extended the mock `server.js` to natively serve the Playwright HTML test reports and track the exact `lastExecutionTime`. This proves a strong understanding of how to make QA results visible and accessible to the entire team.
4. **CI/CD Workflow Readiness**: The framework includes a GitHub Actions configuration that automatically spins up the `server.js` backend, runs the test workers, and archives the HTML artifacts on every PR.

---

## Coverage Matrix

Below is a breakdown of our exact scenario coverage across the application layers.

| Scenario | Testing Layer | Tags | Addressed Risks |
| :--- | :--- | :--- | :--- |
| **Scheduled Campaign Creation** | UI + API | `@ui @regression` | Verifies end-to-end payload mapping and state transitions. |
| **Form Boundary Validations** | UI | `@ui @regression` | Enforces client-side string limits and date logic. |
| **Invalid Payload Rejections** | API | `@ui @regression` | Bypasses UI to ensure backend schema rigidity (returns 400). |
| **Launch Provider Failure Check** | API | `@api @smoke` | Proves handling of 3rd party vendor timeouts. |
| **Audience Estimate Sync** | UI + API | `@ui @regression` | Cross-checks UI values against raw API responses. |
| **Global Reset Seed Verification** | API | `@api @smoke` | Ensures test determinism and baseline seeded payloads. |
| **Service Health Verification** | API | `@api @smoke` | Validates `200 OK` from system ping endpoint. |
| **Authentication Enforcement** | API | `@api @smoke` | Enforces `401 Unauthorized` handling. |

*(For defects discovered during these tests, please see [DEFECTS.md](DEFECTS.md). For long-term scaling strategy, see [FUTURE_TEST_STRATEGY.md](FUTURE_TEST_STRATEGY.md))*

---

## Execution Examples

### 1. Run Everything Locally
Ensure dependencies are installed (`npm ci`), and run the full suite. Playwright will automatically start the background server on port 3000.
```bash
npm test
```

### 2. Run Targeted Suites (Tags)
```bash
npx playwright test --grep @smoke
npx playwright test --grep @ui
```

### 3. Debugging Mode
To watch the browser execution live:
```bash
npx playwright test --headed
```

### 4. Continuous Integration (CI)
Our `playwright.config.js` is optimized. If the `CI` environment variable is set to true, it will automatically scale up `workers` and apply a 2-run `retries` policy to combat network flakiness.

---

## Visual Dashboard Integration

To provide total visibility, I built a custom QA Dashboard that tracks execution natively.

1. Run the local backend: `npm start`
2. Open **[http://localhost:3000/qa](http://localhost:3000/qa)** in your browser.

**Features of the Dashboard:**
- Triggers the complete automation suite dynamically via the UI.
- Displays live Test Coverage categories.
- Surfaces the `lastExecutionTime` and dynamic Pass/Fail metrics.
- Exposes quick links to **Download Logs** or view the fully hosted **HTML Playwright Report**.

*(Placeholder for dashboard screenshot)*
```markdown
![QA Dashboard View](/playwright-report/screenshot-placeholder.png)
```ed on security boundaries, and lower-level tests focused on fast exhaustive policy coverage.

