# Frontend — Smart Curriculum Activity and Attendance

React 19 + Vite single-page application. See the
[project README](../README.md) for full setup; this file covers the frontend.

## Quick start

```bash
npm install
cp .env.example .env
npm run dev          # http://localhost:5173
```

The backend must be running on port 8000. The Vite dev server proxies `/api`
to `http://127.0.0.1:8000`, so the browser only ever talks to one origin and
there are no CORS surprises in development.

```bash
npm run build        # production bundle in dist/
npm run preview      # serve the production build
npm run lint
```

## Environment variables

| Variable | Purpose |
|----------|---------|
| `VITE_API_BASE_URL` | Base URL of the API. Leave **empty** in development to use the dev-server proxy. Set it to the API origin in production, e.g. `https://api.example.com`. |
| `VITE_PROXY_TARGET` | Optional: change the dev proxy target if the backend is not on `127.0.0.1:8000`. |

No secrets belong in this file — anything prefixed `VITE_` is embedded in the
bundle and visible to users.

## Structure

```
src/
├── main.jsx          Providers: Router → Toast → Auth → App
├── App.jsx           Route table + ProtectedRoute role guard
├── layouts/          DashboardLayout: sidebar, topbar, mobile drawer
├── pages/            Login, Notifications, Profile, NotFound
│   ├── student/      Dashboard, Attendance, AttendanceDetail, Assignments,
│   │                 Activities, Updates
│   ├── faculty/      Dashboard, Classes, MarkAttendance, AttendanceHistory,
│   │                 Assignments, Activities, Updates, Reports
│   └── admin/        Dashboard, Students, Faculty, Departments, Classes,
│                     Subjects, FacultyAssignments, Reports, AcademicYears,
│                     Settings
├── components/       UI.jsx      — Card, StatCard, ProgressRing, Select, Field…
│                     States.jsx  — Loading, Empty, Error, AsyncSection
│                     Modal.jsx, NotificationBell.jsx
├── context/          AuthContext (session), ToastContext (feedback)
├── hooks/            useApi (loading/error/data/refetch), useDebounced
├── services/         api.js (axios instance + interceptors), endpoints.js
├── utils/            format.js — dates, labels, colours, sorting
└── index.css         Design system: CSS custom properties + components
```

## Conventions

**Fetching data.** Use `useApi` and render with `AsyncSection` so every screen
has loading, error, empty and success states:

```jsx
const { data, loading, error, refetch } = useApi(() => studentApi.assignments(), [])

<AsyncSection
  loading={loading} error={error} onRetry={refetch}
  isEmpty={(data?.length ?? 0) === 0}
  emptyTitle="No assignments available."
  emptyMessage="Published assignments will appear here."
>
  {/* content */}
</AsyncSection>
```

**Calling the API.** Add the call to `services/endpoints.js` rather than using
axios directly in a component. The shared instance attaches the JWT and signs
the user out on `401`.

**Errors.** Convert failures with `readError(err)` and show them through
`useToast()` — never surface a raw exception.

**Styling.** Use the existing class names and CSS custom properties in
`index.css`. Avoid inline styles except for one-off dimensions.

**Thresholds.** Never hard-code 75 / 65. The API returns `thresholds` with
attendance responses; pass them to `percentageColor()` and `statusFor()`.

## Responsive behaviour

* ≥ 1180 px — full sidebar, multi-column dashboards
* 780–1180 px — condensed grids
* < 780 px — sidebar becomes a drawer behind the hamburger, cards stack, and
  tables marked `.data.responsive` reflow into labelled rows using `data-label`

## Accessibility

Semantic landmarks, labelled inputs, `aria-invalid` with inline error text,
`aria-pressed` on attendance toggles, Escape-to-close and focus handling in
modals, visible focus rings, and a live region for toasts.
