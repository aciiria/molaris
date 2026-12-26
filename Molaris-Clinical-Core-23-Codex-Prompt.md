# Molaris website integration · Clinical Core 23

Use only Molaris-Web-Clinical-Core-23.zip from the project root. Ignore every previous 3D package, extracted asset library and integration prompt, including Stage 5 and the 16-finding Clinical Core. Preserve those files. Wait for explicit authorization to modify the website.

Once authorized, read the new package's README.md, manifest.json and COVERAGE.md. Integrate exactly the following 23 findings using the manifest's supported FDI positions, surface rules and compatibility constraints.

- Filling (Tooth-Coloured)
- Filling (Amalgam)
- Missing
- Caries
- Non-Carious Lesion
- Fractured
- Impacted
- Implant
- Crown
- Bridge
- Pontic
- Inlay/Onlay
- Watch
- Attrition
- Bridge Abutment
- Veneer
- Molar Band
- Buccal Inclination
- Lingual/Palatal Inclination
- Supraerupted
- Erupted
- Gold
- Demineralisation Lesion

The chart is the source of truth. Each entry automatically applies one preset at the corresponding tooth or surface. Map existing chart labels to the exact manifest names. Keep Inlay/Onlay as one condition. Preserve existing records and flag unsupported entries without substituting a different finding. Use the supplied runtime to apply the full list per changed tooth, including compatible findings, bridge supports, removal, undo and reload. Keep the existing website design and unrelated functionality. Use viewer.html for reference only. Omit sliders, preset menus and separate 3D editing controls.

Test all 23 findings and report any integration issues. Stop for review before deployment.