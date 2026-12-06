# Webly — Application Redesign Proposal

## 1. Executive Summary

Webly is an AI-assisted website builder: a user describes a site on the Home page, the backend asks Gemini for a template + generated files, and the Workspace renders a chat transcript, file explorer, Monaco editor, and a WebContainer-powered live preview.

The current implementation proves the concept, but the experience is a single dark screen with three cramped panes, no persistence, no error recovery, no responsive behavior, and no design system. This proposal replaces it with a **project-centric, three-mode workspace** (Build / Code / Preview), a real design system, a persistent project model, and a streaming generation pipeline. The visual direction is a calm, professional "AI IDE" — neutral surfaces, one accent color, clear hierarchy, and motion that communicates state rather than decorating it.

---

## 2. Current-State Analysis (from the codebase)

### 2.1 What exists today

| Area | Implementation | Observation |
|---|---|---|
| Routing | `App.tsx` — `/` and `/workspace` only | No project URLs, no deep-linking, no 404 |
| Home | `Home.tsx` — centered prompt + Generate button | No examples, history, templates, or validation feedback |
| Workspace | `Workspace.tsx` — chat + files + editor/preview | Fixed `100vw/110vh`, hard-coded pane widths, no resizing |
| Chat | `ChatSection.tsx` | Read-only status log; cannot iterate on the result |
| Editor | `CodeEditor.tsx` (Monaco) | Read-only viewer; edits are not written back to WebContainer |
| Preview | `Preview.tsx` | Manual refresh model; no device sizes, no console |
| State | Local `useState` in `Workspace` | Lost on refresh; `location.state.userPrompt` is the only handoff |
| Backend | `Backend/src/index.ts` — `/api/template`, `/api/chat` | Blocking request/response; no streaming, auth, rate limits, or persistence |
| Styling | Tailwind v4 utilities inline | No tokens, no shared primitives beyond Button/Input |
| Types | `types.d.ts` | `any` used in mount logic; no shared API contract |

### 2.2 Core UX problems

1. **No sense of place.** The app has two screens and no project identity. Refreshing `/workspace` loses everything because state lives only in router location state.
2. **The workspace is a dead end.** After generation, the user cannot ask for changes, edit code and see it reflected, or export the result.
3. **No feedback during the long wait.** `/api/template` + `/api/chat` run sequentially with only a spinner; users cannot tell what is happening or cancel.
4. **Fragile layout.** `h-[110vh]`, `w-[55vw]`, and fixed sidebars overflow on laptops and are unusable on tablets/mobile.
5. **Weak visual hierarchy.** Everything is `slate-900` with amber monospace headings; there is no type scale, spacing rhythm, focus state, or empty/error/loading design.
6. **No trust or safety surfaces.** API key/quota errors are dumped as raw text into the chat pane; there are no retry, diagnostics, or status patterns.
7. **Accessibility gaps.** Icon-only buttons lack labels, color contrast is inconsistent, keyboard navigation and focus management are absent.

---

## 3. Design Principles

1. **Prompt → product, visibly.** Every generation step is streamed and inspectable.
2. **The project is the primary object.** URLs, state, and persistence are organized around projects, not screens.
3. **Progressive disclosure.** Start with one prompt box; reveal files, code, and logs only when relevant.
4. **One accent, many neutrals.** Color is reserved for action and status.
5. **Keyboard-first, responsive, accessible.** WCAG 2.2 AA is a requirement, not a polish pass.
6. **Never lose work.** Autosave locally first; sync to the backend when available.

---

## 4. Information Architecture

```
/                         Home / prompt composer + recent projects
/projects                 Project gallery (search, sort, duplicate, delete)
/p/:projectId             Workspace (Build | Code | Preview)
/p/:projectId/settings    Project settings (name, framework, env, export)
/templates                Starter gallery (optional, phase 2)
*                         Not-found with recovery action
```

### Primary navigation

A slim left rail (collapsible) replaces the current unused Sidebar/Navbar/Footer:

