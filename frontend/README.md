# Bhoomi Setu frontend

A responsive Next.js dashboard for the National Land Acquisition & Management
System. The signed-in project register and project stage history are served by
the backend. The unauthenticated overview remains a clearly labeled sample
workspace. Signed-in parcel, compensation, and rehabilitation records are
served by the backend; when one of these sections has no saved records,
clearly labeled illustrative examples are shown without being persisted.
New signups remain pending and cannot access the workspace until an
administrator reviews their name, designation, state, and district against
authorized records. No external personnel-verification service is connected.
An administrator account must be provisioned through a trusted process to
review and approve or reject pending registrations.

## Run locally

1. Start MongoDB and the backend by following `../backend/README.md`.
2. From this directory, run `npm install`.
3. By default, local API requests use the current website hostname on port
   `5000`. Set `NEXT_PUBLIC_API_BASE_URL` in `.env.local` if the API is hosted
   at a different address.
4. Run `npm run dev` and open `http://localhost:3000`.

### Test from a phone on the same Wi-Fi

Open the frontend on the phone using your computer's LAN IP, for example
`http://192.168.1.20:3000` (find the address with `ipconfig`). The frontend
will then contact the API at that same IP on port `5000`. Make sure the
computer's firewall allows inbound connections to ports `3000` and `5000`, and
add the exact frontend origin to `CORS_ORIGINS` in `backend/.env`, for example:

```env
CORS_ORIGINS=http://localhost:3000,http://192.168.1.20:3000
```

Replace the example IP with your computer's actual LAN IP and restart the
backend after changing its environment. For production, deploy the backend
separately and set the frontend deployment's `NEXT_PUBLIC_API_BASE_URL`
environment variable to the backend's public URL (for example,
`https://api.example.com`), then redeploy the frontend. Configure
the backend's `CORS_ORIGINS` to include the exact frontend origin
(`https://bhoomi-peach.vercel.app` for this deployment). The backend must also
be publicly reachable over HTTPS and connected to MongoDB.

The overview and theme switch can be explored without an API connection.
Sign-in and account creation use the backend's `POST /api/v1/auth/login` and
`POST /api/v1/auth/register` endpoints. The short-lived access token stays in
memory, and credentialed requests accept the HttpOnly refresh cookie. Signed-in
users can sign out from the profile area at the bottom of the dashboard
sidebar. Select the profile avatar to edit the account name, position, location,
and display photo. The backend must allow the frontend origin in `CORS_ORIGINS`.
Map parcel details use authenticated workspace records for saved GeoJSON
boundaries; owner and house-number information is never inferred from satellite
imagery. Taps without a saved boundary show clearly labeled illustrative demo
values that are not tied to the clicked location or a real property. To add a
mapped parcel, draw and export its boundary from the map, then attach that
GeoJSON file when creating the parcel record. Clicking inside a saved boundary
opens its recorded details.

The theme picker includes Sage, Midnight, Ocean, Terracotta and Lavender
palettes. It follows the operating-system light/dark preference initially and
stores an explicit selection in the browser's `bhoomi-theme` local-storage key.
Theme changes, navigation, cards and controls use short transitions; these are
reduced for visitors who prefer reduced motion.

The workspace selector offers Chhattisgarh state, Surguja district, Korba
district, and national demo views. These selector options remain illustrative;
live workspace membership management is not connected. Signed-in users with
project-creation permissions can create projects in their authorized location.
Project stages must advance one step at a time, and the project history records
the actor, timestamp, and stage transition. Search, stage filtering, and CSV
export work against the signed-in project register or the unauthenticated
sample register. The signed-in overview shows role-scoped project counts and
estimated project area; parcel, compensation, rehabilitation, deadlines, and
trends are not yet included in the live reporting metrics.
Project stage changes by other workspace members appear in the in-app
notification center. Email and SMS delivery are not configured.

## Scripts

- `npm run dev` — start the local development server
- `npm run typecheck` — run the strict TypeScript check
- `npm run build` — create the production build
- `npm start` — serve the production build
