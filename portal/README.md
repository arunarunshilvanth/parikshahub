# PH-09 • Local exam portal

Run commands from the project root. The setup program mounts three service routers, adds local keys to the ignored .env and adds one server to npm run dev. It also keeps the ten-candidate CLI scoring fixture separate from the browser practice groups.

    node portal/setup.mjs YOUR_LOCAL_CANDIDATE_UUID
    npm --prefix portal ci
    npm run portal:build
    npm run typecheck
    npm run build
    npm run portal:keys

Restart npm run dev. Open http://127.0.0.1:5173. Use a private window for each role, distinct browser profiles or sign out between roles. All tabs in one browser profile share the same session. Never share the key output. After editing React run npm run portal:build and refresh. The portal serves built Vite files and a small Express API on the same port. Secrets stay outside the frontend bundle.

## Walkthrough

1. Candidate opens the existing profile using the local candidate key. Download its previously issued PDF. Alternatively register a fictional candidate using a new email and keep the new login key. Rank the three districts and submit the practice application. Pay through the existing simulator. A delayed confirmation appears on automatic refresh. For a normal delayed callback demo start npm run dev with GATEWAY_DELAY_MS=5000 and GATEWAY_DUPLICATE_CALLBACK=true in the server terminal.
2. For a new profile sign in as Admin and select that profile. Allocate a seat and wait for the seat number, then generate a ticket. Each new candidate has a separate single-person practice exam to avoid changing the frozen EXAM2026 roster. New cards without photos are sample tickets. Skip this step for the already assigned candidate.
3. Use Scan hub and select the same profile. Interrupt halfway, resume, wait until every sheet is ready and replay from Hub B. The generator prepares a fictional exam with this candidate's ID and shift plus simulated peers. New groups default to 10 sheets. Set PH_DEMO_SHEETS to 3–50 to change this. Replays reuse the same IDs. This is a simulation, not a file picker or proof of real exam attendance.
4. Admin selects the same profile. Score the provisional paper. When all scores appear, re-score the revised key. After V2 has all scores, release the practice results. Release is a deliberate action and has no undo button.
5. Candidate signs in again. Review the raw and normalised marks and the question-level explanation. A separate registered candidate can repeat the walkthrough with an independent practice group.

## Code map

portal/src.jsx renders the three workspaces. portal/server.mjs checks roles and uses server-side HTTP calls. Internal routes run in their own services and require the internal key. Applications owns candidate details and roster publication. Logistics owns allocation and file access. Results owns the simulator, scan states, scoring jobs and release gate. Admin actions use the existing BullMQ workers. The portal does not read the services' databases directly.

## Local limits

Use fictional data only. The keys are local demo credentials. Registered access keys are shown once. The .portal-accounts directory maps their hashes to demo profiles. Sessions are in memory, so sign in again after restart. The local admin and scanner may choose any registered demo profile. Keep the original backend ports private. This does not harden existing endpoints, implement public identity management, automated scheduled release, manual review, real-person uploads or deployment. The portal polls for status every 3.5 seconds and depends on all three services. It is not designed for public traffic.
