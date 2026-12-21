# PRD: Molaris — General Dentistry Charting & Patient Visual Guide

## 1. Product Overview

- **App Name:** Molaris
- **Vision:** An interactive, chairside general dentistry platform that bridges clinical charting (FDI notation) and patient comprehension. Built to reflect real general dental workflows in Singapore, where restorative, periodontal, surgical and orthodontic considerations are evaluated holistically during a Comprehensive Oral Exam.
- **Visual Identity:** Calming navy and baby blue clinical palette, anchored by a **4-Petal Lily + Tooth Emblem**, where each petal represents one of the four diagnostic pillars of oral health.
- **Target Audience:**
  - **Patients:** Clear, jargon-free visual explanations of why a tooth needs a filling vs. root canal, why gums bleed, or why a wisdom tooth poses nerve risks.
  - **Dental Students / Clinicians:** Practising FDI charting, clinical decision rules and chairside communication.

### Colour Palette

| Role | Hex |
|---|---|
| Navy (headers, buttons, main text) | `#14325C` |
| Medium navy (hover, active states) | `#23497A` |
| Baby blue (active tabs, selected teeth) | `#A9D3F5` |
| Pale baby blue (panels, highlights) | `#E3F1FC` |
| Page background | `#F7FAFD` |
| Cards | `#FFFFFF` |
| Amber alert | `#F59E0B` |
| Red alert | `#DC2626` |

Use white text on navy and navy text on baby blue. Amber and red are for clinical alerts only, always paired with a text label or icon.

## 2. Core Architecture & Global UI

### A. Top Navigation Bar

- **Brand Header:** Custom 4-petal lily + molar crown SVG logo and the Molaris title.
- **Global View Toggle:**
  - **Clinician Mode:** Exact FDI two-digit notation (11–48), anatomical terminology (mesial, distal, furcation, mesioangular, IAN proximity) and clinical decision criteria.
  - **Patient Mode:** Reassuring, plain-English explanations with a friendly **Molaris Patient Guide** card so anxious patients understand why a treatment is needed.
- **Action Controls:**
  - **Load Clinical Preset dropdown:** Healthy Checkup, Deep Molar Decay + Mild Gum Inflammation, Impacted Lower Wisdom Tooth, Anterior Crowding.
  - **Generate Patient Report button:** Compiles active findings across the 4 lenses into a prioritised, printable patient summary modal.

### B. 4-Petal Diagnostic Lens Bar

Four tabs mapped to the 4 petals of the emblem:

1. **Restorative** (Caries & Tooth Structure)
2. **Periodontal** (Gums & Supporting Bone)
3. **Wisdom Teeth** (Third Molar Surgical Assessment)
4. **Alignment** (Preventive Orthodontics & Occlusion)

### C. Central Canvas: Interactive 32-Tooth FDI Odontogram

- **Layout:** Standard charting view, facing the patient.
  - **Upper arch (maxillary):** 18 → 11 | 21 → 28
  - **Lower arch (mandibular):** 48 → 41 | 31 → 38
- **Anatomy:** Distinct SVG silhouettes for molars (multi-cusped, broad), premolars (bicuspid), canines (pointed cusp) and incisors (flat incisal edge).
- **Visual Feedback:** Fill and border colours, surface overlays and status badges update from the data in the selected lens.

## 3. The 4 Clinical Lenses

### Lens 1: Restorative & Caries

**Inputs (Inspector Panel)**

- Affected surfaces: M (Mesial), O (Occlusal/Incisal), D (Distal), B (Buccal), L (Lingual/Palatal)
- Decay depth: None (Sound), Enamel Only, Into Dentin, Pulp Involvement
- Presence: Present or Missing
- Separate toggles: Existing Crown, Root Canal Treated (both can be on; both disabled if Missing)
- Undermined cusp: Yes/No

**Clinical Decision Rules**

