/**
 * Локальная версия для проверки изменений: npm run up (ярлык «Aconite» на рабочем столе)
 *
 * 1. Docker: если движок не запущен — открывает Docker Desktop и ждёт его (до 4 мин).
 * 2. База: docker compose up -d --wait, затем миграции.
 * 3. Приложение (npm run dev) и браузер на http://localhost:3000.
 *
 * Бот и туннель здесь НЕ запускаются: настоящий Aconite работает на сервере, и локальный worker
 * отвечал бы в том же боте, а туннель перебивал бы кнопку «Расписание».
 * Обновить локальные данные из источников (бота это не трогает): npm run sync.
 *
 * Остановить — Ctrl+C (Docker и база остаются запущенными, им это не мешает).
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = Number(process.env.PORT) || 3000;
const URL = `http://localhost:${PORT}`;
const DOCKER_DESKTOP = "C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const COLORS: Record<string, string> = { app: "36", up: "32" };
const tag = (name: string) => `\x1b[${COLORS[name] ?? "37"}m[${name}]\x1b[0m`;
const log = (msg: string) => console.log(`${tag("up")} ${msg}`);

const run = (cmd: string, args: string[]) =>
  spawnSync(cmd, args, { cwd: ROOT, shell: process.platform === "win32", stdio: "pipe", encoding: "utf8" });

const dockerReady = () => run("docker", ["info"]).status === 0;

async function ensureDocker() {
  if (dockerReady()) return;
  if (process.platform === "win32" && existsSync(DOCKER_DESKTOP)) {
    log("Docker не запущен — открываю Docker Desktop…");
    spawn(DOCKER_DESKTOP, [], { detached: true, stdio: "ignore" }).unref();
  } else {
    log("Docker не запущен — запусти Docker Desktop вручную.");
  }
  const deadline = Date.now() + 4 * 60_000;
  while (Date.now() < deadline) {
    await sleep(5000);
    if (dockerReady()) {
      log("Docker готов.");
      return;
    }
  }
  throw new Error("Docker так и не запустился за 4 минуты. Открой Docker Desktop, дождись «Engine running» и запусти npm run up снова.");
}

async function localAppUp(): Promise<boolean> {
  try {
    await fetch(`${URL}/`, { signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

function openBrowser() {
  if (process.platform === "win32") spawn("cmd", ["/c", "start", "", URL], { detached: true, stdio: "ignore" }).unref();
  else if (process.platform === "darwin") spawn("open", [URL], { detached: true, stdio: "ignore" }).unref();
  else spawn("xdg-open", [URL], { detached: true, stdio: "ignore" }).unref();
}

let app: ChildProcess | undefined;
let stopping = false;
let quickFails = 0;

/** Вывод приложения построчно, с меткой */
function pipe(stream: NodeJS.ReadableStream | null, err = false) {
  let buf = "";
  stream?.setEncoding("utf8");
  stream?.on("data", (chunk: string) => {
    buf += chunk;
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) (err ? process.stderr : process.stdout).write(`${tag("app")} ${line}\n`);
  });
}

function startApp() {
  const proc = spawn("npm", ["run", "dev", "--silent"], {
    cwd: ROOT,
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, FORCE_COLOR: "1" },
  });
  app = proc;
  pipe(proc.stdout);
  pipe(proc.stderr, true);
  const startedAt = Date.now();
  proc.on("exit", (code) => {
    if (stopping) return;
    quickFails = Date.now() - startedAt < 30_000 ? quickFails + 1 : 0;
    if (quickFails >= 3) {
      console.error(`${tag("app")} падает сразу после запуска — перестал перезапускать. Посмотри ошибку выше и запусти npm run up снова.`);
      return;
    }
    console.error(`${tag("app")} остановился (код ${code}) — перезапущу через 10 с.`);
    setTimeout(() => !stopping && startApp(), 10_000);
  });
}

/** Остановить приложение вместе с дочерними процессами (npm → node) */
function kill() {
  const pid = app?.pid;
  if (!pid || app?.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
  else app?.kill("SIGTERM");
}

function stopAll() {
  if (stopping) return;
  stopping = true;
  log("Останавливаю…");
  kill();
  process.exit(0);
}

async function main() {
  process.on("SIGINT", stopAll);
  process.on("SIGTERM", stopAll);

  log("Локальная версия для проверки. Бот и туннель не запускаются — они работают на сервере.");

  if (await localAppUp()) {
    log(`На порту ${PORT} уже что-то работает — наверное, другое окно с Aconite / npm run dev.`);
    log("Закрой его (Ctrl+C) и запусти npm run up снова.");
    process.exit(1);
  }

  await ensureDocker();
  log("Запускаю базу…");
  const db = run("docker", ["compose", "up", "-d", "--wait"]);
  if (db.status !== 0) throw new Error(`База не запустилась:\n${db.stderr || db.stdout}`);
  const mig = run("npm", ["run", "db:migrate", "--silent"]);
  if (mig.status !== 0) throw new Error(`Миграции не прошли:\n${mig.stderr || mig.stdout}`);
  log("База готова.");

  startApp();
  for (let i = 0; i < 60 && !(await localAppUp()); i++) await sleep(2000);
  log(`Готово: ${URL} (открываю в браузере). Остановить: Ctrl+C.`);
  log("Свежие данные из источников: npm run sync в отдельном окне.");
  openBrowser();
}

main().catch((err) => {
  console.error(`${tag("up")} ${err instanceof Error ? err.message : err}`);
  kill();
  process.exit(1);
});
