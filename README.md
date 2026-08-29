# Lumina LMS

Lumina is a full-stack learning management system built with Next.js, React, TypeScript, MongoDB, and Tailwind CSS. It includes public marketing pages, secure student accounts, email verification, protected dashboards, server-validated lesson progress, quizzes, assignments, certificates, analytics, and a Gemini-powered lesson tutor.

## Requirements

- Node.js 22 or newer
- npm 10 or newer
- MongoDB 7/8 or MongoDB Atlas
- Resend account and verified sender domain for production email
- Google AI Studio Gemini API key for production Lumi responses
- MongoDB Database Tools if using the backup script

## 1. Install

```bash
git clone YOUR_REPOSITORY_URL lumina
cd lumina
npm ci
cp .env.example .env.local
```

## 2. Configure environment

Edit `.env.local`:

```env
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=lumina
AUTH_SECRET=replace-with-a-long-random-value
APP_URL=http://localhost:3000

RESEND_API_KEY=
EMAIL_FROM=Lumina <learn@your-domain.com>

GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash

BACKUP_DIR=./backups
BACKUP_RETENTION_DAYS=14
```

Generate a session secret:

```bash
openssl rand -base64 48
```

Never commit `.env.local`. Use the hosting provider's encrypted secret manager in production.

### Development without provider keys

- Without `RESEND_API_KEY`, verification email content and its link are written to the server console.
- Without `GEMINI_API_KEY`, Lumi returns a clearly identified development response.
- Production intentionally returns an unavailable error when either required provider is missing.

## 3. Run locally

Start MongoDB, then run:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create an account at `/signup`, and use the verification link printed in the terminal when running without Resend.

## Useful commands

```bash
npm run dev          # development server
npm run lint         # ESLint
npm test             # automated tests
npm run test:watch   # interactive test runner
npm run build        # production build
npm start            # production server after build
npm run check        # lint + tests + production build
npm run backup       # compressed MongoDB backup
```

## Email verification

1. Create a Resend API key.
2. Verify the domain used by `EMAIL_FROM`.
3. Add the key and sender to the production environment.
4. Set `APP_URL` to the canonical HTTPS deployment URL.

New users receive a one-time verification link. Only a SHA-256 hash of the token is stored. Tokens expire after 24 hours and are removed automatically by a MongoDB TTL index. Resending is rate-limited.

## Lumi AI tutor

Create an API key in Google AI Studio, set `GEMINI_API_KEY`, and optionally change `GEMINI_MODEL`. Lumi requests are sent only from the server through Gemini's `generateContent` API. The API key never reaches the browser. Lumi is authenticated, rate-limited per learner, lesson-aware, instructed not to reveal answers to active graded assessments, and its exchanges are stored in `aiMessages` for conversation continuity and moderation review. Gemini API free-tier availability and quotas depend on Google, the selected model, and your region; configure billing and quota alerts before relying on it in production.

The tutor lives at `/dashboard/lumi`.

## Database collections

- `users`: hashed credentials, role, account state, verification status
- `tokens`: hashed verification/recovery tokens with TTL expiry
- `progress`: unique watched ranges and server-calculated completion
- `quizAttempts`: answers, server-calculated scores, pass state
- `submissions`: assignment content and grading state
- `certificates`: issued certificate snapshots
- `aiMessages`: Lumi conversation records
- `contacts`: support requests
- `rateLimits`: expiring API throttling buckets

Critical indexes are created automatically. For high-volume deployments, run index creation as a controlled release migration instead.

## Security controls

- bcrypt password hashing with cost 12
- Signed HTTP-only, same-site session cookies
- Secure cookies in production
- Seven-day session expiration
- Middleware-protected student routes
- Zod input validation
- Generic login errors that do not reveal account existence
- MongoDB-backed login, signup, verification, and Lumi rate limits
- Server-side quiz scoring
- Server-side merging and validation of watched ranges
- Security and privacy response headers
- Structured JSON audit/security logs
- No committed secrets

Always deploy behind HTTPS. Configure a managed web application firewall and platform-level DDoS protection for public launches.

## Analytics

`/dashboard/analytics` reads live MongoDB data and displays:

- Overall course completion
- Verified learning time
- Lessons mastered
- Quiz average and score trend
- Weekly learning engagement
- Skill-strength analysis
- Assignment activity
- Personalized Lumi insight

## Monitoring

The health endpoint is:

```text
GET /api/health
```

It checks the application and MongoDB and returns HTTP `200` when healthy or `503` when unavailable. Configure an external uptime monitor to check it every minute and alert after two consecutive failures. Application events are emitted as structured JSON to stdout; send container/platform logs to Datadog, Grafana Loki, Better Stack, or your preferred collector.

Recommended alerts:

- Health endpoint unavailable for two minutes
- HTTP 5xx rate above 2%
- p95 API latency above two seconds
- MongoDB connection saturation
- Email or Gemini provider error rate above 5%
- Backup job failure or no successful backup in 24 hours

## Backups and restoration

Install MongoDB Database Tools and run:

```bash
MONGODB_URI="your-uri" MONGODB_DB="lumina" npm run backup
```

The script writes a compressed timestamped archive to `BACKUP_DIR` and deletes local archives older than `BACKUP_RETENTION_DAYS`. Schedule it daily with cron or a cloud scheduler, copy archives to encrypted object storage, and test restoration monthly.

Restore an archive into a separate database first:

```bash
mongorestore --uri="your-uri" --nsFrom="lumina.*" --nsTo="lumina_restore_test.*" --archive="backups/ARCHIVE_NAME.archive" --gzip
```

MongoDB Atlas users should additionally enable continuous cloud backups and point-in-time recovery. Never rely on application-host local disk as the only backup.

## Docker deployment

For local Docker deployment, set the application Mongo URI in `.env.local` to `mongodb://mongo:27017` and run:

```bash
docker compose up --build
```

The image uses a multi-stage Node 22 Alpine build, runs as a non-root user, includes a container health check, and starts the Next.js standalone server.

## Vercel deployment

1. Import the repository into Vercel.
2. Add every required environment variable for Production and Preview.
3. Set `APP_URL` to the production HTTPS domain.
4. Allow network access from Vercel to MongoDB Atlas.
5. Deploy and confirm `/api/health` returns `200`.
6. Register the deployment domain with Resend and update `EMAIL_FROM`.

`vercel.json` supplies regional and security-header defaults. Change the region if most students are outside South Asia.

## Continuous integration

`.github/workflows/ci.yml` runs installation, linting, tests, and the production build for pushes and pull requests. Protect the production branch and require CI to pass before merging.

## Production launch checklist

- Configure MongoDB Atlas production cluster and backups
- Rotate `AUTH_SECRET` before receiving real users
- Configure Resend and verify the sender domain
- Configure the Gemini API project with quota and billing alerts
- Deploy behind HTTPS
- Confirm verification emails and Lumi responses
- Configure uptime and error alerts
- Run `npm run check`
- Test signup, verification, login, progress, quiz, assignment, and analytics
- Run and restore a test backup
- Review privacy policy and retention requirements for your jurisdiction

See [ARCHITECTURE.md](./ARCHITECTURE.md) for system boundaries and design notes.
