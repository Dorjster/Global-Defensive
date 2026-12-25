# Global Defensive 1.9.14

Windows only: Medium holds 60 fps on Intel laptops. The Mac is unchanged.

## Windows Medium
- **Lighter maps.** The owner's Latitude dropped to 37 fps on Dust II's open ground (CPU 7 ms; with the map hidden, a steady 60). The cause is the full maps' ~3M triangles. Mirage, at 1.2M, already held 60. Windows Medium now draws each map at Mirage's weight:
  - With the new asset pack: each map cut to ~1.2M triangles, keeping the full textures and normal maps (`models.maps.<id>.mid`).
  - Until the pack is imported: the map's light version (~1.5M triangles, what Low holds 60 with). Mirage keeps its full map.
- **Resolution actually adapts now.** 1.9.13's 60% floor never acted: Medium sized itself on its own between-rounds path. Windows Medium now starts at 80% of the screen's pixels (sharpened) and the dynamic resolution steps down to 60% when needed, like Low.
- Sun shadows, bloom, gun skins, blood and ragdolls stay as Medium.
