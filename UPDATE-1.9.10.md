# Global Defensive 1.9.10

Created by **Darja**.

1.9.10 adds a performance test to find what slows Windows office laptops down. On the owner's Dell Latitude 5550,
1.9.9's Lowest preset drew only 960×540 with under 200 draws on full power, yet the Intel graphics stayed at 100 % and
the game ran at 30–44 fps. Something that does not shrink with the picture fills the chip, and the test finds it on the
laptop itself.

What is in it:

- **Performance test.** In a match, press Esc → **Performance test (25 s)**. Stand still and don't touch the mouse
  (Practice is best, so nobody shoots you). For 5 seconds each, it measures the match as it is, then without the HUD,
  then at half size, then with an empty scene, then empty at half size. At the end a table shows each step's frame
  rate, frame times, processor time and graphics-chip time, with the GPU, preset, picture size, VSync and canvas mode.
  The text is already selected: press Ctrl+C (or Copy) and send it. Nothing is saved or sent anywhere by the game.
- **Performance overlay errors show.** If the F9 overlay fails while building its text, its first line now says what
  failed instead of the box staying empty. (On the owner's Windows laptop the overlay never appeared.)

Known limits:

- Released on the unit tests only (the browser tests, speed runs and LAN gate were not run): 1.9.10 adds a test and
  changes nothing about the game's look or rules.
- The graphics-chip time is the game's own drawing only. If it is low while the frame rate is low, the time goes
  outside it (the page's compositor, the HUD, presenting the window), and the steps show which.
