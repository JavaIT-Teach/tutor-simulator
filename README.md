# Tutor Simulator

A phone-first simulator of leaving a job to run a private English tutoring practice in Tashkent. It works offline, has no accounts and sends nothing you type anywhere.

- `src/engine`: the simulation, with no interface code. Same seed and same decisions give the same story.
- `src/data`: numbers, events and holidays, each group with a label: verified, estimate or guess.
- `src/app`: the interface.
- `src/data/challenges.ts`: big goals. `src/data/events8.ts`: serious trouble for a school that can carry it. `src/data/events9.ts`: decisions your managers bring to you. `src/engine/meeting.ts` turns them into a meeting with a plan that somebody runs.
- `public/world/world.json`: exchange rate and real-world news, refreshed weekly. See `docs/WEEKLY_UPDATE.md`.
- `public/faces`: AI-generated pictures for the team, with their source and license. `src/engine/faces.ts` gives them out.
- `src/data/goals.json`: what students come for, how long they have and how it is tested.
- `src/data/jobs.json`: kinds of workplace a teacher can have. `src/data/calendar.json`: school holidays and Ramadan. `src/engine/job.ts` is life at work, `src/data/economy.json` and `src/engine/economy.ts`: how prices, pay and demand change, and when school centers open. `src/engine/solo.ts`: working alone. `src/engine/grow.ts`: a center, its branches and the ways a career can settle. `src/engine/path.ts` the road from a job to a chain and the forecast before you leave.
- `tests`: money, time, contract rules, saves, world updates and long automatic careers.

```
npm ci
npm run dev     # play
npm test        # tests
npm run build   # build into dist/
```

## Privacy

This repository is public. Never commit personal figures or exported careers (`*.tutorsave.json` is ignored). Type your own numbers on the setup screen. They stay on your device.

## Stages

1. Engine, time, setup, money, home, first events, currency switch, weekly world update **(done)**
2. Students, parents, contacts, negotiation, more events **(done)**
3. Marketing, space, districts, seasons, rivals **(done)**
4. Hiring, a team, best-fit groups, asking people to move **(done)**
   - Advice before you spend: hiring, adverts and new groups show the sums and a plain verdict (`src/engine/advice.ts`)
   - Your team decides the routine things without asking (`src/engine/auto.ts`)
5. Taxes, legal, supplies, money trouble, exercise-book look **(done)**
6. Animation and polish, opening groups on purpose **(done)**

From 1 January 2027 a career starts as a hired teacher, in three parts:

1. The hired year: a boss, a timetable, other workplaces, lessons at home, self-employed status, and a forecast before you leave **(done)**
2. On your own: groups at home and in rented rooms, money owed in lessons, the first summer, half-price school centers, and an economy that goes one of three hidden ways **(done)**
3. A centre, then a chain: teachers who take students with them, a written method, profit by branch, a company, and good ways to settle **(done)**
