/**
 * Всё одной командой: npm run up
 *
 * 1. Docker: если движок не запущен — открывает Docker Desktop и ждёт его (до 4 мин).
 * 2. База: docker compose up -d --wait, затем миграции.
 * 3. В одном окне: приложение (npm run dev), worker (синхронизация и бот) и туннель Telegram
 *    (npm run tg, со сторожем). У каждой строки — метка [app] / [worker] / [tg].
 *    Упавшую часть перезапускает через 10 с.
 *
 * Остановить всё — Ctrl+C (Docker и база остаются запущенными, им это не мешает).
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = Number(process.env.PORT) || 3000;
const DOCKER_DESKTOP = "C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const COLORS: Record<string, string> = { app: "36", worker: "35", tg: "33", up: "32" };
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
    await fetch(`http://localhost:${PORT}/`, { signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

interface Part {
  name: string;
  script: string;
  proc?: ChildProcess;
  /** Сколько раз подряд падал сразу после запуска */
  quickFails?: number;
}
const parts: Part[] = [
  { name: "app", script: "dev" },
  { name: "worker", script: "worker" },
  { name: "tg", script: "tg" },
];
let stopping = false;

/** Вывод части построчно, с меткой */
function pipe(stream: NodeJS.ReadableStream | null, name: string, err = false) {
  let buf = "";
  stream?.setEncoding("utf8");
  stream?.on("data", (chunk: string) => {
    buf += chunk;
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) (err ? process.stderr : process.stdout).write(`${tag(name)} ${line}\n`);
  });
}

function start(p: Part) {
  const proc = spawn("npm", ["run", p.script, "--silent"], {
    cwd: ROOT,
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, FORCE_COLOR: "1" },
  });
  p.proc = proc;
  pipe(proc.stdout, p.name);
  pipe(proc.stderr, p.name, true);
  const startedAt = Date.now();
  proc.on("exit", (code) => {
    if (stopping) return;
    // Код 3 у worker — планировщик уже запущен в другом окне
    if (code === 3) {
      console.error(`${tag(p.name)} уже запущен в другом окне — здесь не перезапускаю.`);
      return;
    }
    p.quickFails = Date.now() - startedAt < 30_000 ? (p.quickFails ?? 0) + 1 : 0;
    if (p.quickFails >= 3) {
      console.error(`${tag(p.name)} падает сразу после запуска — перестал перезапускать. Посмотри ошибку выше и запусти npm run up снова.`);
      return;
    }
    console.error(`${tag(p.name)} остановился (код ${code}) — перезапущу через 10 с.`);
    setTimeout(() => !stopping && start(p), 10_000);
  });
}

/** Остановить часть вместе с дочерними процессами (npm → node → cloudflared) */
function kill(p: Part) {
  const pid = p.proc?.pid;
  if (!pid || p.proc?.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
  else p.proc?.kill("SIGTERM");
}

function stopAll() {
  if (stopping) return;
  stopping = true;
  log("Останавливаю…");
  parts.forEach(kill);
  process.exit(0);
}

async function main() {
  process.on("SIGINT", stopAll);
  process.on("SIGTERM", stopAll);

  if (await localAppUp()) {
    log(`На порту ${PORT} уже что-то работает — наверное, старые окна с npm run dev / worker / tg.`);
    log("Закрой их (Ctrl+C в каждом) и запусти npm run up снова.");
    process.exit(1);
  }

  await ensureDocker();
  log("Запускаю базу…");
  const db = run("docker", ["compose", "up", "-d", "--wait"]);
  if (db.status !== 0) throw new Error(`База не запустилась:\n${db.stderr || db.stdout}`);
  const mig = run("npm", ["run", "db:migrate", "--silent"]);
  if (mig.status !== 0) throw new Error(`Миграции не прошли:\n${mig.stderr || mig.stdout}`);
  log("База готова.");

  const [app, worker, tg] = parts;
  start(app);
  start(worker);
  // Туннель — когда приложение начнёт отвечать
  for (let i = 0; i < 60 && !(await localAppUp()); i++) await sleep(2000);
  start(tg);
  log("Всё запущено. Остановить: Ctrl+C. Открывай бота через кнопку «Расписание» в Telegram.");
}

main().catch((err) => {
  console.error(`${tag("up")} ${err instanceof Error ? err.message : err}`);
  parts.forEach(kill);
  process.exit(1);
});
