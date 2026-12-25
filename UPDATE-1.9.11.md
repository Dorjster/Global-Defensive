# Global Defensive 1.9.11

Created by **Darja**.

1.9.11 fixes a bug from 1.9.9 that broke the F9 performance overlay and 1.9.10's performance test.

What is fixed:

- **An error in every match frame.** 1.9.9 stopped drawing the 3D world under the start screen. That change put two
  timing values inside the drawing step, while the next line still read them, so every frame of a match stopped there
  with an error. The frame was already drawn and the game played normally. But everything after that line was skipped
  every frame:
  - the F9 performance overlay, which is why it never appeared on the owner's Windows laptop;
  - 1.9.10's performance test, which started but could never finish or show its table;
  - the processor-time numbers.

  The values now sit outside the drawing step, and a unit test checks that they stay there.

How to test on a Windows laptop:

1. In a match, press F9. The overlay should appear.
2. Press Esc → **Performance test (25 s)** and keep still. After 25 seconds a table appears. Press Copy and send it.

Known limits:

- Released on the unit tests only (the browser tests, speed runs and LAN gate were not run). Only the order of two
  lines in the frame loop changed. Nothing about the game's look or rules changed.
- 1.9.10 had no Mac download because GitHub had no Mac build machine free. 1.9.11 builds both.
