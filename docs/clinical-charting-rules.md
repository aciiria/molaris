# MOLARIS clinical charting rules

The condition catalogue supplies labels and colours. The rules in `src/data/clinicalRules.ts` define acceptance, target conversion, rendering roles, structural compatibility and precedence. These are charting conventions. The application records user-entered observations and plans.

| Finding | Accepted target and conversion | Chart and 3D representation |
| --- | --- | --- |
| Caries | Selected crown surfaces, Cervical, or a specific exposed Root side | Colour on the corresponding anatomical mask |
| Tooth-coloured filling | Selected crown surfaces, Cervical, or a specific exposed Root side with Composite or GIC | Colour on the corresponding mask and material in the record |
| Amalgam filling | Selected crown surfaces or Cervical | Colour on the selected areas. Root selections require a different compatible choice |
| Missing | Any selection on the tooth converts to the position | Cross on chart. Translucent reference geometry in 3D |
| Crown | Any selection converts to the anatomical crown | Crown colour on all five chart surfaces and on enamel, including the cervical enamel band. Cementum retains its own appearance |
| Implant | Any selection converts to the position | Existing implant marked I. The viewer uses a translucent position reference and an explanatory label |
| Root canal treated | Any selection converts to a tooth-level endodontic finding | RCT in the trapezium and a schematic label in the viewer's tooth info |
| Apical infection | Any selection converts to the apical region | A in the trapezium and an approximate-location label in the viewer's tooth info |
| Retained root | Any selection converts to the remaining root | Root colour and dashed absent-crown outline. Phase 7 hides the enamel primitive reversibly and leaves the cementum visible |
| Non-carious lesion | Selected crown surfaces or Cervical | Colour on the corresponding mask |
| Mobility | Any selection converts to the tooth and requests grade 1, 2 or 3 | M and the recorded grade in chart and tooth info. No synthetic movement |

Fracture remains available for selected areas, and impacted and unerupted remain tooth-level findings. A generic Root selection is distinct from the four exposed Root sides. The Phase 7 classifier identifies the side from a model hit, or the clinician can choose it in the chart. Root sides describe coarse anatomical directions across the modeled cementum. The model does not identify a specific root on a multirooted tooth. Endodontic and apical labels describe recorded observations and have no matching internal canal or lesion geometry. The model contains no implant mesh.

## Selection and saved records

Click a surface or tooth number as before. Use **Add teeth**, Shift-click, Ctrl-click or Command-click in the chart to extend selection. The 3D viewer supports the modifier keys. Every tooth in a batch keeps its own anatomical target. If any target is invalid for the action, the picker identifies that tooth and saves none of the batch. A successful entry clears temporary selection tint. Use **Record as** to separate an existing finding from a planned treatment. Treatment category and status remain independent fields.

The trapezium appears for a selected root or cervical area, a focused applicable chart action, or a recorded root-related finding. Ce, R, RCT and A identify the associated anatomy, and P identifies planned entries. A recorded trapezium remains after selection is cleared. Root-side details remain in the sidebar. Multiple findings can share the same trapezium.

## Compatibility and precedence

Crown with RCT, RCT with an apical finding, retained root with an apical finding, and restorations with recurrent caries may coexist. The rules preserve separate restorations and distinguish observations on different surfaces or root sides. Existing structural conflicts, such as retained root alongside an existing crown or missing alongside an existing implant, are flagged for review without removing either record. A planned implant can coexist with an existing missing position and leaves current anatomy unchanged.

Missing, implant and retained root take precedence for structural appearance in that order. Chart colour uses shared per-area priority. Where filling and caries overlap, the filling colour displays and both findings remain in the sidebar. Existing mobility has one current grade per tooth in the active examination. A new grade marks the previous record as historical, preserving its notes. Deleting a current grade leaves earlier grades historical. Planned mobility entries do not replace the existing grade.

The Phase 7 and standard fallback assets share these visual rules. The legacy scan retains chart and sidebar functionality and cannot show tooth-local surface colours or reliable enamel-only masking. Findings still belong to the application's current in-memory examination.
