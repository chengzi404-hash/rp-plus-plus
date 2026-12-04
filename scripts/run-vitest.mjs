import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

// On Windows the drive letter keeps whatever casing the shell used to start us.
// If cwd is `d:\...` while Vitest resolves modules under `D:\...`, Node treats
// `file:///d:/...` and `file:///D:/...` as different modules and loads
// `@vitest/runner` twice, breaking `describe`/`it`. Normalize the drive letter
// before handing off to Vitest so the whole process uses one casing.
const resolvedCwd = resolve(process.cwd())
const cwd =
  process.platform === 'win32'
    ? resolvedCwd.replace(/^([a-z]):/, (_, drive) => `${drive.toUpperCase()}:`)
    : resolvedCwd
const vitestEntry = 'node_modules/vitest/vitest.mjs'

if (!existsSync(resolve(cwd, vitestEntry))) {
  console.error('vitest is not installed. Run `npm install` first.')
  process.exit(1)
}

const child = spawn(process.execPath, [vitestEntry, ...process.argv.slice(2)], {
  cwd,
  stdio: 'inherit'
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal))
}

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 0)
})
