# Gesture Cockpit

Browser-based simulator for a social-demo style control surface:

- webcam hand tracking
- browser speech recognition
- live command HUD
- toggle between drone and humanoid robot

## Run

```bash
cd /Users/ubl/Wifi/gesture-cockpit
node server.js
```

Open `http://127.0.0.1:3220` in Chrome.

## What it does

- `Drone` mode:
  - takeoff, land, hover
  - strafe left and right
  - ascend and descend
  - yaw left and right
  - forward
- `Humanoid` mode:
  - stand, kneel, idle, halt
  - walk forward
  - step left and right
  - turn left and right
  - raise arms
  - crouch

## Input mapping

- open palm centered: hover or idle
- open palm left or right: strafe or sidestep
- open palm high or low: ascend or descend, raise or crouch
- banked palm: yaw or turn
- peace sign: move forward
- fist: land or halt
- thumbs up: takeoff or stand
- thumbs down: descend or kneel

## Notes

- This is a simulator and command visualizer, not a real drone bridge yet.
- Chrome is recommended for speech recognition.
- Camera and microphone permissions are required for full interaction.