| Finding | Suggested care |
|---|---|
| Enamel only, non-cavitated | Fluoride varnish, fissure sealant and remineralisation monitoring |
| Into dentin, 1–2 surfaces, no undermined cusp | Direct composite resin restoration |
| Into dentin, 3+ surfaces or undermined cusp | Indirect ceramic onlay or full-coverage crown |
| Pulp involvement | Assess pulp diagnosis and restorability: vital pulp therapy, root canal therapy with cuspal coverage, or extraction |

**Visual Aid:** Live 2D tooth cross-section SVG showing enamel, dentin and pulp chamber, shading lesion depth so patients see how close decay is to the nerve.

### Lens 2: Periodontal

**Inputs (Inspector Panel)**

- 6-point pocket depths, 1–10 mm: MB, B, DB, ML, L, DL (default 2 mm)
- Bleeding on Probing (BOP): Yes/No for each of the 6 sites
- Mobility: Grade 0, I, II, III

**Site Rules (check in this order)**

1. **≥ 6 mm:** Red Severe Deep Pocket Alert; consider specialist referral or localised periodontal therapy.
2. **4–5 mm, with or without BOP:** Amber Deep Pocket Alert; assess for periodontitis.
3. **1–3 mm:** No pocket alert.

**Whole-Mouth Rules (when no pocket is ≥ 4 mm)**

- BOP below 10% of sites: Clinically healthy periodontium
- BOP 10% of sites or more: Gingivitis (assumes no attachment or bone loss)

Periodontitis diagnosis needs clinical attachment loss or radiographic bone loss, so pocket depth and BOP alone do not confirm it.

**Live Metrics Bar:** Whole-mouth BOP % (bleeding sites ÷ sites on present teeth) and count of pockets ≥ 4 mm.

### Lens 3: Wisdom Teeth

- **Focus Teeth:** 18, 28, 38 and 48 highlighted.
- **Inputs (Inspector Panel):**
  - Eruption status: Unerupted, Partially Erupted (pericoronitis risk), Fully Erupted, Extracted
  - Impaction angle (Winter's classification): Vertical, Mesioangular, Horizontal, Distoangular
  - Proximity to Inferior Alveolar Nerve (38 and 48): Low (clear distance), Moderate (close to canal), High (root tip touching or superimposed on canal)
- **Visual Aid:** 2D side view showing the wisdom tooth at the chosen angle against the adjacent second molar (17, 27, 37 or 47), with the nerve canal underneath for lower teeth.
- **Clinical & Consent Summary:** Food-trap decay risk on the adjacent second molar and surgical extraction complexity. Patient Mode generates a pre-op consent and post-op recovery checklist (e.g. temporary lip or chin numbness awareness for high IAN proximity, dry socket prevention).

### Lens 4: Alignment & Preventive Orthodontics

- **Inputs (Inspector Panel):**
  - Presets: Ideal Arch, Mild Anterior Crowding, Midline Diastema, Bimaxillary Protrusion
  - Sliders: crowding severity (0–8 mm), tooth rotation (0–35°)
  - Treatment staging scrubber (Tray 1 to Tray N) that animates teeth into alignment
- **Rules:**
  - Estimate aligner trays using limits of 0.25 mm translation or 2.0° rotation per tray.
  - Composite attachment alert when rotation > 15°.
  - Interproximal reduction (IPR) alert when crowding > 3 mm.
  - Callout explaining how crowded teeth create plaque traps that raise caries and gingivitis risk.

## 4. Take-Home Patient Report Modal

**Generate Patient Report** combines findings from all 4 lenses:

1. **Priority 1, Urgent / Active Disease:** e.g. pulp-involved decay, pockets ≥ 6 mm, acute pericoronitis.
2. **Priority 2, Restorative & Preventive Care:** e.g. dentin fillings, gingivitis care, assessment of 4–5 mm pockets.
3. **Priority 3, Elective & Long-Term Monitoring:** e.g. asymptomatic impacted wisdom teeth, preventive alignment.

