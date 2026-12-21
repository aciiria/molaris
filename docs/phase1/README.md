# MOLARIS v0.1 regression record

Local baseline b3760cc9787d0443380f2278b24e7f71e2c80fa5 on main. See [asset recovery](../ASSETS.md). Tests used a fresh Chrome headless profile on Windows, Vite development server on localhost and synthetic data. No physical touch devices or cross-browser testing. Checked boxes indicate actions verified during Phase 1. Repeat for future changes.

## Regression checklist

- [x] Run npm run build and npm run lint. Both returned 0. Build warnings cover Tailwind's empty content list and the 988.83 kB minified viewer chunk (263.23 kB gzip).
- [x] Compare default tooth 16, branding, colour, chart and controls against full-page captures at [1440 x 900](desktop.png), [768 x 1024](tablet.png) and [390 x 844](mobile.png), DPR 1. Sidebar stacks below the chart on narrower layouts. No horizontal document overflow measured.
- [x] Count 32 cells. Select tooth 26 occlusal then mesial. Confirm both labels, apply Caries and verify a Planned card with both surfaces.
- [x] Enter a note, verify its text, remove the card and verify count zero.
- [x] Choose Open, confirm 35 degrees, enable Gum X-ray and check both arches in [expanded view](expanded.png). Verify drawing toolbar and close viewer.
- [x] Click an upper 3D tooth, move pointer away and confirm picker switches from 26 to 21 with no active surfaces.
- [x] Focus separator and press Left. Confirm width increases from 360 to 376 px.
- [ ] Drag separator 60 px left. Expected 420 px from default. Failed at baseline.
- [ ] Recheck zoom, rotation, annotation undo/redo, jaw slider limits, individual surface toggling, all quadrant orientations, clearing, all condition categories and treatment metadata.
- [ ] On future GLBs verify 32 unique FDI identities, correct jaw movement, independent picking and visual synchronization in both directions.

## Observed issues

Desktop separator measured 24 x 0 CSS pixels. Pointer drag left width unchanged at 360 px. At 390 px the viewer controls obscure part of the lower arch and 16 cells share a very narrow row. Touch usability needs device testing. No code fixes applied.

## Static findings and risks

- Active scan has only Tooth_01 through Tooth_16 and two jaw meshes. Sequential lookup and hardcoded grouping are incompatible with direct FDI object names. Lower teeth lack independent objects.
- Main SVG path positions are fixed while sidebar diagrams mirror by quadrant and arch. Compare mesial on 16 and buccal on 46 across both displays before relying on orientation.
- Chart uses newest applicable finding and viewer uses fixed condition priority. Overlapping findings can disagree. Whole-tooth 3D colouring loses surface detail.
- Findings are memory-only. Double-click clearing has no recovery. Duplicates and conflicting conditions are accepted.
- Both arches are traversed every frame. Material replacement, missing model error handling and fixed pivot need review. Inactive scans add about 188 MB to dist because Vite copies public assets. No runtime memory or production network benchmark was performed.

## Performance

Active public/dental-arch.glb contains 12,315,732 bytes and 170,562 triangles across 18 meshes. Chrome resource timing on localhost measured 78 to 151 ms over five loads. Request start varied from 1.03 to 2.56 seconds after navigation. Two WebGL-instrumented runs recorded first draws at 1.50 and 2.07 s. This includes startup and is not a full interactivity measurement.

At 1440 x 900 with a 991 x 370 canvas, Chrome reported 360 animation callbacks in 3 seconds. A per-frame flag on WebGL2 drawArrays and drawElements counted about 120 draw-active intervals per second in the static view. This measures CPU submissions in headless Chrome, not GPU completion, displayed FPS or mobile performance. Repeat with the same viewport and cache conditions and compare actual device performance before optimizing.
