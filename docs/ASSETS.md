# Restoring the Phase 1 assets

The baseline includes public/dental-arch.glb (active), mandible.stl and maxilla.stl. The active GLB SHA-256 is A5B2A57B4E19E21C2EFC5DF70E961133739B2597377C8BC89328D8224FB40B3E.

The two inactive single-mesh scans remain in public/ and were copied and verified in .local-recovery/ at the project root. Both locations for these scans are ignored by Git. These local copies share a disk and will not follow a clone. Keep an independent backup. The owner's desktop backup was not inspected. Do not rely on dist/ as a backup.

To restore a missing scan, copy it from .local-recovery/ or a verified independent backup to public/ with its original filename. Check the source and restored file with Get-FileHash -Algorithm SHA256. Preserve any differing file before replacement.

| Filename | SHA-256 |
| --- | --- |
| upper-arch.glb | 0B3D30BFA9DFBE3D2F7B7DD07A55E3EC054F136E77519EF62CD5F4816D5BA6C5 |
| lower-arch.glb | 0120BB69A540EC651780CB0645EF0F850AC471D9C943954220B2975B0A919A1A |

For a separate checkout use git worktree add --detach ../molaris-recovered BASELINE_HASH with the recorded commit ID. Install locked dependencies there with npm ci and run npm run dev. The inactive scans are optional for the current viewer.