- **Logo / Home**
- **Projects**
- **Templates** (phase 2)
- **Settings / API status** at the bottom

The workspace uses a top bar for project name, save state, framework badge, share/export, and the Build/Code/Preview switcher.

---

## 5. Visual Design System

### 5.1 Color tokens

Use semantic CSS variables (Tailwind v4 `@theme`) instead of hard-coded `slate-*` classes.

| Token | Dark (default) | Light | Use |
|---|---|---|---|
| `--bg-canvas` | `#0B0D12` | `#F7F8FA` | App background |
| `--bg-surface` | `#12151C` | `#FFFFFF` | Cards, panes |
| `--bg-elevated` | `#191D27` | `#FFFFFF` | Menus, dialogs |
| `--border-subtle` | `#232838` | `#E4E7EC` | Dividers |
| `--text-primary` | `#F2F4F8` | `#101828` | Headings/body |
| `--text-secondary` | `#98A2B3` | `#475467` | Metadata |
| `--accent` | `#7C5CFC` | `#6941C6` | Primary action |
| `--accent-hover` | `#8F73FF` | `#5932B8` | Hover |
| `--success` | `#32D583` | `#039855` | Ready/saved |
| `--warning` | `#FDB022` | `#B54708` | Quota/degraded |
| `--danger` | `#F97066` | `#D92D20` | Errors |

Dark mode is default (developer-tool convention); light mode and system preference are supported. Accent purple replaces the current amber-on-slate treatment and is used only for primary actions, active tabs, and focus rings.

### 5.2 Typography

- **UI:** Inter (or `Geist Sans`) with a 14px base, 1.45 line height.
- **Code/prompts:** `Geist Mono` / `JetBrains Mono`.
- Scale: 12 / 13 / 14 / 16 / 20 / 24 / 32 / 44. Headings use 600 weight, body 400/450, labels 500.
- Replace the monospace marketing headline with a 44px/1.1 display heading and a 16px secondary line.

### 5.3 Spacing, radius, elevation

- 4px spacing grid; pane padding 16px, card padding 20–24px.
- Radius: 6px controls, 10px cards, 14px dialogs, full for pills.
- Borders before shadows; shadows only for overlays (`0 8px 30px rgb(0 0 0 / .35)`).
- Motion: 120–180ms ease-out for hover/press; 220ms for panel transitions; respect `prefers-reduced-motion`.

### 5.4 Component primitives

Build a small, typed library under `frontend/src/components/ui/`:

`Button`, `IconButton`, `Input`, `Textarea`, `Select`, `Tabs`, `Tooltip`, `Dialog`, `Drawer`, `Toast`, `Badge`, `Spinner`, `Skeleton`, `EmptyState`, `ErrorState`, `StatusDot`, `Kbd`, `ResizablePanel`, `DropdownMenu`.

Every interactive primitive must support `variant`, `size`, `loading`, `disabled`, focus-visible rings, and `aria-*` props. Replace the current `Button`/`Input` APIs (which use `ids`, `text`, `startIcon`) with composable children-based APIs.

---

## 6. Key Screens

### 6.1 Home — "What do you want to build?"

```
┌──────────────────────────────────────────────────────────┐
│  ◆ Webly                              Projects   Docs  ◐  │
├──────────────────────────────────────────────────────────┤
│                                                          │
│              Build something for the web.                │
│        Describe it once. Iterate in a real workspace.    │
│                                                          │
│   ┌──────────────────────────────────────────────────┐   │
│   │  A landing page for a specialty coffee shop…      │   │
│   │                                                  │   │
│   │  [React ▾]  [Attach]              [Generate  ↵]  │   │
│   └──────────────────────────────────────────────────┘   │
│   Try: Portfolio · SaaS dashboard · Restaurant · Blog    │
│                                                          │
│   Recent projects                          View all →     │
│   [card] [card] [card] [card]                            │
└──────────────────────────────────────────────────────────┘
```

