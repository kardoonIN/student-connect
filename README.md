# Student Connect

A free, open-source campus app that a college runs for itself. Students find clubs, apply for auditions, join events, look up question papers and chat. The student council approves what goes out.

![The clubs page, with sample clubs](docs/clubs.webp)

It is an early version. The college in it is made up, and it has not been used by a real college yet.

## What it does

- **Clubs and auditions:** club pages, application forms, audition slots, marks and results
- **Events and fests:** approval by the council, waiting lists, QR passes, hall clash warnings
- **Study:** question papers by course and semester, with a check before they appear
- **Hostels:** mess menu, ratings and repair requests
- **People:** alumni help, travel plans, teams, lost and found, chat
- **Safety:** council approval of new accounts, report and block, two-step sign-in for council posts

## Try it

You need [Node.js](https://nodejs.org) 24 or newer.

```
git clone https://github.com/kardoonIN/student-connect.git
cd student-connect
npm install
npm run dev
```

Open http://localhost:3000. On **Sign in**, choose a sample person to see the app as that person. All of them are made up.

| Sample person | Sees |
|---|---|
| Arjun Verma | First-year student, shortlisted by Robotics |
| Riya Sharma | Second year, member of Sargam |
| Neha Gupta, Dev Mishra | Coordinators of Sargam and Robotics |
| Aditi Rao | General Secretary |
| Karan Singh | Alumni who offers help |
| Pooja Yadav | New account the council has not confirmed yet |
| Platform Admin | Gives council posts |

All data is in the `data` folder. Delete that folder to start again with fresh sample data.

## Make it your college

Edit the files in `src/college/`:

| File | What it holds |
|---|---|
| `college.ts` | Name, city, mail address, complaint links, helplines, club logos. **Start here.** |
| `clubs.ts` | Clubs |
| `campus.ts` | Hostels, offices, fests and games |
| `programmes.ts`, `subjects.ts` | Courses and their subjects |
| `placements.ts` | Placement figures |

Then delete the `data` folder and start the app again. Some tests use the sample college by name, so they fail once you change it.

## Bring back a daily copy

The app makes one full copy a day in `data/auto-backup`, one folder per day, for 7 days. It holds the database, the papers and the photos, and a list that proves nothing is missing. Set `SC_BACKUP_DIR` to keep the copies on another disk.

1. Check a copy, which changes nothing: `node scripts/restore.mts data/auto-backup/2026-12-27`
2. Bring it back into a new, empty folder: `node scripts/restore.mts data/auto-backup/2026-12-27 data-restored`
3. Stop the app. Rename `data` to `data-old`, and `data-restored` to `data`. Do not delete `data-old` yet.
4. Start the app and check it. Everything after that day is missing in this copy.

Keep a safe copy of the folder `.keys` too, but never beside the data. Without it, council members have to set up two-step sign-in again.

## Before real students use it

This app would hold personal data of students. Please do all of this first:

1. Get written permission from the college to use its name and keep student data, and from the examination office for question papers.
2. Remove the sample people and posts. Never set `SC_DEMO` on a public server. The app refuses to start there with it, and without `SC_SECRET_KEYS`, `SC_DATA_DIR` and `SC_BACKUP_DIR`.
3. Set up [SMTP verification email](docs/email.md) before opening registration. Development previews stay local.
4. Use a real https address, and a server that keeps its disk. The data is one SQLite file, so hosts without a lasting disk will lose it.
5. Every access rule is checked on the server and tested, but not a second time inside the database. Have someone review the security before launch.
6. Have the college approve the rules of use, and check every helpline number yourself.

## Help build it

See [CONTRIBUTING.md](CONTRIBUTING.md). How the code is organised is in [docs/architecture.md](docs/architecture.md).

## Licence

[MIT](LICENSE). The list of Indian towns in `src/lib/places.json` comes from [GeoNames](https://www.geonames.org) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Private Docker staging

With Docker Compose running, build and start a local instance from the repository root.

```sh
docker compose -p sc-private -f compose.staging.yml up -d --build
```

Open http://127.0.0.1:3481 on the same machine. This instance uses sample data and a placeholder college domain. Keep it private and use fictional data only. The production build uses secure cookies, so use local HTTPS for authenticated browser testing if your browser blocks those cookies over HTTP.

Compose keeps the database, backups and application keys in separate Docker volumes on the same machine. These backups do not protect against disk failure. Stop the instance without removing its volumes with `docker compose -p sc-private -f compose.staging.yml down`.

Mail starts disabled on a fresh installation. If the keys volume already contains a nonempty `/keys/smtp` file, startup enables real Resend SMTP using the test sender. Keep credentials out of the repository. See [verification email](docs/email.md) for delivery requirements.
