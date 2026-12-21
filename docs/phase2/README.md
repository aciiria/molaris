# Phase 2 dental domain and regression record

The Phase 1 recovery points are b3760cc for the original application and 6a277cc for the regression record. Phase 2 retains the active dental-arch.glb and its sequential tooth lookup. The [Blender contract](../blender-integration-contract.md) specifies how future direct FDI assets declare their format and identify teeth.

## Teeth and chart surfaces

The FDI code is the primary key. A single generated catalogue provides the Universal number, patient side, arch, quadrant, position, name, type and applicable surface codes. Visual ordering and model aliases have separate responsibilities. The main chart and sidebar miniatures share the same path-to-region mapping.

| Quadrant | Example | Top | Right | Bottom | Left | Centre |
| --- | --- | --- | --- | --- | --- | --- |
| 1 upper right | 11 | Labial | Mesial | Palatal | Distal | Incisal |
| 2 upper left | 26 | Buccal | Distal | Palatal | Mesial | Occlusal |
| 3 lower left | 31 | Lingual | Distal | Labial | Mesial | Incisal |
| 4 lower right | 46 | Lingual | Mesial | Buccal | Distal | Occlusal |

The current in-memory codes retain their anatomical meaning. B is facial, L is internal, M and D point toward and away from the midline, and O or I covers the applicable centre. Future cervical or root findings can use a separate region field so the chart's five surfaces retain their meaning.

## Selection and findings

The default is a whole-tooth selection on 16. Select a tooth number or a pickable 3D tooth for whole-tooth mode. Use a surface to start or toggle a selection for one tooth. Deselecting the last surface leaves the tooth selected. Escape while focused in the chart clears selection and retains findings. Double-click retains the original, distinct action that removes that tooth's findings. Viewer hover is transient and separate from chart selection.

An exact structured duplicate matches tooth, condition, surface set, material, treatment and status. Reapplying an empty-note entry matches regardless of notes on the original, so the existing text survives. A distinct supplied note can make an otherwise identical imported observation distinct. Different surfaces, condition, material, treatment or status remain separate. Adding a planned treatment does not overwrite completed metadata or existing observations.

Missing alongside a recorded natural-tooth condition gets a review hint, with all entries preserved. Missing plus implant is allowed without a warning. Review the intended distinction between historical or planned entries and current anatomical state before adding rules to block any combination. Treatment and status retain their existing metadata semantics. They do not change the meaning of the condition or rank its colour.

Visual priority is Missing, Implant, Retained root, Crown, Filling, Caries, Fracture, Root canal treated, Impacted, Unerupted. The chart applies the ranking to each surface's eligible findings. The legacy viewer applies it to the tooth as a whole. The sidebar always shows each observation's extent and metadata. Removing a card may reveal another condition beneath it.

## Verification

- Production build, lint and both TypeScript project checks passed. All 37 Node tests passed, with one independent mapping case per permanent tooth. The existing Tailwind content and viewer chunk warnings remain.
- Headless Chrome at 1440 × 900 checked the actual pointer target, tooltip, picker label, coloured SVG path and sidebar diagram for mesial and distal on 11, 18, 21, 26, 31, 36, 41 and 46. It also checked removing the findings, entering notes, applying filling material, treatment and status, duplicate prevention, keeping both observations in a conflict, and explicitly clearing a tooth's findings.
- Whole-tooth outline, multi-surface selection, keyboard activation, last-surface deselection, Escape retaining findings, hover and legacy 3D picking passed. The expanded capture shows selected tooth 21, the 35° preset and translucent gingiva. Jaw slider limits and drawing, undo, redo and clear passed. Pointer resizing moved from 360 to 420 px and keyboard resizing continued to 436 px.
- Desktop, tablet and mobile full-page captures match the Phase 1 layout dimensions. The visible chart change is the new outline on the default tooth. The existing mobile viewer obstruction and small chart targets remain. Physical-device and cross-browser checks were outside this run. Rotation and zoom gestures were not explicitly retested.

| Viewport and state | Before | After |
| --- | --- | --- |
| Desktop 1440 × 900 | [Baseline](../phase1/desktop.png) | [Phase 2](desktop.png) |
| Tablet 768 × 1024 | [Baseline](../phase1/tablet.png) | [Phase 2](tablet.png) |
| Mobile 390 × 844 | [Baseline](../phase1/mobile.png) | [Phase 2](mobile.png) |
| Expanded viewer | [Baseline](../phase1/expanded.png) | [Phase 2](expanded.png) |

[Whole-tooth selection](whole-tooth.png) and [multi-surface selection with findings in all four quadrants](surfaces-and-findings.png).

## Performance comparison

The GLB is byte-identical at 12,315,732 bytes and 170,562 triangles. The 991 × 370 desktop canvas measured roughly 120 WebGL draw-active intervals per second in headless Chrome in both phases. Draw submissions are a CPU-side measurement. A quiet Phase 2 localhost run measured a 72 ms GLB request and first draw at 1.67 s, against Phase 1's 78–151 ms and 1.50–2.07 s. The first Phase 2 run overlapped build activity and measured 1.56 s for the request and 10.60 s to first draw. The repeat did not reproduce that delay. These samples do not establish production or device performance. The main bundle went from 241.68 to 243.10 kB and the viewer from 988.83 to 988.65 kB before gzip.
