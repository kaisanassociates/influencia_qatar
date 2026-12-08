# Certificate fonts

`FreeSerif.ttf` and `FreeSerifBold.ttf` come from GNU FreeFont (https://www.gnu.org/software/freefont/), licensed GPLv3 **with the font exception**:
documents that embed the font (such as the certificate PDFs) are not covered by the GPL. The fonts are shipped unmodified.

They cover Latin, Malayalam, Devanagari (Hindi) and Tamil, which is what `src/modules/certificates/pdf.ts` uses for names in those scripts.
Arabic is not enabled (right-to-left shaping has not been verified in PDFs); such names still print as `?` and the admin is warned.

To use different fonts (for example Noto Sans Malayalam, SIL OFL), replace the two files keeping the same names, or edit `FONT_FILES` in `pdf.ts`.
