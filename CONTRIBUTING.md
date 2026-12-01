# Contributing to 0xTrace

Thank you for helping improve 0xTrace. This guide covers local setup, seeding dummy data, running checks, and preparing a pull request.

## Prerequisites

- Node.js 20 or newer (`npm` included)
- Docker (for local MongoDB) or a MongoDB Atlas connection string
- Optional: Python 3.12+ with `poppler` and `tesseract` if you work on `apps/api`

## 1. Local setup

1. Fork and clone the repository:

   ```bash
   git clone https://github.com/<your-username>/0xTrace.git
   cd 0xTrace
   ```

2. Install web dependencies:

   ```bash
   cd apps/web
   npm install
   ```

3. Create your local environment file from the example:

   ```bash
   cp .env.example .env.local
   ```

   `.env.local` comes pre-configured for local development with:
   - `MONGODB_URI=mongodb://127.0.0.1:27017`
   - `MONGODB_DB=0xtrace`
   - `DEV_AUTH_BYPASS=true`

4. Start local MongoDB (skip this if using your own MongoDB URI in `.env.local`):

   ```bash
   # From the repository root
   docker compose up -d
   ```

5. Seed the database with dummy experiences:

   ```bash
   cd apps/web
   npm run seed:demo
   ```

   This loads anonymized sample experiences from `scripts/demo-experiences.json` and creates all required MongoDB indexes.

6. Start the development server:

   ```bash
   cd apps/web
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## 2. Signing in locally

Production sign-in is restricted to `@psgitech.ac.in` Google accounts. For local development only:

- When `NODE_ENV=development` and `DEV_AUTH_BYPASS=true` in `apps/web/.env.local`, `/login` displays a **Dev Sign-In (local only)** button.
- Clicking it signs you in as `dev.student@psgitech.ac.in` so you can test protected routes (`/experiences/[id]`, `/questions`, `/analytics`, `/contribute`, `/upload`, `/my-experiences`).
- To test admin behavior locally, add `dev.student@psgitech.ac.in` to `ADMIN_EMAILS` in `apps/web/.env.local`.
- Never enable `DEV_AUTH_BYPASS` in production; `auth.ts` ignores it whenever `NODE_ENV !== "development"`.

## 3. Build and type checks

Before pushing, run both typechecking and the production build from `apps/web`:

```bash
cd apps/web
npm run typecheck
npm run build
```

Both commands must pass with zero errors.

## 4. End-to-end (E2E) testing before opening a PR

Test your changes end-to-end against a running local server and seeded MongoDB before opening a pull request:

1. **Public flows**:
   - Visit `/`, `/experiences`, `/about`, `/privacy`, `/terms`, and `/contact`.
   - Search and filter in `/experiences` and open a company share page (`/companies/[slug]`).
   - Verify guest gating: opening a record detail or `/contribute` while signed out redirects to `/login`.
2. **Authenticated flows** (using **Dev Sign-In** locally):
   - Open an experience detail page (`/experiences/[id]`) and verify rounds, questions, coding problems, and original writeup tabs.
   - Check `/questions` filters and `/analytics` charts.
   - Submit a new experience through `/contribute`, view it in `/my-experiences`, edit it, and delete it.
   - If you touched `/upload` or `/api/extract`, test both valid text-based PDFs and invalid/unreadable files.
3. **Responsive and console checks**:
   - Test desktop (`1440px`) and mobile (`390px`) viewports with no horizontal overflow.
   - Check browser DevTools console and server logs for uncaught errors or 500 responses.

## 5. Rules for commits and PRs

- **Do not commit secrets or personal data**: never commit `.env`, `.env.local`, real candidate writeups, or personal email addresses (`@gmail.com`, `@yahoo.com`, etc.). CI enforces `dataset-guard` on every PR.
- **Keep PRs focused**: one bug fix or feature per PR.
- **Fill out the PR template completely**:
  - **What**: concise summary of the change and the issue number it addresses (`Closes #...`).
  - **Why**: the problem or motivation behind the change.
  - **Testing**: exact commands run (`npm run typecheck`, `npm run build`) and the E2E flows verified locally.
  - **Proof / Screenshots**: attach before/after screenshots or a short screen recording for UI changes, or terminal output for backend/API changes.
