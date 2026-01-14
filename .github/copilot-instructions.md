# Copilot Instructions for EM Student App

## Project Overview
- **Type:** Expo React Native app with file-based routing (see `app/` directory)
- **Main features:** Student/teacher dashboards, courses, packages, assignments, exams, chat, support, social feed, AI learning
- **Key directories:**
  - `app/` — All screens, organized by feature and route (e.g., `app/package/[id].tsx`, `app/support.tsx`)
  - `components/` — Shared UI components (e.g., `navbar.tsx`, `my-courses-section.tsx`)
  - `services/` — API and socket logic (e.g., `api.ts`, `support-api.ts`, `socket.ts`)
  - `hooks/` — Custom React hooks
  - `constants/`, `contexts/`, `utils/` — Theming, context, and utility logic

## Developer Workflows
- **Install dependencies:** `npm install`
- **Start development server:** `npx expo start`
- **Reset to blank project:** `npm run reset-project` (moves starter code to `app-example/`)
- **File-based routing:** Each file in `app/` (and subfolders) is a route. Dynamic routes use `[id].tsx` syntax.

## Patterns & Conventions
- **Navigation:** Use Expo Router (`router.push`, `router.back`) for navigation between screens.
- **UI:** Use shared components from `components/` and theming from `constants/theme.ts` and `contexts/ThemeContext.tsx`.
- **API calls:** Centralized in `services/` (e.g., `support-api.ts` for support/FAQ, `api.ts` for general endpoints).
- **State:** Prefer React hooks and context for state management. See `hooks/` and `contexts/`.
- **Arabic support:** Many UI strings and styles are RTL/Arabic-first. Font families are set via `Fonts` object.
- **Modals, popovers, and collapsibles:** Common UI patterns, often animated (see `components/` and `app/package/[id].tsx`).
- **Chat & real-time:** Uses socket.io (see `services/socket.ts` and support chat screens).

## Integration & Data Flow
- **Support/FAQ:** FAQ and support chat logic in `app/support.tsx` and `services/support-api.ts`.
- **Packages/Courses:** Data flows from API to screen via hooks/services, then rendered in `app/package/`, `app/course/`, etc.
- **Assignments/Exams:** Nested under packages/subjects, navigated via dynamic routes.
- **Social feed:** Post composer and media picker in `app/social.tsx`.
- **AI learning:** Specialized logic in `app/ai-learning.tsx`.

## Notable Practices
- **Do not hardcode navigation paths; use router helpers.**
- **Use shared styles and theming for all UI.**
- **Keep API logic out of components; use services/hooks.**
- **When adding new screens, follow file-based routing and group by feature.**

## Examples
- See `app/(tabs)/explore.tsx` for file-based routing and theming.
- See `components/my-courses-section.tsx` for shared UI and navigation patterns.
- See `services/support-api.ts` for API conventions.

---
For more, see `README.md` and comments in key files. Ask for clarification if a pattern is unclear or missing.
