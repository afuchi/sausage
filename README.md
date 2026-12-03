# Sawmill Planner

Mobile-first photo-to-cut-list calculator. Photograph a log end with a ruler, calibrate the image, trace the usable wood, mark defects, and estimate which preset plank sizes fit.

## MVP workflow
1. Load a photo from the phone camera or device.
2. Tap two ruler marks and enter their real millimetre values.
3. Trace the usable wood boundary with at least three points.
4. Optionally mark rot, large checks or other unusable areas.
5. Enter plank sizes, quantities, priority order, kerf and allowance.
6. Review cut lines and per-pass estimates.
7. Print a workshop cut sheet or export the cut list as CSV.
8. Export the complete job as JSON, including the source photo, calibration, traced regions and cut settings. Import that file later to continue the job.\n\nPlank rows and kerf are remembered locally on the device. Use **Restore defaults** to reset them.

## Run locally
```bash
npm install
npm run dev:web
```

## GitHub Pages
Configured for https://afuchi.github.io/sausage/. Set repository Pages source to GitHub Actions.

## Measurement model and limitations
- Scale is the pixel distance between two ruler points divided by the difference in their real values.
- Boundary and defects are manually traced. Automatic detection is not included in this MVP.
- The planner stacks requested board layers from the bottom edge upward. It samples polygon scanlines at layer edges and near outline vertices, then estimates the widest continuous horizontal corridor shared by those scanlines. Layers intersecting marked defect polygons are rejected. Self-crossing or zero-area outlines are rejected.
- Rows are priority order. Kerf is added between accepted board passes; allowance is added to each board's cutting thickness.
- A single scale cannot correct perspective distortion or a ruler/log face at different depths.
- Planning estimate only, not a machine-control system. Confirm dimensions, stability, defects and safe setup at the mill.

## Later
Rotation/cant comparison, more robust geometry, automatic boundary suggestions, saved presets and a local job library.
