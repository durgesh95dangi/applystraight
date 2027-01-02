# New jobs in the administrator's Telegram

Durga, 30 December 2026: "whenever a new job is posted, it should come to the Telegram as well", "this for admin only". Live since 30 December 2026, 12:05 UTC, release `20261230115931-b8bb593beb25`.

`server/admin/telegram-jobs.ts` runs in the Node web server every minute. It is off until both settings exist, and only runs on an https address, so a local copy never sends.

- Sends each job once, when it is listed on the site: published, active company, enabled role, not a near copy. A held job is sent when it gets published.
- One new job gives one message. Jobs found together share messages, up to 10 in each, because Telegram allows about one message a second in a chat. At most 100 jobs a minute, oldest first; the rest follow in the next minutes.
- A message holds the title, company, place, a link to our job page and the company's apply link.
- Only a private chat with one person is accepted; group and channel ids are refused at start.
- Jobs found before sending first started are never sent. After a long stop, only jobs found in the last 3 days are.
- When Telegram refuses the bot or doesn't answer, it waits 15 minutes (or as long as Telegram asks) and sends the waiting jobs then.
- Tables: `telegram_job_posts` (one row per sent job) and `telegram_job_feed` (when sending started), migration `20261230030000_telegram_new_jobs.sql`.
- Logs: `telegram_jobs.enabled`, `.sent`, `.failed`, `.off` (a bad setting; the site still opens). The token is never logged.

## Setup

1. In Telegram, open @BotFather, send `/newbot` and choose a name. It gives a token. Never put the token in the repo or in chat.
2. Save `TELEGRAM_BOT_TOKEN=<token>` in a private file outside the repo.
3. Run `npm run telegram:connect -- <that file>`, open the link it prints and press Start, or send the printed code to the bot. A message without the code gets a short answer asking for it, and 20 of them stop the script. It writes `TELEGRAM_CHAT_ID` to the file and sends a test message.
4. Put both lines in `/etc/directapply/web.env` on the server, run the migration (a normal release does) and restart `directapply-web`.

To stop: remove the two lines and restart `directapply-web`. Test: `npm run test:telegram` (throwaway database, pretend Telegram).
