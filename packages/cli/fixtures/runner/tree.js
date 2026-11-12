// Starts a grandchild that appends to the file named by HEARTBEAT every 50 ms, then hangs.
// A runner that kills only the direct child leaves the grandchild writing.
const { spawn } = require("node:child_process");
const child = spawn(
  process.execPath,
  [
    "-e",
    "const fs=require('node:fs');setInterval(()=>fs.appendFileSync(process.env.HEARTBEAT,'x'),50)",
  ],
  { stdio: "ignore", env: process.env },
);
child.unref();
setInterval(() => {}, 1000);
