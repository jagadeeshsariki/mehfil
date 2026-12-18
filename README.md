# Mehfil · Shaadi Seating Solver

**[Try the wedding](https://main.dvlydevvmrie2.amplifyapp.com)** · [Submission summary](docs/SUBMISSION.md) · [Setup and tests](docs/OPERATIONS.md)

It’s 7 PM at a winter reception in New Delhi. The hosts have already told 396 people where to sit. Four more guests confirm. One needs wheelchair access. **Whose table number has to change?**

Mehfil helps family organizers and wedding planners keep as many promises as possible. It seats all 400 guests in the sample, moves one returning guest and explains why. The other 395 keep their tables.

> **Fictional data only.** All sample people, constraints and wedding details are invented. Please use synthetic CSVs. This public demo has no user sign-in or recovery for a lost tab.

![The live wedding map highlights Genda and Gulab. The side panel explains Vijay's move and shows all 510 checks passing.](docs/mehfil-map.png)

## Try it in a minute

1. Open a fresh private window and click **Try the sample wedding**. A bundled solution opens without calling the API. **Open seats** highlights Genda and Gulab. Clear the filter to restore all 40 tables.
2. Click **Add late RSVP**. AWS saves an original plan, solves the update and saves version 2. The result shows the live solve time, version and gateway request ID.
3. Click **Replay move** and compare **Before** with **After**. Both plans are already in the browser. **Full map** returns to the venue.
4. Under **Plan check**, choose **Test a conflict**. An independent list needs 13 wheelchair spaces in a hall with 12. The solver explains the shortage. **Back to my plan** returns to the unchanged wedding.

## Why one move is necessary

Genda has three free seats and Gulab has one. **Only Genda has an available wheelchair space.** Nirmala needs it, and she must sit apart from Vijay, who is already at Genda. With everyone fixed, Nirmala has no legal seat. Moving Vijay to Gulab opens a fourth seat at Genda, so the Mehtas can sit together. Zero moves cannot work and one works. That proves the minimum for this wedding.

## Architecture

```mermaid
flowchart LR
  A["Amplify Hosting"] -->|React app and bundled plan| B["Organizer's browser"]
  B -->|Create, RSVP, read or check| C["API Gateway"]
  C --> D["Lambda container"]
  E["Amazon ECR"] -->|Image| D
  D <-->|Versions 1 and 2| F["DynamoDB"]
  D -->|Counts and timings| G["CloudWatch Logs"]
```

| Service | Why it is here |
| --- | --- |
| Amplify Hosting | Serves the static React and TypeScript app, fonts and precomputed map. A busy solver cannot block the first click. |
| API Gateway HTTP API | Routes the requests, restricts browser origins and supplies the request ID. Default targets are 10 requests per second with a burst of 20. |
| Lambda container and ECR | Packages Python 3.13 and native OR-Tools for Linux arm64. The solver runs on demand with a bounded worker process. |
| DynamoDB | Fetches a wedding by ID and orders its snapshots by version. A conditional write prevents two requests from overwriting the same version. |
| CloudWatch | Shows route, guest count, move count, solver time and status. Metrics distinguish Lambda throttling from solver errors. Application logs omit guest lists and tokens. |

**What runs live?** The [bundled V1](frontend/src/sample-plan.json) contains a previous solution and its original timing. The first RSVP sends `POST /events` for a fresh V1, then `POST /events/{id}/rsvp` for V2. The conflict test makes a separate live call. An active event reloads from DynamoDB until expiry. The AWS strip shows the selected version’s solve time and the latest plan request ID. A reload has its own read ID.

## How the solver decides

[OR-Tools CP-SAT](backend/solver.py) chooses a table for each guest using yes-or-no assignment variables.

- **Hard constraints** require one table per guest, respect each table’s seat and wheelchair limits, and separate every forbidden pair. A wheelchair user occupies one seat and uses one wheelchair position.
- **First priority** is the number of returning guests who change tables. A new arrival never counts as a move. One move costs more than every possible preference penalty combined.
- **Preferences** charge five points per additional table used by a family. For each elder, a heated seat costs zero, a sheltered seat one and a seat by the door three. Ties favor similar access to heat for the two sides.
- **Search** starts with a [packing heuristic](backend/packing.py) on larger inputs. CP-SAT tries a smaller set of tables first. If that fails, it tries the full model within the remaining time. Each returned assignment is checked again.

**Proven optimal** means no valid table assignment scores better under these inputs and weights. A full proof, a zero-cost lower bound or an exact reduction can justify the label. Other valid solutions say **Best found**. A tie is possible. The model cannot certify personal satisfaction, physical access routes or an individual chair position. A timeout alone cannot prove infeasibility.

### What the 510 checks mean

The [browser audit](frontend/src/Evidence.tsx) checks the actual final assignment. With this sample, 400 guest-to-table checks + 40 seat limits + 40 wheelchair limits + 30 separation rules = **510**. This is a count of checks a planner could review manually. It measures neither solver iterations nor time saved. Elder warmth is a separate preference.

## Run and deploy

From the repository root, use Node 22.12+, npm, Python 3.13, Docker with Linux arm64 support and AWS SAM CLI. The tested setup is Apple Silicon. Start the API and in-memory DynamoDB in one terminal.

```sh
./scripts/local-api.sh
```

Start the frontend in a second terminal and visit [the local app](http://127.0.0.1:5173).

```sh
npm --prefix frontend ci --ignore-scripts
npm --prefix frontend run dev
```

To deploy your own stack, use an authorized AWS CLI v2 profile in the selected Region. The following example uses Sydney. The script builds the image, deploys the SAM stack, tests the API and publishes the frontend. AWS usage can incur charges.

```sh
export AWS_PROFILE=mehfil AWS_REGION=ap-southeast-2
aws login --profile "$AWS_PROFILE" --region "$AWS_REGION"
./scripts/deploy.sh app
```

See [operations](docs/OPERATIONS.md) for prerequisites, CSV format, browser verification, API behavior and cleanup.

## Evidence and limits

Measurements from 18 December 2026 against the Sydney deployment, with fictional guests.

| Test | Observed result |
| --- | --- |
| 10 separate private Chrome rehearsals | 10 completed. Median navigation to first plan 0.62 s, live RSVP 4.39 s, replay opening 39 ms, conflict explanation 0.84 s. |
| 20 simultaneous page loads | All 20 opened the sample with zero API calls. |
| 20 simultaneous late RSVPs | All 20 completed after retries. Zero 429s. There were 18 temporary 503s during event creation and 10 more during RSVP. The slowest click took 9.93 s including a test synchronization wait. |

The project currently allows **10 concurrent Lambda executions**. The gateway’s burst target cannot increase that capacity. Three retries with randomized delays help with brief spikes. Sustained traffic can still exhaust retries. Solver time excludes network, initialization and storage. These observations are specific to this setup.

- The fixed venue supports up to 400 guests and one batch of late arrivals. It assigns tables. The drawing does not model aisle clearance.
- CSV imports accept at most 128 KiB. The event token lives in tab storage. Whoever holds that token can access the event. Expired plans become unavailable after 24 hours. DynamoDB deletes expired items asynchronously.
- A loaded sample and saved replay can work offline. New solves and history reads need a connection.

## Credits

Built for [Winter Hacks](https://www.wemakedevs.org/aws/winter) with OpenAI Codex as the AI coding assistant. The event brief inspired the scenario. The project uses [Google OR-Tools](https://github.com/google/or-tools) (Apache 2.0), [React](https://github.com/facebook/react) and [Vite](https://github.com/vitejs/vite) (MIT), [TypeScript](https://github.com/microsoft/TypeScript) (Apache 2.0), [Lucide](https://lucide.dev/license) (ISC and MIT), and DM Sans and Cormorant Garamond via [Fontsource](https://fontsource.org/) (SIL OFL 1.1). See [third-party notices](docs/NOTICES.md).
