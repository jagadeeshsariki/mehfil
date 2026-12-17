# Mehfil · Shaadi Seating Solver

[Open the live demo](https://main.dvlydevvmrie2.amplifyapp.com) · [Check the Lambda smoke test](https://9jsiciwb12.execute-api.ap-southeast-2.amazonaws.com/smoke)

Aarav and Ananya’s winter reception in New Delhi has 40 tables and 400 seats. The organizer has already told 396 guests where to sit. Four Mehtas have just confirmed, including Nirmala, who needs wheelchair access. How many people need new table numbers?

## Try Slice 3

1. Open the demo in a fresh private window. Start with **396 of 400** seats filled. The first visit can take several seconds while Lambda starts. The 40 round tables show heated, sheltered and doorway zones. Flame symbols mark the heaters. Wheelchair badges mark accessible tables. A dashed empty circle is a free seat. Choose **Open seats** to isolate Genda and Gulab, then clear the filter. Tap a table to inspect its guests. Seat dots show occupancy, not a fixed chair assignment.
2. Choose **Add late RSVP**. The four Mehtas join Genda. Vijay Sethi moves to Gulab. The other 395 guests keep their tables. The arrow follows the space outside the chairs. The side panel lists all moves and their reasons. Select **Replay move** for the two-table close-up. Compare **Before** and **After**, then select **Full map**. Replay uses the versions already in the browser and makes no API request. Reduced-motion mode keeps the static arrow and comparisons.
3. Choose **Test a conflict** under **Plan check**. This sends a separate fictional list of 13 guests needing wheelchair access to the same solver. There are 12 spaces. The API returns HTTP 422 before writing an event. Go back to the wedding or reload to see both versions still intact.
4. **Proven optimal** means the solver proved no valid plan scores better. **Best found** means the plan is valid and optimality is unproven. These labels follow the displayed version, including the replay comparison. An infeasible request gets a conflict explanation instead.
5. Switch between **V1 · Original** and **V2 · After RSVP**. Search by guest, family, table, ID or zone. **Save JSON** downloads the selected version without its access key. A reload retrieves the latest version from DynamoDB. **Reset demo** shows V1 again. Select **20-guest demo** in the menu for the smaller wedding.

### Bring a fictional guest list

Select **Import CSV** → **Download sample CSV**. Edit a copy, choose it, then press **Import & seat guests**. An unsuccessful import leaves the current event open. Use fictional names and accessibility data only. This public hackathon demo has no sign-in or account recovery. Access to a saved event is tied to the secret in this tab. Save a copy before closing the tab or switching events. The API refuses reads after 24 hours. [DynamoDB TTL](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html) removes expired items asynchronously, so data may remain in storage for several days.

The [downloadable CSV](frontend/public/wedding-400.csv) and [JSON seed](backend/data/wedding-400.json) come from `python3 scripts/seed.py`. UTF-8 CSV files can contain up to 128 KiB, 400 guests including late arrivals, and 400 distinct separation pairs. Include a header and at least one confirmed guest. The venue is fixed for CSV imports.

| Column | Required value |
| --- | --- |
| id | Unique alphanumeric ID, up to 32 characters. Dashes and underscores allowed after the first character. |
| name | Guest name, 1–64 characters. Quote names containing commas. |
| family | Shared family label, 1–64 characters. Use different labels for unrelated households. |
| side | bride or groom |
| elder, wheelchair | 1 for yes and 0 for no in each column |
| rsvp | confirmed or late. All late guests are confirmed in one action. |
| never_together | Blank or other guest IDs separated by a vertical bar. A pair needs to appear only once. |

## Architecture

```mermaid
flowchart LR
    A[Family organizer] --> B[Amplify Hosting<br/>React + TypeScript]
    B -->|Create, RSVP, history| C[API Gateway HTTP API<br/>throttled]
    C --> D[arm64 Lambda<br/>Python 3.13 + OR-Tools]
    D -->|plan and changes| C
    C -->|JSON| B
    D <-->|Query and conditional write| H[(DynamoDB<br/>Event and version)]
    E[Amazon ECR] -->|container| D
    D -->|counts and solve times| F[CloudWatch Logs]
    G[AWS SAM + CloudFormation] -.-> D
    G -.-> C
    G -.-> B
    G -.-> H
```

Amplify serves a static frontend. API Gateway restricts browser origins to that Amplify branch and targets one request per second with a burst of three per route. Lambda runs a native Linux arm64 CP-SAT build so the browser needs no solver. The Lambda role has basic logging and only Query and PutItem on the event table. CloudWatch receives counts, durations and status. The app avoids logging CSV bodies, names and authorization headers. Logs have seven-day retention. SAM manages the stack and its packaging resources, including an S3 deployment bucket and an ECR companion stack. Locally, Vite proxies /api to SAM on port 3000.

## Run locally on an Apple Silicon Mac

Use Python 3.13, Node 22.12+ with npm, AWS CLI v2, SAM CLI, and a running Docker engine. The application uses the arm64 AWS Lambda base image. No cloud sign-in is needed for the local demo. Run all commands from the project root.

If these tools are missing, Homebrew can install the missing packages.

```sh
brew install awscli aws-sam-cli docker docker-buildx colima
```

Start the dedicated VM if stopped. If using an existing Docker Desktop installation instead, skip the Colima command.

```sh
colima start mehfil --arch aarch64 --cpu 2 --memory 4 --disk 15 --activate=false
source scripts/docker-env.sh
docker info --format '{{.ServerVersion}} {{.Architecture}}'
```

Start the backend in terminal 1. The first build downloads the Lambda image, Python wheels and DynamoDB Local. The script creates a Docker network called `mehfil-local` and starts a private in-memory `mehfil-dynamo` container. SAM connects to it directly. Stopping this container clears local plans.

```sh
./scripts/local-api.sh
```

Start the UI in terminal 2.

```sh
npm --prefix frontend ci --ignore-scripts
npm --prefix frontend run dev
```

Open [the local demo](http://127.0.0.1:5173). For a backend change, stop the SAM process and rerun its script to rebuild the image. Stop each server with Ctrl+C. Run `docker stop mehfil-dynamo` in a shell with the project Docker environment to stop local storage. Run `colima stop mehfil` to stop the dedicated VM.

## Verify

Run the HTTP checks against the local SAM server using only the Python standard library.

```sh
python3 scripts/verify.py
python3 scripts/benchmark.py
```

Run unit tests and type-check the production frontend. Use a Python 3.13 interpreter for the virtual environment.

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python -m unittest discover -s tests -v
npm --prefix frontend run build
```

Alternatively, after SAM has built the app, test the exact Linux arm64 image without installing any Python packages on the host. Make sure the project is shared with the Docker VM.

```sh
./scripts/test-image.sh
```

The suite runs 28 tests covering hard constraints, optimal versus best-found labels, minimal moves, forced timeouts, CSV validation, shuffled input, failed imports, authorization, replay and expiry. The HTTP script independently checks every assignment and tests the JSON and CSV routes. Each benchmark run creates three separate sample events, solves their late RSVPs sequentially and reports the median and slowest times. This is a short functional benchmark.

For an optional browser check with Google Chrome installed, start the API and Vite first. Install Playwright in a temporary directory to keep the project dependencies unchanged.

```sh
PW_DIR=$(mktemp -d)
npm install --prefix "$PW_DIR" --ignore-scripts playwright
NODE_PATH="$PW_DIR/node_modules" node scripts/test-browser.cjs
NODE_PATH="$PW_DIR/node_modules" node scripts/test-mobile.cjs
```

To check the live deployment with the same temporary Playwright installation, run the following in the same terminal. Both tests start Chrome with a fresh, isolated browser context. They use synthetic guest lists that expire under the demo's normal retention policy.

```sh
URL=https://main.dvlydevvmrie2.amplifyapp.com
NODE_PATH="$PW_DIR/node_modules" node scripts/test-browser.cjs "$URL"
NODE_PATH="$PW_DIR/node_modules" node scripts/test-mobile.cjs "$URL"
```

The browser test checks map counts, accessibility and zone filters, table details, guest search, arrow clearance, replay without API calls, CSV import, both quality labels, saved versions before and after the impossible case, JSON download and both samples. The mobile test uses an emulated 375 × 812 touch viewport. It checks the map, guest details, move replay, conflict explanation and list for horizontal overflow.

### Measured on the Sydney deployment

Three sequential runs on 17 December 2026, after a successful smoke test. End-to-end timings include the Python HTTP client, network, Lambda worker and DynamoDB. Solver timing is measured separately. The first visit after an idle period can take longer, so open the demo before recording.

| Trial | 396 guests over HTTP | 400 guests over HTTP | Initial solver | RSVP solver |
| --- | ---: | ---: | ---: | ---: |
| 1 | 2.19 s | 2.49 s | 61.7 ms | 118.7 ms |
| 2 | 2.21 s | 2.65 s | 56.1 ms | 127.6 ms |
| 3 | 2.36 s | 2.56 s | 58.0 ms | 119.9 ms |
| Median | 2.21 s | 2.56 s | 58.0 ms | 119.9 ms |

The demo stayed under five seconds for all three late RSVPs. Each moved one returning guest. In the separate HTTP verification, the imported CSV re-solved in 2.51 seconds. These measurements apply to the bundled data. Arbitrary inputs may return best found or time out.

## Deploy to the selected AWS project

Use Sydney (`ap-southeast-2`) for this project. Sign in through the browser once, or again after expiry. Use your named AWS profile. No keys belong in this repository, Docker build context, or Vite environment.

```sh
export AWS_PROFILE=mehfil AWS_REGION=ap-southeast-2
aws login --profile "$AWS_PROFILE" --region "$AWS_REGION"
```

For a brand-new stack, run the optional isolated native-library check first.

```sh
./scripts/deploy.sh smoke
```

[smoke.yaml](smoke.yaml) builds just the smoke handler and dependencies. On an existing stack, the smoke command tests the live route and leaves the stack in place. The complete app deploys or updates in one command.

```sh
./scripts/deploy.sh app
```

The script checks the profile and Docker, lints the SAM template, builds and deploys the image, runs the HTTP checks against the real API, and publishes the production bundle to the Amplify main branch. If only the static upload needs to be retried, run `./scripts/publish.sh`. The deployment reuses the existing `mehfil-slice1` stack name to preserve both public URLs. It manages the on-demand DynamoDB table in the same Region. It creates a public demo with synthetic data. CORS and throttling do not authenticate callers or impose a billing cap.

Retrieve the deployed URLs and recheck the public API using fictional test events. The test events expire like other demo data.

```sh
export AWS_PROFILE=mehfil AWS_REGION=ap-southeast-2
aws cloudformation describe-stacks --stack-name mehfil-slice1 --query 'Stacks[0].Outputs' --output table
API=$(aws cloudformation describe-stacks --stack-name mehfil-slice1 --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text)
python3 scripts/verify.py "$API"
python3 scripts/benchmark.py "$API"
```

## API and storage

| Route | Purpose |
| --- | --- |
| GET /smoke | Solve a tiny integer problem. Expect x = 3, OPTIMAL and aarch64. |
| POST /events | Send `{"sample":"wedding"}`, `{"sample":"mini"}` or `{"csv":"..."}`. Creates a new event, validates the list and solves V1 in one request. |
| GET /events/{id}/plans | Return the event's saved versions in order, including all guest assignments, tables, rules, quality and changes. |
| POST /events/{id}/rsvp | Send `{}` to confirm the stored pending guests and solve against V1. Replays return the saved V2. |
| POST /solve | Original stateless 20-guest route. Send `{}`, then `{"late":true,"previous":{...}}` with the previous assignments to seat 24. |

Only the creation response includes a 256-bit random token. Send it as `Authorization: Bearer <token>` for both event-specific routes. The API checks its SHA-256 digest against the 128-bit event ID before querying. Neither the URL nor the exported JSON grants access. Anyone with the token can access the event, so keep it private. The app tracks one event at a time in sessionStorage. Opening a new event replaces that reference.

Each event has a partition key `event_id` and numeric sort key `version`. A strongly consistent Query returns at most two records. Each has a compressed JSON snapshot, timestamp and shared `expires_at`. V1 contains the pending guests and all rules, V2 holds the confirmed plan. A conditional PutItem prevents concurrent requests from overwriting a version. A failed solve publishes nothing. No table scans or secondary indexes are needed.

The API returns 400 for invalid input, 403 for missing or incorrect event keys, 404 for inaccessible expired data, 409 if there are no pending guests, 422 for conflicting rules and 503 for timeouts or temporary service errors. A failed RSVP preserves V1. Imported family and accessibility preferences are applied to all confirmed guests.

## How the minimum is proved

Every guest must have exactly one table, each table must respect total and wheelchair capacity, and every keep-apart pair must have different tables. Convertible wheelchair positions count toward total capacity. An open position also requires a free seat.

In the full wedding, six heated tables provide 12 wheelchair positions. Ten are occupied initially. Genda has three open seats, including the only two usable wheelchair spaces. Gulab has one open seat. Nirmala and Vijay must sit apart. Zero moves are impossible. Moving Vijay from Genda to Gulab makes room for the four Mehtas at Genda. The API independently rechecks all assignments before saving.

For larger lists the solver first packs households, retrying constrained individuals if necessary. CP-SAT then searches a smaller set of tables. A feasible zero-score start is globally optimal because all penalties are nonnegative. Other restricted initial results are labeled best found. For late arrivals, all previously open tables are candidates. If a new wheelchair user has no legal opening, a one-move solution must free an accessible table and move the returning guest to an open table. At a table already using every wheelchair position, only moving a wheelchair user can free one. This preserves every one-move candidate. If CP-SAT proves the best such assignment, the minimum is global. If the restricted model fails, a full model gets the remaining search time. A local failure alone never proves infeasibility.

The solver minimizes a single integer score with a ten-second maximum. Versioned requests reserve part of this budget for worker startup and terminate a stuck native process at ten seconds. Assignments for returning guests also seed the search.

- Each additional table used by a family costs 5 points. For each elder, a heated seat costs 0, sheltered costs 1, and a seat by the door costs 3.
- Fairness compares heated-seat proportions on the two sides of the wedding. With B bride-side and G groom-side guests, the gap is the absolute difference between G times heated bride-side guests and B times heated groom-side guests. It is at most B × G.
- Soft cost is points × (B × G + 1) plus the gap. Each move costs one more than an upper bound on the entire soft cost. No possible soft improvement can justify one extra move. New arrivals never count as moved.
- OPTIMAL means the solver proved the minimum. FEASIBLE means best found within the limit. Timings in the plan measure the solve path and exclude worker import time, DynamoDB, network latency and container startup.
- For failures, direct capacity checks run first. CP-SAT assumption literals identify a sufficient conflicting set when rules interact. This set can include redundant rules.

## Costs and cleanup

Use [Billing and Cost Management](https://console.aws.amazon.com/cost-management/) → Budgets → Create budget → Use a template (simplified) → Monthly cost budget. Set a small monthly amount such as USD 5 and an email recipient you monitor. Review the thresholds and create the budget. This sends alerts and does not stop usage. Review the project's credits and plan under [AWS Settings](https://settings.aws.com/) → Billing. [AWS budget template guide](https://docs.aws.amazon.com/cost-management/latest/userguide/budget-templates.html)

Keep the live deployment until judging is finished. When you intend to remove it, use the following interactive command and review the deletion prompts, including its companion ECR resources. Check for remaining images or artifacts afterward. The shared SAM managed bucket may support other stacks.

```sh
sam delete --stack-name mehfil-slice1 --profile mehfil --region ap-southeast-2
```
