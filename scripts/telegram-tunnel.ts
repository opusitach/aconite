/**
 * Открыть локальное приложение в Telegram.
 *
 * 1. Поднимает временный HTTPS-туннель Cloudflare к http://localhost:3000 (аккаунт не нужен).
 * 2. Ждёт, пока адрес туннеля появится в DNS: у быстрых туннелей trycloudflare.com это занимает
 *    от нескольких секунд до ~5 минут. Если открыть раньше, будет ERR_NAME_NOT_RESOLVED,
 *    а телефон ещё и запомнит «адреса нет» на несколько минут.
 * 3. Ставит боту кнопку меню «Расписание», которая открывает приложение по адресу туннеля.
 *
 * Адрес туннеля меняется при каждом запуске, кнопка обновляется автоматически.
 * Нужны: запущенный `npm run dev`, установленный cloudflared и TELEGRAM_BOT_TOKEN в .env.local.
 * Остановить — Ctrl+C.
 */
import { spawn } from "node:child_process";

const PORT = Number(process.env.PORT) || 3000;
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const DNS_WAIT_MIN = 10;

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

/** Ждём DNS, затем проверяем, что через туннель реально отвечает приложение. */
async function waitReady(url: string): Promise<boolean> {
  const host = new URL(url).hostname;
  const deadline = Date.now() + DNS_WAIT_MIN * 60_000;
  const started = Date.now();
  process.stdout.write("Жду, пока адрес туннеля появится в DNS (обычно 1–5 мин)");
  while (Date.now() < deadline) {
    if (await resolvable(host)) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
        if (res.ok) {
          console.log(` — готово за ${Math.round((Date.now() - started) / 1000)} с.`);
          return true;
        }
      } catch {
        // локальный DNS ещё не видит адрес — подождём
      }
    }
    process.stdout.write(".");
    await new Promise((r) => setTimeout(r, 10_000));
  }
  console.log();
  return false;
}

async function main() {
  const me = await tg<{ username: string }>("getMe");
  console.log(`Бот @${me.username}. Поднимаю туннель Cloudflare к http://localhost:${PORT}…`);

  const proc = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://localhost:${PORT}`], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.on("error", (err) => {
    console.error(
      (err as NodeJS.ErrnoException).code === "ENOENT"
        ? "cloudflared не найден. Установи: winget install -e --id Cloudflare.cloudflared (и открой новое окно PowerShell)."
        : `cloudflared: ${err.message}`,
    );
    process.exit(1);
  });

  let found = false;
  const onData = async (chunk: Buffer) => {
    const url = chunk.toString().match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
    if (!url || found) return;
    found = true;
    console.log(`Туннель: ${url}`);
    if (!(await waitReady(url))) {
      console.error(`Адрес так и не появился за ${DNS_WAIT_MIN} мин. Останови (Ctrl+C) и запусти npm run tg ещё раз.`);
      return;
    }
    await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "Расписание", web_app: { url } } });
    console.log(`Готово. Открой @${me.username} в Telegram и нажми кнопку «Расписание» слева от поля ввода.`);
    console.log("Окно не закрывай, пока пользуешься приложением. Остановить: Ctrl+C.");
  };
  proc.stdout.on("data", onData);
  proc.stderr.on("data", onData);

  const stop = () => {
    proc.kill();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  proc.on("exit", (code) => {
    console.error(found ? `Туннель закрылся (код ${code}). Запусти npm run tg снова.` : `cloudflared завершился (код ${code}) до того, как выдал адрес.`);
    process.exit(code ?? 1);
  });
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
