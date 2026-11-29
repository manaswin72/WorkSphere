# Assessment 01 - Frontend architecture

## Run and demonstrate

1. Start PostgreSQL, apply migrations `001_initial.sql`, `002_core_api.sql`, and `003_assessment_workflows.sql`, then apply `infra/seed.sql`.
2. Start the API with `npm run dev --workspace=apps/api`.
3. Start the Next.js app with `npm run dev --workspace=apps/web`.
4. Open `http://localhost:3000/login` and sign in with one of the seeded role accounts (all use `Password123!`): `admin@worksphere.test`, `owner@worksphere.test`, `manager@worksphere.test`, `member@worksphere.test`, or `auditor@worksphere.test`.
5. Demonstrate the organization overview, project creation, teams and membership assignment, invitations, task status updates, activity, and sign out.

## Structure and decisions

- The root App Router layout remains a server component. It renders a small client `AuthProvider` for browser session state.
- Pages are server components unless they need interactive state or browser APIs. Interactive forms and the shared navigation are client components.
- `AppShell` provides role-specific navigation, workspace labels, route access feedback, responsive layout, skip navigation, active-link semantics, and sign-out.
- `FormField` shares consistent label/input structure. Native input constraints provide quick feedback; the API independently validates all submitted data.
- The frontend sends an API-issued short-lived JWT. Browser role checks control presentation only; authorization and tenant scoping are enforced by Express.
- The access token currently uses `localStorage` for this learning baseline. For production, prefer an appropriately secured, HttpOnly cookie/session design and add refresh/revocation controls.

## Verification

Run `npm test --workspace=apps/web` and `npm run build --workspace=apps/web`. The frontend suite currently passes 5 tests covering valid and malformed/expired token handling and role-specific navigation rules. The production build also checks TypeScript and page compilation.

## Boundaries

The UI covers the main owner/project-manager/member workflows and read-only audit view. Platform administrator screens are role-specific, but organization-wide platform operations and separate user provisioning are not part of this implementation. The project still requires a published GitHub repository and reviewer-ready captured screenshots or recording for submission evidence.
