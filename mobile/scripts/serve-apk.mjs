/**
 * Локальный сервер раздачи APK.
 *
 * Нужен, когда телефон не отдаёт ADB и MTP: открываете адрес в браузере
 * телефона (тот же Wi-Fi) и скачиваете APK в один тап.
 *
 * Запуск: node scripts/serve-apk.mjs [--port 8080]
 */

import { createServer } from 'node:http'
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { networkInterfaces } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const projectDir = resolve(here, '..', '..')
const distDir = join(projectDir, 'dist')

const portArg = process.argv.indexOf('--port')
const port = portArg !== -1 ? Number(process.argv[portArg + 1]) : 8080

if (!existsSync(distDir)) {
  console.error(`Нет каталога ${distDir}. Сначала соберите APK: node scripts/build-apk.mjs`)
  process.exit(1)
}

const apks = readdirSync(distDir).filter((f) => f.endsWith('.apk'))
if (!apks.length) {
  console.error(`В ${distDir} нет .apk. Соберите: node scripts/build-apk.mjs`)
  process.exit(1)
}

/** IPv4-адреса машины в локальной сети. */
function lanAddresses() {
  const out = []
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) out.push(net.address)
    }
  }
  return out
}

function page() {
  const links = apks
    .map((name) => {
      const mb = (statSync(join(distDir, name)).size / 1024 / 1024).toFixed(1)
      return `<a class="btn" href="/apk/${encodeURIComponent(name)}">
        <span class="name">${name}</span><span class="size">${mb} МБ</span></a>`
    })
    .join('')

  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Реестр Кооперата — установка</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; padding:28px 20px 40px; background:#10171b; color:#eef4f3;
         font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif; }
  .brand { display:flex; align-items:center; gap:14px; margin-bottom:8px; }
  .mark { width:52px; height:52px; border-radius:12px; background:#ffc465; color:#1a1206;
          display:flex; align-items:center; justify-content:center; font-size:30px; font-weight:800; }
  h1 { font-size:22px; margin:0; }
  .sub { color:#a9bcc0; font-size:14px; margin:6px 0 24px; }
  .btn { display:flex; justify-content:space-between; align-items:center; gap:16px;
         padding:20px 22px; margin-bottom:14px; background:#ffc465; color:#1a1206;
         border-radius:14px; text-decoration:none; font-weight:700; }
  .btn .size { font-weight:500; opacity:.75; font-size:13px; white-space:nowrap; }
  ol { color:#a9bcc0; font-size:14px; line-height:1.7; padding-left:20px; margin-top:26px; }
  code { background:#1b272e; color:#ffc465; padding:2px 6px; border-radius:5px; font-size:13px; }
</style></head>
<body>
  <div class="brand"><div class="mark">К</div><h1>Реестр Кооперата</h1></div>
  <div class="sub">Установка на телефон · валюта: гайка</div>
  ${links}
  <ol>
    <li>Нажмите кнопку выше — файл скачается в «Загрузки».</li>
    <li>Откройте файл. Android спросит разрешение на установку из этого источника — разрешите.</li>
    <li>Если пишет «приложение не установлено», удалите прежнюю версию и повторите.</li>
  </ol>
</body></html>`
}

const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0])

  if (url === '/' || url === '/index.html') {
    const html = page()
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(html)
    return
  }

  if (url.startsWith('/apk/')) {
    const name = basename(url.slice('/apk/'.length))
    // basename отсекает ../ — отдаём только файлы из dist.
    const file = join(distDir, name)
    if (!existsSync(file) || !name.endsWith('.apk')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('файл не найден')
      return
    }
    const stat = statSync(file)
    res.writeHead(200, {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Length': stat.size,
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    })
    createReadStream(file).pipe(res)
    return
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('не найдено')
})

server.listen(port, '0.0.0.0', () => {
  console.log('\n  Реестр Кооперата — раздача APK\n')
  console.log(`  Файлов: ${apks.length}`)
  console.log('  Откройте на телефоне (тот же Wi-Fi):\n')
  for (const ip of lanAddresses()) console.log(`    http://${ip}:${port}`)
  console.log(`\n  На этом компьютере: http://localhost:${port}`)
  console.log('\n  Остановить: Ctrl+C\n')
})
