# Lumina architecture

Lumina uses the Next.js App Router for public pages, protected product screens, and server API routes. MongoDB is the system of record. Server code is organized around focused utilities for connections, sessions, input validation, tokens, email, rate limits, and structured logging.

## Identity

Passwords are hashed with bcrypt. Successful authentication creates a signed JWT in an HTTP-only cookie. `src/proxy.ts` validates that cookie before protected routes load; APIs additionally load the active user from MongoDB. Email verification tokens are random, stored only as hashes, consumed once, and expired through a TTL index.

## Learning integrity

The video client submits watched ranges, never a trusted completion flag. The server clips invalid positions, rejects implausibly large segments, merges overlap, calculates unique watched seconds, and completes a lesson at 70%. Quiz answers are scored server-side and attempts are immutable records. Analytics derive from these stored events.

## External providers

- Resend delivers verification messages. Development logs a preview when no key is set.
- Google Gemini powers Lumi from a server-only `generateContent` route. The system instruction prevents direct answers to active graded work, requests are rate-limited, and exchanges are stored.
- MongoDB Atlas or a self-hosted replica set provides primary data and managed backups.

## Operations

`/api/health` verifies MongoDB connectivity. Logs are JSON for ingestion by an external collector. Docker uses a standalone multi-stage build, non-root runtime, and container health check. GitHub Actions runs lint, unit tests, and production compilation. `scripts/backup-mongodb.sh` creates compressed archives with retention; production should additionally use provider point-in-time recovery.
