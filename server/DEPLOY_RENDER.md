# Render backend deploy checklist

Your build succeeded; the app exits because **environment variables are not set on Render**.

Log line `injecting env (0) from .env` is normal (no `.env` file in Git).  
Render must inject variables via the **Environment** tab — they are **not** read from GitHub.

## Step-by-step (Render dashboard)

1. Open https://dashboard.render.com
2. Click your **Web Service** (the API, not Static Site)
3. Left menu: **Environment**
4. Click **Add Environment Variable** and add each row below (copy values from your local `server/.env`):

| Key | Example / notes |
|-----|------------------|
| `SUPABASE_URL` | `https://ximubnwybhppldtdrsuj.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | starts with `sb_publishable_...` |
| `JWT_SECRET` | long random string |
| `GROQ_API_KEY` | starts with `gsk_...` |
| `CLIENT_URL` | `https://your-app.vercel.app` (or localhost until Vercel is live) |

5. Click **Save Changes** (Render redeploys automatically)
6. Open **Logs** — you should see `Supabase connected...` and `Server running on port ...`
7. Test: `https://YOUR-SERVICE.onrender.com/test`

## Common mistakes

- Variables added on **Vercel** instead of **Render** (frontend vs backend)
- Typo in names: must be `SUPABASE_URL`, not `SUPABASE_URI` or `DATABASE_URL`
- Using `NEXT_PUBLIC_*` on Render — use `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (aliases also work)
- Saving env vars but not redeploying — always use **Save Changes** to trigger deploy
- `render.yaml` with `sync: false` — if you used Blueprint, you must **enter values when prompted** or fill them in Environment after create

## Service settings (confirm)

| Setting | Value |
|---------|--------|
| Root Directory | `server` |
| Build Command | `npm install` |
| Start Command | `npm start` |

Do **not** set `PORT` manually.
