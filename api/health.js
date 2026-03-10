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

module.exports = function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return;
  }

  res.status(200).json({
    ok: true,
    modes: MODES,
    recentCommands: [],
    platform: "vercel",
  });
};
