# Running and verifying Mehfil

[Overview](../README.md) · [Live sample](https://main.dvlydevvmrie2.amplifyapp.com)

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
NODE_PATH="$PW_DIR/node_modules" node scripts/test-reliability.cjs
```

To check the live deployment with the same temporary Playwright installation, run the following in the same terminal. Both tests start Chrome with a fresh, isolated browser context. They use synthetic guest lists that expire under the demo's normal retention policy.

```sh
URL=https://main.dvlydevvmrie2.amplifyapp.com
NODE_PATH="$PW_DIR/node_modules" node scripts/test-browser.cjs "$URL"
NODE_PATH="$PW_DIR/node_modules" node scripts/test-mobile.cjs "$URL"
NODE_PATH="$PW_DIR/node_modules" node scripts/rehearse.cjs "$URL" 10
```

The browser test checks map counts, accessibility and zone filters, table details, guest search, arrow clearance, replay without API calls, CSV import, both quality labels, saved versions before and after the impossible case, JSON download and both samples. The mobile test uses an emulated 375 × 812 touch viewport. It checks the map, guest details, move replay, conflict explanation and list for horizontal overflow.

The local reliability check injects offline mode, a dropped request, rate limiting, an empty CSV, incomplete data and expiry. The rehearsal script launches a clean Chrome context per run, cycling 1440 × 900, 1920 × 1080 and 375 × 812. It accepts 1 to 10 runs and defaults to one. Opening the sample uses a bundled solution. Each fresh rehearsal creates one synthetic event with two versions when the late RSVP is confirmed. Run the scripts sequentially to avoid competing for the same gateway limit.

## Deploy to the selected AWS project

Replace the three placeholders with your own AWS CLI profile, selected Region and a new stack name. The demo uses Sydney (`ap-southeast-2`). Keep these variables set in the same shell for the following commands. If you use browser sign-in, run `aws login` once and again after expiry. No keys belong in this repository, Docker build context, or Vite environment.

```sh
export AWS_PROFILE="your-profile" AWS_REGION="your-region" STACK_NAME="your-stack-name"
aws login --profile "$AWS_PROFILE" --region "$AWS_REGION"
```

For a brand-new stack, run the optional isolated native-library check first.

```sh
./scripts/deploy.sh smoke
```

[smoke.yaml](../smoke.yaml) builds just the smoke handler and dependencies. On an existing stack, the smoke command tests the live route and leaves the stack in place. The complete app deploys or updates in one command.

```sh
./scripts/deploy.sh app
```

The script checks the profile and Docker, lints the SAM template, builds and deploys the image, runs the HTTP checks against the real API, and publishes the production bundle to the Amplify main branch. If only the static upload needs to be retried, run `./scripts/publish.sh`. Reuse your chosen `STACK_NAME` for subsequent updates. The script applies changes without a confirmation prompt. It manages the on-demand DynamoDB table in the same Region. It creates a public demo with synthetic data. CORS and throttling do not authenticate callers or impose a billing cap.

Retrieve the deployed URLs and recheck the public API using fictional test events. The test events expire like other demo data.

```sh
aws cloudformation describe-stacks --stack-name "$STACK_NAME" --query 'Stacks[0].Outputs' --output table
API=$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text)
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


## Fictional CSV format

Select **Import CSV** → **Download sample CSV**. Edit a copy, choose it, then press **Import & seat guests**. An unsuccessful import leaves the current event open. Use fictional names and accessibility data only. This public hackathon demo has no sign-in or account recovery. Access to a saved event is tied to the secret in this tab. Save a copy before closing the tab or switching events. The API refuses reads after 24 hours. [DynamoDB TTL](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html) removes expired items asynchronously, so data may remain in storage for several days.

The [downloadable CSV](../frontend/public/wedding-400.csv) and [JSON seed](../backend/data/wedding-400.json) come from `python3 scripts/seed.py`. UTF-8 CSV files can contain up to 128 KiB, 400 guests including late arrivals, and 400 distinct separation pairs. Include a header and at least one confirmed guest. The venue is fixed for CSV imports.

| Column | Required value |
| --- | --- |
| id | Unique alphanumeric ID, up to 32 characters. Dashes and underscores allowed after the first character. |
| name | Guest name, 1–64 characters. Quote names containing commas. |
| family | Shared family label, 1–64 characters. Use different labels for unrelated households. |
| side | bride or groom |
| elder, wheelchair | 1 for yes and 0 for no in each column |
| rsvp | confirmed or late. All late guests are confirmed in one action. |
| never_together | Blank or other guest IDs separated by a vertical bar. A pair needs to appear only once. |

## Operations

With your deployment variables set, run `GET /smoke` before recording. This solves a tiny integer problem in the same Lambda. It writes nothing. The next request can still hit a cold worker.

```sh
API=$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text)
curl -fsS "$API/smoke"
```

The first click reads [sample-plan.json](../frontend/src/sample-plan.json), an actual V1 solution with the plan only. Regenerating [the guest fixtures](../scripts/seed.py) does not update this snapshot. After a sample or solver change, solve the refreshed wedding and export only `plans[0]`. Exclude the session, token and event ID. Check the precomputed and live assignments agree before shipping.

For a busy response, the browser retries up to three times with random delays of 0.6–1.2, 1.2–2.4 and 2.4–4.8 seconds. It keeps an acknowledged V1 for the next RSVP attempt. A missing network response is ambiguous, so it waits for the user to try again. A repeated event creation can leave an unused event until expiry. The demo does not implement a queue.

A budget alert sends a notification. Usage can continue past the threshold. Review the [AWS budget settings](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-edit.html) and storage before leaving a public deployment running.

Keep the live deployment until judging is finished. When you intend to remove it, use the following interactive command and review the deletion prompts, including its companion ECR resources. Check for remaining images or artifacts afterward. The shared SAM managed bucket may support other stacks.

```sh
sam delete --stack-name "$STACK_NAME" --profile "$AWS_PROFILE" --region "$AWS_REGION"
```
