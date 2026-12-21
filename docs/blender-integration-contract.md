# MOLARIS Web and Blender export contract

Export a glTF 2.0 GLB with a stable scene hierarchy. Keep the patient's anatomical side in all identifiers. A direct FDI asset contains exactly 32 logical tooth roots named Tooth_11–Tooth_18, Tooth_21–Tooth_28, Tooth_31–Tooth_38 and Tooth_41–Tooth_48. Each root may be a mesh or a parent of several meshes. Prefixes and digit pairs are case-sensitive in the direct format.

| Custom property on tooth root | Type | Requirement and accepted values |
| --- | --- | --- |
| toothId | String | Required. Stable two-digit FDI key such as "16". |
| fdiNumber | String | Required. Same value as toothId and the name suffix. |
| universalNumber | Integer | Required. 1–32, matching the web FDI catalogue. FDI 18 is Universal 1, 28 is 16, 38 is 17 and 48 is 32. |
| arch | String | Required. upper for quadrants 1–2, lower for 3–4. |
| quadrant | Integer | Required. 1 upper right, 2 upper left, 3 lower left, 4 lower right. |
| toothType | String | Required. incisor at positions 1–2, canine at 3, premolar at 4–5, molar at 6–8. |
| originalObjectName | String | Optional. Source provenance only. |

Use the Blender glTF export option for custom properties and verify the exported GLB node JSON contains the required values in node extras, with the expected types. Validate each tooth root against the catalogue. Missing roots, repeated FDI identifiers, invalid values and any disagreement between root name and metadata should fail validation before picking is enabled. Give children distinct names and resolve their identity through the tooth root. Keep gingiva, bone, pivots and other non-tooth geometry outside tooth roots. Name the separate gingiva Gingiva_Upper and Gingiva_Lower under their respective arch groups. Document scale, axes and the lower jaw pivot with the export.

Enamel, cementum and other materials may coexist on a mesh or on separate crown and root children. Material names describe appearance and carry no tooth identity. A complete crown and anatomical roots can share one mesh initially. If future surface data is provided, document semantic regions separately with tooth-relative anatomical labels and coverage. The current chart's B, L, M, D, O and I codes retain their existing meaning. Cervical and root regions can extend the finding model as separate regions once supported. The five chart regions imply neither 3D masks nor pickable root regions.

## Explicit format selection

Assign the format at the asset configuration boundary. The current /dental-arch.glb is legacy-scan and uses the existing sequential lookup. A separately named future asset must be declared direct-fdi by a versioned manifest or explicit trusted configuration keyed by asset path and version. An unknown or conflicting format fails validation. Two-digit names alone are ambiguous.

| Node name | legacy-scan | direct-fdi |
| --- | --- | --- |
| Tooth_11 | 23 | 11 |
| Tooth_16 | 28 | 16 |

Phase 2 preserves the legacy loader and mapping. Version routing and GLB metadata validation are integration work for Phase 3.
