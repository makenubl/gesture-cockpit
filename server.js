const http = require("http");
const fs = require("fs");
const path = require("path");

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 3220);
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const MODES = {
  drone: {
    title: "Drone",
    commands: [
      "takeoff",
      "land",
      "hover",
      "forward",
      "strafe_left",
      "strafe_right",
      "ascend",
      "descend",
      "yaw_left",
      "yaw_right",
    ],
  },
  robot: {
    title: "Humanoid Robot",
    commands: [
      "stand",
      "kneel",
      "idle",
      "walk_forward",
      "step_left",
      "step_right",
      "raise_arms",
      "crouch",
      "turn_left",
      "turn_right",
      "halt",
    ],
  },
};

const recentCommands = [];

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function resolveStaticPath(urlPathname) {
  const relativePath = urlPathname === "/" ? "/index.html" : urlPathname;
  const normalized = path
    .normalize(relativePath)
    .replace(/^(\.\.[/\\])+/, "")
    .replace(/^[/\\]+/, "");
  return path.join(PUBLIC_DIR, normalized);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function handleCommand(req, res) {
  let payload;
  try {
    payload = JSON.parse((await readBody(req)) || "{}");
  } catch {
    sendJson(res, 400, { ok: false, error: "Invalid JSON body" });
    return;
  }

  const { mode, commandId, label, source, confidence, meta } = payload;
  if (!MODES[mode]) {
    sendJson(res, 400, { ok: false, error: "Unsupported mode" });
    return;
  }

  if (!MODES[mode].commands.includes(commandId)) {
    sendJson(res, 400, {
      ok: false,
      error: "Unsupported command for mode",
      supported: MODES[mode].commands,
    });
    return;
  }

  const command = {
    mode,
    commandId,
    label,
    source,
    confidence,
    meta: meta || {},
    receivedAt: new Date().toISOString(),
  };

  recentCommands.unshift(command);
  recentCommands.length = Math.min(recentCommands.length, 25);

  sendJson(res, 200, {
    ok: true,
    command,
    queueDepth: recentCommands.length,
  });
}

function serveStatic(req, res, pathname) {
  const filePath = resolveStaticPath(pathname);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { ok: false, error: "Forbidden" });
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      if (error.code === "ENOENT") {
        sendJson(res, 404, { ok: false, error: "Not found" });
        return;
      }
      sendJson(res, 500, { ok: false, error: "Failed to read file" });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Content-Length": data.length,
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      modes: MODES,
      recentCommands,
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/command") {
    await handleCommand(req, res);
    return;
  }

  if (req.method === "GET") {
    serveStatic(req, res, url.pathname);
    return;
  }

  sendJson(res, 405, { ok: false, error: "Method not allowed" });
});

server.listen(PORT, HOST, () => {
  console.log(`Gesture Cockpit running at http://${HOST}:${PORT}`);
});
