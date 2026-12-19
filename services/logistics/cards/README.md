# PH-06 • Hall tickets

Use the existing PH-05 project root. The package adds files under services/logistics/cards only.
Run the setup script once from your project root. It adds scripts to package.json and appends storage credentials to the ignored .env if absent. Keep .env private. The other Compose project is named phstorage to leave your PostgreSQL and Redis containers alone. MinIO listens locally on 9010 and the console on 9011.

## Commands in order

    npm install pdf-lib@1 qrcode@1 @aws-sdk/client-s3@3
    npm install -D @types/qrcode@1
    node services/logistics/cards/setup.mjs
    npm run cards:storage
    npm run typecheck
    npm run build
    npm run cards:check

Start npm run dev in Terminal 1. In Terminal 2 set $env:CARD_NAME = "Arun" and optionally set $env:CARD_PHOTO to an absolute path to a trusted JPG or PNG under 5 MB before first issuance. Run npm run cards:issue to create a private local copy at $HOME/ParikshaHub-ticket.pdf for a single-candidate roster. A later export replaces that local copy. Supply a Latin-script demo name for the PDF's built-in font. First issue freezes the photo and name. Reissuing after profile changes is separate work. The multi-candidate demo uses placeholders except for an optional CARD_CANDIDATE matching a specific ID. No candidate-facing download route is exposed.

## Read the code in this order

1. schema.sql gives each assigned candidate one stable ticket token per exam.
2. issue.ts reads Logistics assignments. It registers pending cards before enqueueing. Re-running the command repairs a gap if the publisher dies before enqueueing.
3. core.ts uses the token as the BullMQ job ID. A worker handles one PDF at a time per job. Completed messages can be removed because PostgreSQL holds the durable status.
4. pdf.ts draws the assigned centre, district, shift and seat, plus a QR URL. storage.ts writes a private object using a conditional create. A retry after upload reuses the same object and finishes the database update. A retry after that update sees a finished row and exits.
5. start.ts exposes verification on 127.0.0.1:5005. An active issued token returns VALID. Unknown or revoked tokens return INVALID. The URL contains no photo or candidate details. Localhost only works on this computer.
6. check.ts creates a unique isolated exam and queue. child.ts pauses at the fifth upload. The parent kills that test process, starts a replacement and waits for BullMQ to reclaim the stalled job. No manual Ctrl+C needed. One test card is withdrawn after the count check. Each run keeps ten small synthetic PDFs and a test exam for inspection.

## Interview notes

An acknowledgement can be lost even after a worker writes the file. The queue can retry delivery, so the worker must make repeated delivery safe. The database key prevents two card records. The stable object key and conditional write prevent a second PDF. Keeping files outside PostgreSQL avoids storing binary data in the assignment tables.

This is a local batch demonstration. Test queues shorten the lock to four seconds. The live worker uses thirty seconds. A full deployment still needs chunked publication, an automated pending-row sweep, a separate highly available verifier and authenticated downloads. The verifier shares the live card worker process and database here. It checks issue and revocation state, not the object on every scan. Keep the QR URL private when sharing terminal output. No 900,000-candidate run is claimed.
