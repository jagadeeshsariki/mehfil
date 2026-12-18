# Mehfil · Shaadi Seating Solver

## Four late guests. One table change.

It’s 7 PM at a winter wedding in New Delhi. The hosts have already told 396 guests where to sit. The Mehtas call to say all four of them can make it. Nirmala needs wheelchair access. Can the family sit together without sending everyone a new table number?

Mehfil helps wedding planners and family organizers answer that question. It checks capacity, wheelchair spaces and pairs who must sit apart. It also favors keeping families together and seating elders near heaters.

The four empty seats look like an easy fix, but only Genda has an open wheelchair space. Vijay already sits there, and he and Nirmala must sit apart. Moving Vijay to Gulab makes room for all four Mehtas at Genda. Nobody else has to move.

## What runs on AWS

Amplify serves an interactive map with a precomputed first plan. When the organizer adds the late RSVP, API Gateway calls a Lambda container running Google OR-Tools. DynamoDB saves both versions. The organizer can replay the move without another request. CloudWatch records the solver’s result.

## What we measured

The fictional wedding finished with 400 guests seated, 395 returning guests unchanged and all 510 assignment and rule checks passing. The solver proved one move was the minimum. Ten live rehearsals completed with a median of 4.39 seconds from RSVP click to result.

AI coding tools used: OpenAI Codex (implementation, tests, documentation). Designed, deployed and tested by Sariki Jagadeesh on his own AWS account.

[Try Mehfil](https://main.dvlydevvmrie2.amplifyapp.com)
