# Molaris Phase 7 model integration

The [Blender integration contract](blender-integration-contract.md) documents the original, generic direct-FDI profile. The shipped Phase 7 profile follows the Blender team's Molaris-Web package, including the names Upper, Lower, Upper_Gingiva and Lower_Gingiva. Blender tooth IDs such as Tooth_36 carry a numeric fdiNumber such as 36. The viewer verifies these against the existing chart catalogue and retains the exported surface frames and source metadata.

## Model delivery and recovery

| Delivery | Local URL | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| Meshopt | /dental/v7/molaris.glb | 5,744,576 | cdbaf93634779807b42c5f8c316fb205c2f99bbf63fca30eb3ebba6a12488120 |
| Standard | /dental/v7/molaris-v06.glb | 11,931,768 | 2cf5ab1aa91b0a36375d06e95aef1be5beb9cee7ca7525b20aee575de6c37aa7 |
| Original scan | /dental-arch.glb | 12,315,732 | a5b2a57b4e19e21c2efc5df70e961133739b2597377c8bc89328d8224fb40b3e |

The viewer tries Meshopt when supported, then standard GLB if decoding or fetching fails. If neither Phase 7 GLB loads, it uses the original scan and its legacy aliases. Versioned asset files are served as ordinary GLB. The compressed transport sidecars stay in the supplied package. Serving sidecars later requires deploying the correct Content-Encoding and Vary negotiation. No change to hosting is needed for local use. Recovery branch recovery/pre-phase7-model points at 5e8f03c.

The vendor source files under src/viewer/molaris-v7 are preserved as supplied. The website uses their binding and surface resolver with its own fallback ladder and React Three Fiber event handling. The mesh primitives keep their authored enamel, cementum and gum materials, normals and vertex colours. The viewer applies opacity and highlights to cloned materials.

## Interaction and calibration

- Crown picks use the supplied anatomical classification and toggle the corresponding existing chart surface. Root and cervical picks select the whole tooth because the chart currently has no corresponding surface codes.
- Select a tooth in the chart to show its visibility control in the 3D viewer. Hiding it affects both its enamel and cementum. Select its chart number again to show it. Visibility is independent of the recorded clinical findings.
- Upper and Lower gums have independent visibility buttons. Gum X-ray retains both gum materials at 35% opacity when on. Opaque gums block picks, translucent gums let picks through, and hidden meshes are excluded.
- The Phase 7 model uses its authored units at uniform scale 1. Camera position is [0, 0.35, -2.85], target is [0, 0.065, 0.07], and field of view is 35 degrees. The lower jaw and its gum rotate around the X axis at [0, 0.11, 0.53] in viewer units. This is a visual hinge, with the existing 0–40 degree range and 35 degree preset.
- The vendor surface classifier uses a tooth-local frame and a sampled CEJ. Cusps and line angles are approximate. Clinical findings still use the existing chart schema, and the viewer does not store picked coordinates.

## Automated coverage

The actual bundled GLBs are decoded in tests. They have matching positions, normals, vertex colours, triangle indices and authored material colours. Both variants provide 232,646 triangles. One raycasting case per tooth verifies that its crown is selectable with neighbouring geometry present and that hiding and showing the root removes and restores its pick target. Tests cover mapping provenance and the bridge from anatomical labels to the current chart codes.
