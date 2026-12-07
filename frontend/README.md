# Frontend

This directory contains the Teamisty React/Vite web application. Password signup asks for a username, email, and password, then signs the user in and loads their profile. The display name starts as the username.

For local signup and sign-in, start User & Team with its migrated database. Set `VITE_API_BASE_URL=http://localhost:3001` in `infra/compose/.env` for Compose or `frontend/.env.local` for Vite on the host. Open the frontend at `http://localhost:5173`, which is allowed by the default User & Team CORS configuration. When the gateway is available, set the variable to its public API base URL, including its API prefix.

The frontend keeps the access token in memory. It restores the session through the HTTP-only refresh cookie on reload, renews the access token after its lifetime, and revokes the refresh session on sign-out.

After sign-in, `/teams` opens the searchable team directory with its own top bar. Team cards include the member count, an initials preview, the team update time, and the open task count when Task Service is reachable. The list API returns these fields together. Selecting a team opens `/teams/:teamId/board`. Use the sidebar to switch teams or open `/teams/:teamId/members` and `/teams/:teamId/settings`. The account menu offers System, Light, and Dark themes.

The shared notification bell sits in the directory top bar and team sidebar. Every 15 seconds while the browser tab is visible, it checks invitations and the activity unread count. Set `VITE_NOTIFICATION_API_BASE_URL=http://localhost:3003` for direct local development or to the public API prefix when using a gateway. Notification Service verifies the same access tokens as User & Team. Task read state is stored by Notification Service. Invitation actions use User & Team, with read flags stored by this browser.

The Board route loads columns and tasks from Task Service and shows a loading state while statuses are provisioned. Use the search field to filter cards. Press Enter on a card to edit it, or press Space and use the left and right arrow keys to move it. The Compose environment example routes board requests through the gateway. If `VITE_TASK_API_BASE_URL` is unset, the board connects directly to Task Service on port 3002. Members shows the active roster and its role management actions. Owners and Leaders can invite a registered teammate by exact email or username. Invitees accept or decline on `/teams`. Settings shows the current team name and allows owners to delete it after typing the name.

Google sign-in needs the OAuth client configured in User & Team. For local development, register the backend redirect URI `http://localhost:3001/auth/google/callback` with Google. Set the User & Team `GOOGLE_SIGN_IN_SUCCESS_URL` to `http://localhost:5173/auth/google/callback` so the browser returns to the frontend and restores the session. Use `localhost` consistently for the frontend and API during this flow.

## Local container verification

Build from the monorepo root so npm workspace files are available:

```bash
docker build \
  --file frontend/Dockerfile \
  --tag teamisty/frontend:local \
  .
```

Run the Vite development container and open the application:

```bash
docker run --rm --publish 5173:5173 teamisty/frontend:local
```

Browse to `http://localhost:5173`.

## UI design guidelines

The authentication screens share a rounded white card with a soft shadow. Open `/sign-in` or `/sign-up` directly. On desktop, the card sits next to the decorative Kanban illustration on one continuous background. Below 900px the illustration is hidden and the card is centered. The signed-in workspace uses neutral light and dark surfaces with a purple accent. The sidebar is 72px wide on desktop and 60px on mobile.

### Typography and colors

Use bundled **Inter**, followed by `system-ui` and `sans-serif`. Use weights 400–800 for body text, form controls, and headings.

| Purpose | Hex |
| --- | --- |
| Page background | `#F6F5FA` |
| Card and input surfaces | `#FFFFFF` |
| Primary text and button | `#1B1B1D` |
| Primary button hover | `#34313F` |
| Secondary text, muted text, and hints | `#4F4C5E`, `#5E5B6B`, `#6B6878` |
| Placeholder text | `#777484` |
| Input and secondary button borders | `#DAD8E0` |
| Divider | `#E6E4EC` |
| Yellow, purple, lavender, and pink accents | `#F7E3A1`, `#8F7CEF`, `#D5CEFA`, `#FAD3DD` |
| Kanban column background and heading | `#ECEAF6`, `#3F3B52` |

### Components and accessibility

- Use the bundled [Teamisty logo](src/assets/logo.png) in the form card and workspace sidebar.
- Use 52px authentication inputs and buttons with a 12px radius. Use workspace controls with a 6px radius and cards and dialogs with an 8–12px radius.
- Keep form labels visible. Announce field errors and link them to their inputs. Placeholder text has at least 4.5:1 contrast on white.
- Keep Lucide icons for interface controls. Use the official multicolour Google mark on the Google sign-in button. [Google Identity branding guide](https://developers.google.com/identity/branding-guidelines)
- Use Animate UI for interface animations. Sign-in and signup open without entrance motion. Switching forms uses its entrance and height effects while keeping the Kanban illustration still. Follow the browser's reduced-motion preference. [Animate UI Effect](https://animate-ui.com/docs/primitives/animate-ui/effect) · [Animate UI Auto Height](https://animate-ui.com/docs/primitives/animate-ui/auto-height)
- Reuse shared tokens in `src/styles.css` and check layouts across desktop, tablet, and mobile.
