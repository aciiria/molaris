# Codex task · Integrate the Molaris chart with the 3D model

Implement the chart-to-3D conversion in this website using the attached Molaris library through Stage 5. Inspect the existing chart schema, saved patient data, tooth numbering, rendering lifecycle and UI first. Follow this repository's conventions. Preserve chart labels, colours, persistence, patient isolation, navigation and unrelated functionality. Work locally and stop for review before deployment.

## Product behaviour

The chart is the source of truth. One chart entry activates one predefined visual result at the corresponding FDI site. A combined assembly such as a bridge counts as one result. Use the existing chart as the sole editing interface. Keep the model simple, with orbit, zoom, tooth selection, healthy comparison and a way to inspect hidden anatomy. Omit severity sliders, millimetre inputs, material menus, exploded views, component editors and the review viewer's treatment panels. Do not require extra choices to see a chart entry.

Inspect prostho/Molaris-review.html as the working offline reference and prostho/view.mjs for the current orchestration. Use the modular assets in the website. The offline file includes every stage and is for local comparison only. Keep Blender files out of the public build.

## Translate the existing chart

Map actual chart IDs in a single adapter. Validate FDI against the manifest and convert Universal numbering only where the app uses it. Preserve patient left/right and tooth-specific frames. Apply these presets only when an equivalent condition exists in the chart. Keep support for the other available model states in the adapter.

- Healthy or cleared site restores the approved natural tooth with its original gum, bone and material state.
- Missing hides the complete tooth including pulp and uses the healed closed site.
- Retained root uses the retained replacement including its existing root.
- Implant uses the existing fixture, abutment and implant crown as one visible replacement. Suppress the natural tooth, roots and pulp.
- Crown uses the prepared tooth, natural cementum and ceramic crown. Use the implant crown if the chart specifies an implant-supported crown.
- Prepared tooth uses the preparation and cementum alone.
- RCT uses the existing chamber and canals with the obturated material and coronal restoration. Show the treated internal anatomy through a translucent tooth when selected. Add a post or core only when charted. Preserve a compatible crown. Never apply treatment to a different tooth.
- Caries uses one cavitated caries patch. Use charted surfaces when available. Choose an approved connected MO, DO or MOD patch for a matching combination. Otherwise use a supported biting surface posteriorly or mesial surface anteriorly, then a valid manifest fallback for an unspecified surface.
- Non-Carious Lesion uses a facial cervical wedge by default or the approved oral cervical option if charted. Fractured uses an anterior incisal corner, canine tip or posterior cusp according to tooth class. Attrition uses an incisal or occlusal facet. Erosion uses an approved rounded depression. Read exact condition, pattern and surface codes from loss_v2/manifest.json. Use actual surface selections when supported. Never silently move an explicit unsupported surface to another side.
- Unerupted uses the covered upright pose. Partially erupted uses the partial pose. Impacted uses the approved mesioangular pose at 18, 28, 38 or 48 unless the chart supplies another supported angle. Respect eruption conflicts. Show covered teeth with a fixed translucent tissue inspection view on selection. Flag unsupported positions.
- Gingival recession uses one moderate facial preset at 0.5 or the recorded side. Horizontal loss uses 0.45 locally. Vertical loss uses 0.5 on the specified side or mesial by default. Furcation uses 0.6 only on supported multirooted positions. Peri-implant loss uses 0.5 only with an implant. These are normalized illustration settings. Keep them internal. For bone findings fade the affected arch's gingiva so the finding is visible. Restore normal tissue on clearing. Keep recession and bone changes independent.
- Fresh extraction uses the open socket with subdued clot. Healed extraction uses the closed site.
- Veneer, inlay and onlay use the seated insert matching the tooth. Preserve natural cementum. Honour the available treatment list for each tooth.
- Pontic replaces the tooth at the gap. A three-unit bridge uses the gap and the two approved adjacent retainers. Deduplicate shared assemblies. Partial dentures support the packaged 5–6 span per quadrant. A complete denture removes all 16 natural units on that arch and displays 14 artificial teeth. Match existing chart spans exactly. Do not silently substitute a different span or remove extra teeth.
- The approved model lacks direct fillings in tooth-coloured composite and amalgam, apical infection and grades 1–3 mobility. Preserve those records in the chart and indicate that their 3D view is unavailable. Avoid substituting indirect restorations, pulp colouring or periodontal loss. Keep other compatible changes visible.

## Implementation

1. Load the Phase 7 healthy GLB once via phase7/Molaris-Web/manifest.json and its loader. Use its fallback when required. Keep the original 32 Tooth_XX nodes and both arch parents. Capture resting transforms and immutable geometries. Respect units and mirrored axes. Use the Phase 7 surface resolver for picks. Clicking a tooth selects the chart position without adding a condition.
2. Implement a pure chart-to-scene mapping and a renderer that diffs previous and desired states. Use stable patient, FDI, component, surface and assembly keys. Rebuild from chart data after reload, undo, deletion and patient switch. Ignore stale asynchronous loads. Release temporary meshes, avoid duplicate geometry, reuse shared materials with separate per-site overrides and render on change.
3. Follow clinical_v1/package/README.md and clinical.mjs for roles, installation, pulp and placement. Use stage2 for legacy examples and loss_v2/patch.mjs for surface changes. Reject overlapping triangle edits. Use eruption/eruption.mjs before periodontal updates. Use perio/periodontal.mjs and assets/manifest.json for on-demand bone and temporary gingival changes. Always derive changes from the current pristine baseline. Use prostho/prostho.mjs prescription and loadWork for prostheses, following prostho/README.md. Retain jaw parenting. Read each manifest's coordinate rules before applying a transform.
4. Apply exactly one external replacement per site. Missing or extracted sites suppress incompatible natural anatomy. A prosthesis replacing a missing tooth occupies that gap. Never stack a natural tooth under an implant or denture. Treat charted RCT and a compatible crown as one coordinated assembly. Use the application's existing conflict rules. If ambiguous, preserve the chart and flag the conflict without fabricating a treatment. Recompute the affected assembly when any member changes.
5. Load GLBs and patches on demand. Preserve relative URLs. Serve gzip or Brotli with correct headers, avoiding double decompression. Resolve the viewer's local helper paths against the site's asset root. Use the site's existing Three.js instance. Keep the healthy GLB and library immutable. No uploads of patient data to external services.

## Acceptance

Test chart add, replace, clear, undo, reload, arch switching and patient switching. Exercise all 32 FDI positions, including mirrored surfaces, adjacent sites, rapid selection, missing teeth, RCT plus crown, implants, impactions, bone visibility, multi-site dentures and bridge removal. Confirm baseline restoration and absence of duplicate crowns or stale roots. Check mobile and desktop interaction, console errors and asset requests. Report the implemented chart mappings, unsupported records, tests and any remaining issues concisely. Stop for review.
