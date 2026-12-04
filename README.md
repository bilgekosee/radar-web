# radar-web

A live radar screen in the browser for a small scanner built from leftover parts: an HC-SR04 ultrasonic sensor on a 28BYJ-48 stepper motor, driven by an Arduino Uno. The board sends angle and distance over USB, and Chrome draws the sweep using the Web Serial API, so you don't need a desktop app or a backend.

This repo is the web side of a blog series about opening an old mechatronics box and making things move again.

**Live demo: [radar-web-smoky.vercel.app](https://radar-web-smoky.vercel.app)**. Choose **Simulation** to try it without hardware. In Chrome or Edge you can connect your own board directly from the demo.

## The series

| Part | Post | What it covers | Code |
|---|---|---|---|
| 1 | [I Opened My Old Mechatronics Box. Here Is the First Morning.](https://medium.com/@bilge.koosee/i-opened-my-old-mechatronics-box-here-is-the-first-morning-63007ec67236) | Blink, the HC-SR04, the stepper, and a sweep that prints `angle,distance` | [`firmware/radar`](firmware/radar/radar.ino) |
| 2 | _coming soon_ | Mounting the sensor on the shaft, and drawing the radar in the browser | **this repo** |
| 3 | _planned_ | ROS 2: publishing the same data as a `LaserScan` | |
| 4 | _planned_ | A React dashboard for the robot over rosbridge | |
| 5 | _planned_ | MPU-6050 orientation as a three.js model | |
| 6 | _planned_ | Moving from the Uno to the STM32 | |

## What it does

- **Connects to the board over USB** with the [Web Serial API](https://developer.mozilla.org/docs/Web/API/Web_Serial_API). You pick the port in the browser, and the baud rate is selectable.
- **Draws a live sweep** on a canvas. Each angle shows free space in green up to the hit and the area behind the object in red. Old readings fade out.
- **Filters untrustworthy readings.** The firmware sends `-1` when no echo comes back. The app also ignores anything outside the sensor's 2–400 cm range, such as the stray `1207.87 cm` from part 1.
- **Simulation mode** produces fake data for a room with a wall, a box, and a drifting object, including occasional bad readings. Use it to try the UI without any hardware.
- **Record and replay.** While the board or the simulation is running, **Record** saves the raw serial lines with their timing. **Stop & save** downloads them as a `.json` file. Choose **Recording** as the source to play a file back at 0.5×–4× speed, optionally on a loop. Replays go through the same parser as the live board, so you can share a real scan with someone who doesn't have the hardware.
- **English and Turkish UI.** The app starts in the browser's language, and you can switch with the EN / TR toggle. The choice is remembered.
- **Stores scans in a LaserScan-shaped buffer** (`angle_min`, `angle_increment`, `ranges` in metres), so the ROS 2 step can reuse it. You can copy the current scan as JSON.

## Running it

You need Node 20+ and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev
```

Open http://localhost:5173 in **Chrome or Edge**. Firefox and Safari don't support Web Serial, but simulation mode works in every browser.

To connect to the board:

1. Open [`firmware/radar/radar.ino`](firmware/radar/radar.ino) in the Arduino IDE and upload it to the Uno.
2. **Close the Arduino IDE Serial Monitor.** Only one program can hold the port at a time.
3. Choose **USB Serial**, set the baud rate to match `Serial.begin(...)` in the sketch, and click **Connect to board**.
4. Choose the `usbserial` / `usbmodem` port in the browser's picker.

Web Serial only works in a secure context: `localhost`, or any HTTPS host such as Vercel or GitHub Pages.

## Hardware

| Part | Pins |
|---|---|
| HC-SR04 | VCC → 5V rail, GND → GND rail, Trig → D9, Echo → D10 |
| ULN2003 driver (28BYJ-48) | IN1 → D4, IN2 → D5, IN3 → D6, IN4 → D7, + / − → rails |

The Uno has one 5V pin, so both parts are powered from the breadboard's power rails. In code, the stepper pins are passed in the order `Stepper motor(2048, 4, 6, 5, 7)` (IN1, IN3, IN2, IN4). If you use the plain 4, 5, 6, 7 order, the motor buzzes but doesn't turn.

## Firmware

[`firmware/radar/radar.ino`](firmware/radar/radar.ino) is the sketch from part 1. It only needs the built-in `Stepper` library.

- Sweeps 0° → 180° → 0° in 5° steps. 2048 steps make one full turn, so 5° is about 28 steps.
- After each move it waits 60 ms so the motor stops vibrating, then triggers the HC-SR04.
- `pulseIn` has a 30 ms timeout. If no echo comes back, the sketch prints `-1` instead of a made-up distance.
- The sketch keeps track of the current step and only moves the difference, because the stepper can't tell where it is.
- Serial runs at 9600 baud, and the motor speed is 12 RPM. The 28BYJ-48 starts skipping steps above about 15 RPM.

Variable and function names are in Turkish (`olcVeYaz` = measure and print, `aciyaGit` = go to angle) so they match the blog post.

## Serial format

The board prints one line per reading:

```
angle,distance
```

- `angle` is in degrees, 0–180, in 5° steps. The sweep goes out and comes back.
- `distance` is in centimetres. `-1` means no echo came back within 30 ms.

```
0,172.35
5,171.90
10,48.12
15,-1
```

Lines that don't match this format, such as boot noise or a half line from connecting mid-stream, are skipped.

## Recording format

A recording is a JSON file that stores every raw line along with the time it arrived, in ms from the start of the recording:

```json
{
  "format": "radar-web-recording",
  "version": 1,
  "createdAt": "2026-12-04T10:00:00.000Z",
  "source": "serial",
  "config": { "angleMinDeg": 0, "angleMaxDeg": 180, "angleStepDeg": 5, "rangeMinCm": 2, "rangeMaxCm": 400 },
  "lines": [[0, "0,172.35"], [125, "5,171.90"], [250, "10,48.12"]]
}
```

Raw lines are saved, not parsed readings, so any future fix to the parser also applies to old recordings.

## Project structure

```
firmware/
  radar/radar.ino    Arduino sketch: sweep, measure, print angle,distance
src/
  scan/
    types.ts         Reading, ScanConfig, and the ScanSource interface
    parser.ts        parseLine() and a LineSplitter stream for chunked serial data
    scanBuffer.ts    latest reading per angle + toLaserScan()
    serialSource.ts  Web Serial source
    mockSource.ts    simulated room
    recording.ts     recording format, Recorder, and file validation
    replaySource.ts  plays a recording back with its original timing
  components/
    Radar.tsx        canvas renderer (requestAnimationFrame, no React re-renders per reading)
  App.tsx            controls, stats, raw serial log
```

Every data source implements `ScanSource`, so rosbridge can be added later as a third source without touching the radar.

## Scripts

| Command | |
|---|---|
| `pnpm dev` | dev server |
| `pnpm test` | parser and buffer tests (Vitest) |
| `pnpm lint` | oxlint |
| `pnpm build` | typecheck and production build |

## Known limitations

- In part 1 the sensor isn't mounted on the motor shaft yet, so the readings have the right shape but aren't a real scan. Fixing that is the first job of part 2.
- **The angle can drift after reconnecting.** The Uno resets every time the serial port is opened, and the sketch assumes the motor is at 0° when it starts. If you disconnect mid-sweep (say at 90°) and connect again, the board treats 90° as 0° and the whole scan comes out rotated. For now, turn the shaft back to 0° by hand before connecting. A proper fix, homing to a limit switch at startup, is planned for part 2.
- The HC-SR04 has a wide beam (about 15°), so walls look smeared across several angles. That's how the sensor behaves, not a bug in the drawing.