- Auto-growing textarea; `Cmd/Ctrl+Enter` submits; character guidance, not a hard limit.
- Framework selector (React / Next.js) maps to the existing conditional prompts.
- Example chips prefill the prompt; recent projects restore instantly from local persistence.
- Inline error banner with retry if the backend is unreachable — never navigate into a broken workspace.

### 6.2 Workspace — Build / Code / Preview

Three modes share one project state and one WebContainer instance.

**Build (default after generation)**

```
┌────────────────────────────────────────────────────────────────────┐
│ ← Projects   Coffee landing   ● Saved   React   Export ▾   [Build|Code|Preview] │
├───────────────┬───────────────────────────────────┬────────────────┤
│ Conversation  │  Live Preview                     │  Generation    │
│               │  ┌─────────────────────────────┐  │  ✓ Template    │
│ You: …        │  │                             │  │  ✓ 8 files     │
│ Webly: …      │  │      rendered site          │  │  ● Installing  │
│               │  │                             │  │  ○ Dev server  │
│ [Ask for a    │  └─────────────────────────────┘  │                │
│  change…]  ↵  │  Desktop ▾  Refresh  Open ↗        │  Logs ▾        │
└───────────────┴───────────────────────────────────┴────────────────┘
```

- Chat becomes **iterative**: follow-up prompts send the current file tree + conversation to the backend and apply diffs.
- Generation timeline shows real phases (template → files → install → server ready) with cancel and retry.
- Preview supports viewport presets (mobile/tablet/desktop), refresh, open-in-new-tab, and a collapsible console/log drawer.

**Code**

- Resizable three-pane IDE: file tree | editor | preview (optional).
- Monaco becomes editable; changes debounce-save into project state and write to WebContainer via `webcontainer.fs.writeFile`.
- Dirty indicators, breadcrumb path, keyboard save (`Cmd/Ctrl+S`), and "Revert file".
- File tree supports create/rename/delete with confirmation; folders are collapsible and remember state.

**Preview**

- Full-bleed preview with device toolbar and a status pill: `Booting → Installing → Ready → Error`.
- Error overlay shows the failing command/log tail and a "Fix with AI" action that seeds the chat.

### 6.3 Projects gallery

Card grid with thumbnail (captured preview), name, framework, updated time, and overflow menu (rename, duplicate, export, delete). Includes empty state, search, and skeleton loading.

---

## 7. Interaction & State Design

### 7.1 Project model (single source of truth)

```ts
type Project = {
  id: string;
  name: string;
  framework: 'react' | 'nextjs';
  prompt: string;
  files: Record<string, { content: string; updatedAt: number }>;
  conversation: Message[];
  createdAt: number;
  updatedAt: number;
  preview: { status: 'idle' | 'booting' | 'installing' | 'ready' | 'error'; url?: string };
};
```

- Introduce a `ProjectStore` (React context + reducer, or Zustand) instead of scattered `useState`.
- Persist to IndexedDB (idb-keyval) on every change; hydrate on load. Backend sync is additive, not required for the first paint.
- Replace `location.state.userPrompt` with `/p/:projectId`; the Home page creates a project, then navigates.

### 7.2 Generation state machine

```
idle → creating → streaming_template → streaming_files
     → installing → starting_server → ready
     ↘ error (retryable) / cancelled
```

- Use Server-Sent Events (or streaming `fetch`) from `/api/generate` so the UI can render files as they arrive.
- Keep the existing parser functions (`UiPromptParser`, `AiOutputParser`) but make them pure, tested modules with a shared `GeneratedFile` type.
- AbortController cancels in-flight requests; retry resumes from the failed phase.

### 7.3 Feedback patterns

- Toasts for save/export/copy; inline banners for recoverable errors; full-pane error state only when the workspace cannot boot.
- Skeletons for project cards and file tree; optimistic UI for rename/delete.
- Empty states always include one clear next action.

---

## 8. Backend & API Redesign

