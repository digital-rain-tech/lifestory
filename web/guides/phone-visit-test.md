# Test a one-hour visit on a phone

Use this sheet for [issue #1](https://github.com/digital-rain-tech/lifestory/issues/1). No phone has been tested yet. The browser tests use desktop Chromium and a simulated microphone. They do not show that a phone keeps recording with the screen locked or during a call.

Use invented conversation. Remove names, phone numbers, device identifiers, album addresses and invitation links before posting results.

## Set up

1. Serve a fictional album over HTTPS. Phones only allow the microphone on a secure address. See “Optional network setup” in the README.
2. Use two phones, A for recording and B for listening, with separate invitations to the same family album. Use a contributor account on A.
3. Note the phone model, system version, browser and version, free space and battery level. Do not use a private window.
4. Start the phone’s own recorder on a third device as a reference.

## Record

1. On A, open **Record a story** and choose **Start recording**. Say “marker start” and the time.
2. Say “marker ten” at ten minutes and “marker end” just before one hour. Between them, say the time every five minutes.
3. Choose **Stop recording**. Write down the time shown after “Playable to”.
4. Choose **Listen and choose a part**. Play all three markers. Compare their positions with the reference recording.

## Interrupt

Start a new recording for each row. Say the time aloud every ten seconds. Interrupt after at least two minutes and wait one minute. Then return to the album and open **Record a story**.

| Interruption | What to do |
| --- | --- |
| Screen lock | Press the power button |
| Call | Answer a call from another phone. Repeat and decline it |
| App switch | Open the camera, then a video with sound |
| Low space | Fill the phone until under 50 MB is free, then record |
| No network | Turn on airplane mode during recording |
| Forced close | Swipe the browser away in the app switcher |
| Restart | Restart the phone while recording |

For each row, check that:

- the page says why recording stopped, or shows that audio may be missing
- the audio really plays to the time shown after “Playable to”
- **Continue in a new part** makes a separate part
- phone B sees nothing in the album

Repeat the hour with the phone’s own recorder and use **Choose a recording** to open the file.

## Report

Add one line per phone, browser and interruption to the issue. Write “not tested” for anything skipped.

| Phone and system | Browser | Interruption | Time spoken when interrupted | Playable to | Last time heard | Message shown | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | not tested |

If a phone cannot record an hour, list it as unsupported and recommend its own recorder with **Choose a recording**.
