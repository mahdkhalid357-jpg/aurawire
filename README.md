# AuraWire

An online store for tech accessories (semester project).

- **Frontend:** React + TypeScript + Vite (project root)
- **Backend:** ASP.NET Core 10 Web API with ASP.NET Core Identity (`AuraWire.API/`)
- **Database:** PostgreSQL via Entity Framework Core (Npgsql)

Features: product catalogue with search, filters and sorting, cart and wishlist, guest and account
checkout (Cash on Delivery), order tracking, and an admin dashboard for products, photos, stock and orders.

## Run locally

Requirements: .NET 10 SDK, Node.js 22+, PostgreSQL.

1. Store your local database password (once):
   ```
   cd AuraWire.API
   dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5432;Database=AuraWireDB;Username=postgres;Password=YOUR_PASSWORD"
   ```
2. Start the API (it creates the tables and starter products automatically):
   ```
   cd AuraWire.API
   dotnet run
   ```
3. In another terminal, start the frontend from the project root:
   ```
   npm install
   npm run dev
   ```
4. Open http://localhost:5173

To create an admin account locally, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` with
`dotnet user-secrets set` and restart the API.

## Deploy on Railway

Create one Railway project with three services, all from this GitHub repo:

| Service | Settings |
|---|---|
| **PostgreSQL** | Add → Database → PostgreSQL |
| **API** | Root directory: `/AuraWire.API` (builds with the Dockerfile) |
| **Web** | Root directory: `/` (builds with `npm run build`, runs `npm start`) |

**API variables**

| Variable | Value |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `FRONTEND_URL` | The Web service's public URL, e.g. `https://aurawire-web.up.railway.app` |
| `ADMIN_EMAIL` | Admin login email |
| `ADMIN_PASSWORD` | Admin password (8+ chars, upper, lower, number, symbol) |

Also add a **Volume** to the API service mounted at `/app/wwwroot/uploads` so uploaded
product photos survive redeploys.

**Web variables**

| Variable | Value |
|---|---|
| `VITE_API_URL` | The API service's public URL, e.g. `https://aurawire-api.up.railway.app` |

Generate a public domain for both the API and Web services (Settings → Networking).
After changing `VITE_API_URL`, redeploy the Web service, because the URL is built into the site.