Keep Express + Gemini, but make the API project-aware and stream-friendly.

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/projects` | GET/POST | List/create projects |
| `/api/projects/:id` | GET/PATCH/DELETE | Read/rename/delete |
| `/api/projects/:id/generate` | POST (SSE) | Stream template + file events |
| `/api/projects/:id/iterate` | POST (SSE) | Apply a follow-up instruction as a diff |
| `/api/projects/:id/export` | GET | Zip download |
| `/api/health` | GET | Backend + model availability |

Implementation notes:

- Validate all bodies with the existing `zod` dependency; share request/response types with the frontend via a small `shared/` package or generated `.d.ts`.
- Move prompt construction out of route handlers into `services/generation.ts`; keep `conditional-prompts/` as versioned templates.
- Add `helmet`, CORS allow-list, per-IP rate limiting, request size limits, and structured logging (`pino`).
- Never expose the Gemini key to the browser; add `/api/health` so the UI can show a clear "API not configured" state instead of raw quota text.
- Persist projects in SQLite (Drizzle/Prisma) with a `files` JSON column for v1; the schema can later move to object storage.
- Return typed error envelopes: `{ error: { code, message, retryable } }`.

---

## 9. Accessibility & Responsive Behavior

- All icon buttons get `aria-label` + tooltip; visible focus ring using `--accent`.
- Dialogs trap focus and restore it on close; toasts use `aria-live="polite"`.
- File tree and tabs implement arrow-key navigation; editor has an accessible label.
- Minimum contrast 4.5:1 for text; status is never conveyed by color alone (icon + text).
- Breakpoints: `<768px` shows one pane at a time with a bottom tab bar (Build/Code/Preview); `768–1279px` collapses the generation panel into a drawer; `≥1280px` shows all panes. Replace fixed `vw/vh` with CSS grid and `minmax()`.

---

10. Performance & Reliability

- Lazy-load Monaco and WebContainer only on the workspace route; show a branded boot screen while WebContainer initializes.
- Memoize file-tree derivations; virtualize trees/logs over ~200 rows.
- Cache template responses by prompt hash for instant "duplicate project".
- Add error boundaries around editor, preview, and chat independently so one failure does not blank the app.
- Instrument Web Vitals and generation timings; surface a small diagnostics panel in settings.

---

## 11. Testing Strategy

- **Unit (Vitest):** parsers, file-tree builder, project reducer, mount-structure converter.
- **Component (Testing Library):** prompt composer, generation timeline, file tree keyboard behavior, error/empty states.
- **Contract:** zod schemas for every API route; mock Gemini with recorded fixtures.
- **E2E (Playwright):** prompt → workspace → files appear → preview ready; follow-up edit; refresh restores project; export downloads zip.
- **Accessibility:** axe checks in CI on Home, Projects, and Workspace.

---

## 12. Implementation Roadmap

**Phase 1 — Foundation (1–2 weeks)**
Design tokens, primitives, responsive app shell, project store + IndexedDB, new routes, Home redesign. No backend changes required.

**Phase 2 — Workspace (2–3 weeks)**
Build/Code/Preview modes, resizable panes, editable Monaco with write-back, generation state machine, preview toolbar, iterative chat UI (wired to existing endpoints first).

**Phase 3 — Streaming backend (2 weeks)**
SSE generation, project CRUD + SQLite, typed errors, health endpoint, rate limiting, export.

**Phase 4 — Polish (1–2 weeks)**
Light mode, templates gallery, thumbnails, keyboard shortcuts, a11y audit, E2E suite, analytics.

---

## 13. Success Metrics

- Time from prompt to interactive preview (target: perceived progress within 300ms, first file < 2s).
- Generation completion rate and retry rate.
- % of sessions with a follow-up iteration (target: > 40%).
- Project restore success after refresh (target: 100%).
- Lighthouse accessibility ≥ 95; no critical axe violations.
- Task success in usability tests: "change the hero text and see it in preview" without assistance.

---

## 14. Summary

The redesign keeps Webly's strongest idea — prompt to running app in the browser — and wraps it in a durable project model, a streaming and inspectable generation flow, an editable IDE, and a coherent accessible design system. The result feels less like a demo and more like a tool people can trust with real work.