import {spawnSync} from 'node:child_process';
const win = process.platform === 'win32';
const build = spawnSync(win ? 'cmd.exe' : 'sh',
  win ? ['/c', 'gradlew.bat', 'assembleDebug'] : ['./gradlew', 'assembleDebug'],
  {cwd: 'android', stdio: 'inherit'});
if (build.error) throw build.error;
process.exitCode = build.status ?? 1;
