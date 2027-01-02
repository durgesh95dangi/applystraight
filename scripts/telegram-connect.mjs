// Connects the new-jobs bot to one person's private Telegram chat.
//
//   npm run telegram:connect -- <settings-file>
//
// The file must already hold TELEGRAM_BOT_TOKEN=... from @BotFather. Open the
// link this prints and press Start, or send the printed code to the bot: the
// chat id is then written to the file and a test message is sent. The token is
// never printed.
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import {
  parseTelegramSettings,
  sendTelegramMessage,
} from "../server/admin/telegram-jobs.ts";

const WAIT_MS = 60 * 60_000;
const MAX_WRONG = 20;
const MAX_ANSWERS = 3;
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const file = process.argv[2];
if (!file) fail("Usage: npm run telegram:connect -- <settings-file>");
const setting = (text, name) =>
  text.match(new RegExp(`^\\s*${name}\\s*=\\s*["']?([^"'\\s]*)`, "m"))?.[1];
const token = setting(await readFile(file, "utf8"), "TELEGRAM_BOT_TOKEN");
if (!/^\d+:[\w-]{30,}$/.test(token ?? ""))
  fail("The file has no valid TELEGRAM_BOT_TOKEN.");

async function call(method, body = {}) {
  let response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    // One dropped connection must not end the hour of waiting.
    if (method === "getUpdates") return null;
    return fail("Telegram did not answer. Check the internet connection.");
  }
  const answer = await response.json().catch(() => null);
  if (method === "getUpdates" && (!answer || response.status >= 500))
    return null;
  if (!answer?.ok)
    return fail(
      `Telegram refused ${method}: ${answer?.description ?? response.status}`,
    );
  return answer.result;
}

const bot = await call("getMe");
// Only the person who has this code is accepted, by the link or by typing it.
// A restart can keep the code that was already given out.
const kept = process.env.TELEGRAM_CONNECT_CODE ?? "";
const code = /^[0-9a-f]{8}$/.test(kept) ? kept : randomBytes(4).toString("hex");
console.log(
  `Open this link in Telegram and press Start:\nhttps://t.me/${bot.username}?start=${code}\nOr send this code to @${bot.username}: ${code}`,
);
const until = Date.now() + WAIT_MS;
const answered = new Map();
let wrong = 0;
let offset;
let chat;
while (!chat && Date.now() < until) {
  const updates = await call("getUpdates", {
    offset,
    timeout: 10,
    allowed_updates: ["message"],
  });
  if (!updates) {
    console.log("Telegram did not answer. Trying again.");
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    continue;
  }
  for (const update of updates) {
    offset = update.update_id + 1;
    const from = update.message?.chat;
    if (chat || from?.type !== "private") continue;
    const sent = (update.message.text ?? "").trim().toLowerCase();
    if (sent === code || sent === `/start ${code}`) {
      chat = from;
      continue;
    }
    console.log("Got a private message without the code.");
    // A limit, so that nobody can guess the code.
    wrong += 1;
    if (wrong >= MAX_WRONG)
      fail("Too many messages without the code. Run this again.");
    const answers = answered.get(from.id) ?? 0;
    if (answers >= MAX_ANSWERS) continue;
    answered.set(from.id, answers + 1);
    const reply = await sendTelegramMessage(
      parseTelegramSettings(token, String(from.id)),
      "Please send the code from your ApplyStraight setup link.",
    );
    if (reply.status !== 200) console.log("The answer to it was not sent.");
  }
}
if (!chat) fail("Nobody pressed Start within an hour. Run this again.");
await call("getUpdates", { offset, timeout: 0 });

const settings = parseTelegramSettings(token, String(chat.id));
// Read again: the file may have changed during the wait.
const text = await readFile(file, "utf8");
const line = `TELEGRAM_CHAT_ID=${settings.chatId}`;
await writeFile(
  file,
  /^\s*TELEGRAM_CHAT_ID\s*=.*$/m.test(text)
    ? text.replace(/^\s*TELEGRAM_CHAT_ID\s*=.*$/m, line)
    : `${text.replace(/\n*$/, "\n")}${line}\n`,
);
const answer = await sendTelegramMessage(
  settings,
  "Connected. New ApplyStraight jobs will arrive here.",
);
if (answer.status !== 200) fail("Saved, but the test message was not sent.");
console.log("Connected, and a test message was sent.");
