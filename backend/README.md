# NLAMS Backend

TypeScript + Express API for the National Land Acquisition & Management System.

## Requirements

- Node.js 24 or later
- MongoDB (local instance or Atlas)

## Run locally

1. Copy `.env.example` to `.env` and replace both JWT secrets with distinct random values of at least 64 characters. On PowerShell, run this twice for two independent 96-character secrets:

   ```powershell
   $bytes = [byte[]]::new(48)
   [Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
   [Convert]::ToHexString($bytes)
   ```

2. Install packages with `npm install`.
3. Start MongoDB.
4. Run `npm run dev`.
5. In VS Code, start the `nlams-api-test` and `nlams-mongodb-test` MCP servers
   from `.vscode/mcp.json`.

The API listens on port `5000` by default. Once it has connected to MongoDB,
the development terminal prints a clickable health-check URL
(`http://localhost:5000/health`). Database readiness is available at `GET /ready`.

The assistant is a built-in, rule-based guide for common workspace questions.
It requires no API key, external provider, or paid service, and does not access
live workspace records. Assistant requests are limited to 10 per signed-in
user per minute.

## Provision the first administrator

Public registration always creates a pending LRB account and cannot grant an
administrator role. To provision the first administrator, set
`BOOTSTRAP_ADMIN_NAME` and `BOOTSTRAP_ADMIN_EMAIL` in `backend/.env`, then run:

```powershell
npm run admin:create
```

If that email already belongs to an active account, the command promotes that
account, preserving its password. Otherwise, also set
`BOOTSTRAP_ADMIN_PASSWORD` in `backend/.env` to a unique password of at least
12 characters; the command creates a new administrator account and stores only
its bcrypt hash. Do not put the password directly in the command line.

The command refuses to run if an administrator already exists. Remove the
bootstrap values from `backend/.env` after successful provisioning. The
administrator can then sign in and review new registrations under **Account
verification**.

## MCP API testing

This workspace provides a local-only stdio MCP server in `.vscode/mcp.json`.
After installing backend packages, start the backend and start the
`nlams-api-test` server in VS Code. It provides:

- `nlams_health` — checks `/health` and `/ready`.
- `nlams_api_request` — sends GET, POST, or PATCH requests to `/api/v1` routes
  (and the two health routes), returning status and response body.

Login access tokens and refresh cookies are retained in memory by that MCP
process for follow-up requests. Signup creates a pending account without an
authenticated session. Restart the MCP server to clear retained credentials.
The MCP target accepts only `localhost`, `127.0.0.1`, or `::1`, and requests
cannot be redirected to external hosts. Set `MCP_API_BASE_URL` to another
loopback port if the API is not running on port `5000`.

## MCP MongoDB testing

The separate `nlams-mongodb-test` server reads the MongoDB URI from
`MCP_MONGODB_URI`, falling back to `MONGODB_URI` in `backend/.env`. For safer
testing, set `MCP_MONGODB_URI` to a dedicated database user with read-only
permissions rather than using an administrative MongoDB account. The server
does not print or return connection credentials.

Available read-only tools:

- `nlams_mongo_status` — connect and show the database name.
- `nlams_mongo_list_collections` — list collection names.
- `nlams_mongo_inspect_collection` — show estimated document count and indexes.
- `nlams_mongo_find_documents` — sample up to 20 documents with scalar equality
  filters and optional field selection.

There are no write, delete, update, aggregation, or arbitrary MongoDB command
tools. Password hashes, OAuth IDs, refresh-token hashes, and other token fields
are excluded from samples. Start the server through **MCP: List Servers** in
VS Code after configuring MongoDB.

## Implemented routes

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/v1/auth/register` | Create an LRB account |
| POST | `/api/v1/auth/login` | Authenticate and issue access/refresh tokens |
| POST | `/api/v1/auth/refresh` | Rotate the HttpOnly refresh cookie |
| POST | `/api/v1/auth/logout` | Revoke the refresh session |
| GET | `/api/v1/users/me` | Return the authenticated user's profile |
| PATCH | `/api/v1/users/me` | Update the authenticated user's profile and profile photo |
| GET | `/api/v1/users/pending-verification` | List pending accounts for administrators |
| PATCH | `/api/v1/users/:id/verification` | Approve or reject a pending account |
| GET, POST | `/api/v1/workspace/land-parcels` | List or register land parcels |
| PATCH | `/api/v1/workspace/land-parcels/:id/status` | Update a parcel's acquisition status |
| GET, POST | `/api/v1/workspace/compensation` | List or register compensation awards |
| PATCH | `/api/v1/workspace/compensation/:id/status` | Update a compensation status |
| GET, POST | `/api/v1/workspace/rehabilitation` | List or register rehabilitation cases |
| PATCH | `/api/v1/workspace/rehabilitation/:id/status` | Update a rehabilitation status |
| POST | `/api/v1/assistant/chat` | Send conversation messages to the Bhoomi Setu assistant |

Login returns an access token in the response body and an HttpOnly,
SameSite=Strict refresh cookie. Public signup does not accept a role and creates
an inactive account with `verificationStatus: "pending"`; it does not issue a
session. Administrators must review the submitted name, designation, state, and
district against authorized records before approving or rejecting the account.
Approval activates the account; rejection keeps access blocked. No external
staff directory or automatic identity-check API is currently integrated.
Administrator accounts must be provisioned through a trusted operations
process; public signup cannot grant privileged roles. Passwords require at
least 8 characters and are hashed with bcrypt.
Signed-in users can edit their name, position, state, district, and JPEG profile
photo from the sidebar. Profile photos are resized in the browser and stored
with the user's profile.
Workspace routes require a bearer access token. Lists and status updates are
restricted to the authenticated user's state and district, except that central
and administrator roles can list across locations. Creating a record requires
an account with both a state and district assigned; records are assigned those
values by the API rather than trusting location fields from the request.

## Scripts

- `npm run dev` — development server with restart-on-change
- `npm run mcp:mongodb` — start the MongoDB testing MCP server over stdio
- `npm run build` — compile to `dist/`
- `npm start` — start the compiled server
- `npm run typecheck` — strict TypeScript check
- `npm test` — API foundation tests

The workspace currently stores and tracks parcel, compensation, and
rehabilitation records. Land-parcel records accept optional GeoJSON boundaries
and house numbers. Map popups show parcel details only when a saved, authorized
parcel boundary matches the clicked location; satellite imagery does not
provide owner or address information. A full GIS import/editor workflow,
proposal lifecycle persistence, documents, Google OAuth, sockets, notifications,
and audit event persistence remain for subsequent backend milestones. The
dashboard's project workflow dialog presents the current stage progression for
the illustrative proposal register.
