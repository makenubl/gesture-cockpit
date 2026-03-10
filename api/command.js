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

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return;
  }

  let payload;
  try {
    payload =
      typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  } catch {
    res.status(400).json({ ok: false, error: "Invalid JSON body" });
    return;
  }

  const { mode, commandId, label, source, confidence, meta } = payload || {};
  if (!MODES[mode]) {
    res.status(400).json({ ok: false, error: "Unsupported mode" });
    return;
  }

  if (!MODES[mode].commands.includes(commandId)) {
    res.status(400).json({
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

  res.status(200).json({
    ok: true,
    command,
    queueDepth: recentCommands.length,
    platform: "vercel",
  });
};
