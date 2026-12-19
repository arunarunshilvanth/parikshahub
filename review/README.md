# ParikshaHub · local review

Use a recent Docker Desktop with Linux containers or Docker Engine with Compose v2 supporting --wait. Run from the repository root. Only Docker is required after obtaining the source. The first build downloads images and locked npm dependencies.

    docker compose -f compose.review.yaml up --build --wait --wait-timeout 300

Open http://127.0.0.1:5174 and get the review credentials locally.

    docker compose -f compose.review.yaml exec -T web npm run portal:keys

Keep credentials private. Candidate, scan hub and admin keys belong to this installation. Sign out before switching roles. The demo applicant has a fee waiver and an assigned seat. Use a new fictional registration to demonstrate payment. For the scan and scoring walkthrough select the same profile in each role.

## Check startup

    docker compose -f compose.review.yaml ps -a
    docker compose -f compose.review.yaml exec -T web node review/smoke.mjs

The prepare job should exit with code 0. It generates review keys once, deploys Prisma migrations, initializes the simulator and service tables, prepares storage, allocates the demo seat and queues the PDF. The web health check logs in, checks the three service responses, downloads the ticket and logs out. It can take time while the card worker starts. The verifier is exposed on http://127.0.0.1:5006 for local QR verification. The QR URL is meant for the reviewing computer.

## Tests inside Docker

    docker compose -f compose.review.yaml exec -T web npm run qa:all
    docker compose -f compose.review.yaml exec -T web npm run scenario -- 2 2026
    docker compose -f compose.review.yaml exec -T web npm run qa:load

Use 1, 2, 4, 7 or 10 for a single assessment scenario. See checks/README.md for assertions and limitations. The gateway uses the PH-10 wrapper in review mode. The default late callback delay is three seconds. Set PH_REVIEW_LATE_MS=3600000 in the shell before starting Compose for the full hour. The gateway and web use the same setting and share the test receipt volume. Container benchmarks are separate from the laptop run in docs/benchmarks.

## Worker operations

    docker compose -f compose.review.yaml up -d --no-deps --scale cards=2 cards
    docker compose -f compose.review.yaml ps cards
    docker compose -f compose.review.yaml stop scores
    docker compose -f compose.review.yaml start scores
    docker compose -f compose.review.yaml restart scans
    docker compose -f compose.review.yaml logs --tail 50 prepare gateway web cards
    docker compose -f compose.review.yaml down

The worker services are seats, cards, scans and scores. They share the image and do not publish ports. The QR API runs in a separate container. To kill one replica use docker kill with its individual container ID from docker compose ps. The on-failure policy may restart crashed processes. The normal down command keeps named volumes. Restart with the single startup command. Do not use down -v if you want to keep the data.

## Boundaries

The phreview project uses dedicated named volumes and a private Compose network. Only the web and QR ports bind to the host loopback. The database and object store use fixed local demo credentials on this network. The generated login and callback keys persist in the keys volume. Never use this configuration for public deployment or real candidate data. The build excludes local credentials, generated clients, host modules, previous uploads and reports. It uses the committed schema and lockfiles. review/bind.mjs changes loopback listeners inside the image only. review/network.mjs translates local HTTP fetch destinations to Compose service names.

This packages the three existing application services, four worker roles, gateway simulator and generated scan flows. It does not add extra vendor simulators or other assessment scenarios. Fresh reviewers can start the five implemented scenarios with the commands above.
