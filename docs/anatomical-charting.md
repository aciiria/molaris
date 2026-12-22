# Anatomical highlighting and contextual charting

The active Phase 7 GLBs use their original tooth-local mesial, facial and coronal axes and sampled cementoenamel junction (CEJ). The fragment shader mirrors the supplied point classifier on the existing meshes. It adds selection light only to the chosen crown surfaces, cervical band or cementum. Original material slots, vertex colours and textures remain in use. Existing crown finding colours retain their previous precedence. Findings entered while a root or cervical region is selected colour only that region, and keep their existing material, treatment, status and note fields.

Select any tooth or crown surface in the odontogram to use its **Root** and **Cervical** chart actions. A click on an exposed root or cervical band in the viewer opens the same contextual trapezium. Gum X-ray and the individual gum controls can expose these regions. The trapezium shows one region at a time. Selecting a crown surface, selecting another tooth, pressing Escape in the chart, or toggling the region off closes it. The findings sidebar continues to display the stored regional finding. Deselecting the last area leaves the tooth in focus without tint. The tooth-number button explicitly selects the whole tooth.

## Limits

The shipped classifier uses a sampled CEJ and local directional thresholds, so line angles and incisal or occlusal boundaries are approximate. The narrow cervical region is an enamel band defined by the classifier. Cementum is treated as a single root region per tooth, including teeth with multiple roots. The legacy scan remains usable for whole-tooth selection and lacks the frames needed for localized rendering or root and cervical picking.
