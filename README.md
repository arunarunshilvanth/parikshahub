# ParikshaHub

A local recruitment exam portal for registration, simulated ₹500 payments, seat allocation, hall tickets, scanned sheets and explainable marks. The review stack includes three Express domain services, four BullMQ worker roles, React/Vite, PostgreSQL, Redis, MinIO and a payment simulator. Use fictional data only.

**Live URL** — Not deployed. The assessment invitation permits local review.

**Walkthrough video** — Pending recording.

**Scope** — See the [18-scenario assessment](docs/solution.md#scenario-coverage) for tested behavior and gaps.

## Start from a fresh clone

From the repository root with Docker running in Linux container mode and Compose v2 or newer supporting `--wait`, run one command. Allow network access for the first image build. No host Node installation or manual database setup is needed.

```powershell
docker compose -f compose.review.yaml up --build --wait --wait-timeout 300
```

Open [the portal](http://127.0.0.1:5174). The [QR verifier](http://127.0.0.1:5006) expects a ticket path on the same computer. The prepare container exits successfully after initialization. Get the three local keys privately.

```powershell
docker compose -f compose.review.yaml exec -T web npm run portal:keys
```

Choose Candidate, Scan hub or Admin and enter the matching CANDIDATE, SCANNER or ADMIN key. Sign out between roles. Keep keys out of screenshots, commits and recordings.

## Walk one applicant through the system

The seeded candidate has a waiver and an assigned seat. Use that login to check the PDF immediately. **For a paid journey register a new fictional candidate** in a private window. Keep the new key for the final sign-in. In each staff role select the same new profile.

| Role | Action | Expected evidence |
|---|---|---|
| Candidate | Apply with three ranked districts and pay once | A timeout can leave the fee pending. Refresh until SUCCESS and CONFIRMED. |
| Admin | Allocate, wait for a seat, then issue a ticket | Centre, shift and seat appear before the ticket becomes ready. |
| Candidate | Download the PDF | The QR link returns VALID locally. |
| Scan hub | Pause mid-upload, resume, then replay | Only missing parts transfer. The ready count reaches the expected group size once. |
| Admin | Score V1, wait for all rows, then score V2 | Both counts equal the expected group size, normally 10. |
| Candidate | Check before release | No marks are visible. |
| Admin | Release the complete group | The portal acknowledges publication. |
| Candidate | Sign back in with the saved key | Both versions and the question-level changes are visible. |

The scan flow generates a group of synthetic papers around that candidate. It does not require a scanner. Use a fresh profile for another full run.

## Reproduce the checks

Run these from the same root. The full suite includes the load test. The other commands select an individual check.

```powershell
docker compose -f compose.review.yaml exec -T web node review/smoke.mjs
docker compose -f compose.review.yaml exec -T web npm run qa:all
docker compose -f compose.review.yaml exec -T web npm run scenario -- journey
docker compose -f compose.review.yaml exec -T web npm run scenario -- 4
docker compose -f compose.review.yaml exec -T web npm run scenario -- 2 2026
docker compose -f compose.review.yaml exec -T web npm run qa:load
```

The runner accepts `all`, `1`, `2`, `4`, `7`, `10`, `11`, `journey`, `random` and `load`. The optional unsigned 32-bit seed defaults to 2026. Test IDs are fresh. The seed controls random choices. A successful suite ends with `PASS PH-10 all`. Use scenario 4 for a live crash demonstration. Watch the temporary PDF/database mismatch resolve to ten readable tickets with zero duplicates. See [operations](docs/operations.md) for the hour-delay test.

## Scale or stop

```powershell
docker compose -f compose.review.yaml up -d --no-deps --scale cards=2 cards
docker compose -f compose.review.yaml ps cards
docker compose -f compose.review.yaml up -d --no-deps --scale cards=1 cards
docker compose -f compose.review.yaml down
```

Ordinary shutdown retains named volumes. Avoid `down -v` when preserving data. The local configuration uses shared development credentials and loopback ports. Do not expose it to the internet.

## Documentation

- [Solution, architecture, assumptions and gaps](docs/solution.md)
- [OpenAPI contract](docs/openapi.yaml)
- [Events, delivery and retries](docs/events.md)
- [Operations, evidence and capacity estimates](docs/operations.md)
- [Review container details](review/README.md) and [test runner notes](checks/README.md)
