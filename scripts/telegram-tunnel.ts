/**
 * Открыть локальное приложение в Telegram.
 *
 * 1. Поднимает временный HTTPS-туннель Cloudflare к http://localhost:3000 (аккаунт не нужен).
 * 2. Ждёт, пока адрес туннеля появится в DNS: у быстрых туннелей trycloudflare.com это занимает
 *    от нескольких секунд до ~5 минут. Если открыть раньше, будет ERR_NAME_NOT_RESOLVED,
 *    а телефон ещё и запомнит «адреса нет» на несколько минут.
 * 3. Ставит боту кнопку меню «Расписание», которая открывает приложение по адресу туннеля.
 * 4. Сторож: раз в 2 минуты проверяет, что приложение открывается через туннель. Быстрые туннели
 *    иногда обрываются (сон компьютера, смена сети) — процесс жив, а адрес отвечает 530.
 *    После 3 неудачных проверок подряд туннель поднимается заново, кнопка меню обновляется.
 *
 * Адрес туннеля меняется при каждом запуске, кнопка обновляется автоматически. Пока новый туннель
 * не готов (и после остановки), кнопки «Расписание» нет — чтобы не открыть старый, мёртвый адрес.
 * Кнопки «Открыть» в старых сообщениях бота ведут на старый адрес — открывай через кнопку меню.
 * Нужны: запущенный `npm run dev`, установленный cloudflared и TELEGRAM_BOT_TOKEN в .env.local.
 * Остановить — Ctrl+C.
 */
import { spawn, type ChildProcess } from "node:child_process";

const PORT = Number(process.env.PORT) || 3000;
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const DNS_WAIT_MIN = 10;
const CHECK_EVERY_MS = 2 * 60_000;
const FAILS_TO_RESTART = 3;

if (!TOKEN) {
  console.error("Нет TELEGRAM_BOT_TOKEN в .env.local — впиши токен от @BotFather.");
  process.exit(1);
}

async function tg<T>(method: string, body?: unknown): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Есть ли у имени A-запись. Спрашиваем DNS-over-HTTPS у Cloudflare, чтобы не засорить кэш Windows отрицательным ответом. */
async function resolvable(host: string): Promise<boolean> {
  try {
    const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${host}&type=A`, {
      headers: { accept: "application/dns-json" },
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json()) as { Status: number; Answer?: unknown[] };
    return data.Status === 0 && !!data.Answer?.length;
  } catch {
    return false;
  }
}

/** Открывается ли приложение через туннель */
async function alive(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Ждём DNS, затем проверяем, что через туннель реально отвечает приложение. */
async function waitReady(url: string): Promise<boolean> {
  const host = new URL(url).hostname;
  const deadline = Date.now() + DNS_WAIT_MIN * 60_000;
  const started = Date.now();
  process.stdout.write("Жду, пока адрес туннеля появится в DNS (обычно 1–5 мин)");
  while (Date.now() < deadline) {
    if ((await resolvable(host)) && (await alive(url))) {
      console.log(` — готово за ${Math.round((Date.now() - started) / 1000)} с.`);
      return true;
    }
    process.stdout.write(".");
    await sleep(10_000);
  }
  console.log();
  return false;
}

let proc: ChildProcess | null = null;
let stopping = false;

/** Запустить cloudflared и дождаться адреса туннеля. null — не выдал адрес */
function startTunnel(): Promise<string | null> {
  return new Promise((resolve) => {
    const p = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://localhost:${PORT}`], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    proc = p;
    let done = false;
    const finish = (url: string | null) => {
      if (!done) {
        done = true;
        resolve(url);
      }
    };
    p.on("error", (err) => {
      console.error(
        (err as NodeJS.ErrnoException).code === "ENOENT"
          ? "cloudflared не найден. Установи: winget install -e --id Cloudflare.cloudflared (и открой новое окно PowerShell)."
          : `cloudflared: ${err.message}`,
      );
      process.exit(1);
    });
    const onData = (chunk: Buffer) => {
      const url = chunk.toString().match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
      if (url) finish(url);
    };
    p.stdout!.on("data", onData);
    p.stderr!.on("data", onData);
    p.on("exit", (code) => {
      if (!done) console.error(`cloudflared завершился (код ${code}) до того, как выдал адрес.`);
      finish(null);
    });
  });
}

function killTunnel() {
  const p = proc;
  proc = null;
  if (p && p.exitCode === null) p.kill();
}

/**
 * Убрать кнопку «Расписание», пока туннель не готов: иначе она ведёт на адрес прошлого запуска,
 * которого уже нет (ERR_NAME_NOT_RESOLVED). Вместо неё Telegram покажет обычное меню команд.
 */
async function hideMenuButton() {
  try {
    await tg("setChatMenuButton", { menu_button: { type: "commands" } });
  } catch {
    // не критично
  }
}

/** Поднять туннель и поставить кнопку меню. Повторяет, пока не получится */
async function connect(username: string): Promise<string> {
  await hideMenuButton();
  console.log("Кнопка «Расписание» появится, когда туннель будет готов.");
  for (let attempt = 1; ; attempt++) {
    console.log(`Поднимаю туннель Cloudflare к http://localhost:${PORT}…`);
    const url = await startTunnel();
    if (url) {
      console.log(`Туннель: ${url}`);
      if (await waitReady(url)) {
        await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "Расписание", web_app: { url } } });
        console.log(`Готово. Открой @${username} в Telegram и нажми кнопку «Расписание» слева от поля ввода.`);
        return url;
      }
      console.error(`Адрес не заработал за ${DNS_WAIT_MIN} мин — пробую новый туннель.`);
    }
    killTunnel();
    await sleep(Math.min(attempt, 5) * 10_000);
  }
}

async function main() {
  const me = await tg<{ username: string }>("getMe");
  console.log(`Бот @${me.username}.`);

  const stop = () => {
    stopping = true;
    killTunnel();
    // Туннель закрыт — кнопка вела бы в никуда
    hideMenuButton().finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  let url = await connect(me.username);
  console.log("Сторож туннеля включён: при обрыве подниму новый и обновлю кнопку. Остановить: Ctrl+C.");
  let fails = 0;
  for (;;) {
    await sleep(CHECK_EVERY_MS);
    if (stopping) return;
    const dead = !proc || proc.exitCode !== null;
    if (!dead && (await alive(url))) {
      fails = 0;
      continue;
    }
    // Локальный сервер не отвечает — туннель тут ни при чём, перезапуск не поможет
    if (!dead && !(await alive(`http://localhost:${PORT}`))) {
      console.error(`Приложение на localhost:${PORT} не отвечает — жду, пока поднимется.`);
      continue;
    }
    fails++;
    if (!dead && fails < FAILS_TO_RESTART) continue;
    console.error(dead ? "Туннель закрылся — поднимаю новый." : "Туннель не отвечает — поднимаю новый.");
    killTunnel();
    fails = 0;
    url = await connect(me.username);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
