# Ricochet Bot — Private Testing, SPRT & SPSA Repo

Private workbench for developing, testing, and tuning `bot.js` against [judy167/ricochet-arena](https://github.com/judy167/ricochet-arena) (pinned as a git submodule in `vendor/ricochet-arena`).

## Setup (Local or Training Server)

```bash
git clone --recursive <your-private-repo-url>
cd ricochet-bot
```

Update Judy's engine submodule whenever he pushes:
```bash
git submodule update --remote vendor/ricochet-arena
git -C vendor/ricochet-arena diff --stat HEAD@{1}..HEAD
```

## Commands

### 1. Fishtest-style Paired-Seed SPRT (90% Confidence)
```bash
node tools/sprt.js bot.js bots/rusher.js --p1 0.58 --alpha 0.10 --beta 0.10 --workers 32
```
- Logs every game (`seed`, `flip`, `win`, `hp`, `picks`, `hits/shots`) to `logs/`.
- To visually replay any game from `logs/`, open `vendor/ricochet-arena/index.html`, load both scripts, and enter the exact `seed` (plus 「换边」 if `flip=1`).

### 2. SPSA Parameter Tuning (Multi-Core Server)
```bash
node tools/tune.js --iters 100 --seeds 10 --val-seeds 30 --workers 32
```
- Automatically evaluates against all sparring bots in `bots/` + current champion, and writes new champions directly into `bot.js`.

### 3. Compliance, Determinism & Speed Verification
```bash
node tools/verify.js bot.js
```
