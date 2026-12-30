# Tutor Simulator

A phone-first simulator of leaving a job to run a private English tutoring practice in Tashkent. It works offline, has no accounts and sends nothing you type anywhere.

- `src/engine`: the simulation, with no interface code. Same seed and same decisions give the same story.
- `src/data`: numbers, events and holidays, each group with a label: verified, estimate or guess.
- `src/app`: the interface.
- `public/world/world.json`: exchange rate and real-world news, refreshed weekly. See `docs/WEEKLY_UPDATE.md`.
- `src/data/goals.json`: what students come for, how long they have and how it is tested.
- Steps you write for your team in your own words start to work after the weekly review. You hand them in through a public GitHub issue, so leave out real names.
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
4. Hiring, a team, step-by-step instructions (SOPs), best-fit groups, asking people to move **(done)**
   - Advice before you spend: hiring, adverts and new groups show the sums and a plain verdict (`src/engine/advice.ts`)
   - Your team decides the routine things without asking (`src/engine/auto.ts`)
5. Taxes, legal, supplies, money trouble, exercise-book look **(done)**
6. Animation and polish, opening groups on purpose **(done)**
