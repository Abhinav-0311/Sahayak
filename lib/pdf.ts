import path from "node:path";
import PDFDocument from "pdfkit";
import { assessSchemes, displayValue, fields, schemes } from "./schemes.ts";
import type { Profile, ProfileKey, SchemeId } from "./schemes.ts";

export async function createSummary(
  profile: Profile,
  selected: SchemeId,
): Promise<Uint8Array> {
  const assessment = assessSchemes(profile).find(
    (item) => item.id === selected,
  );
  if (assessment?.status !== "potential")
    throw new Error("Scheme requirements remain unresolved.");
  const scheme = schemes.find((item) => item.id === selected)!;
  const document = new PDFDocument({
    size: "A4",
    margin: 52,
    info: {
      Title: "Sahayak - Application preparation summary",
      Author: "Team Augment",
    },
  });
  document.font(
    path.join(process.cwd(), "public/fonts/NotoSansDevanagari.ttf"),
  );
  const chunks: Buffer[] = [];
  const completed = new Promise<Uint8Array>((resolve, reject) => {
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
  });
  const ink = "#20392d";
  const muted = "#5c695f";

  function paragraph(text: string, size = 11, color = ink, after = 10) {
    document.fontSize(size).fillColor(color).text(text, { lineGap: 5 });
    document.moveDown(after / size);
  }

  paragraph("सहायक", 28, "#215b45", 0);
  paragraph("आवेदन के लिए तैयारी सूची", 15, ink, 16);
  paragraph(scheme.name, 17, ink, 3);
  paragraph(
    "यह आपके बताए विवरण पर आधारित प्रारंभिक तैयारी है। अंतिम पात्रता, दस्तावेज़ और लाभ की स्वीकृति सरकारी विभाग तय करता है।",
    10,
    muted,
    16,
  );
  paragraph("आपकी बताई जानकारी", 13);
  for (const key of Object.keys(profile) as ProfileKey[]) {
    paragraph(
      `${fields[key].label}  —  ${displayValue(profile[key]!)}`,
      10,
      ink,
      2,
    );
  }
  paragraph("तैयार रखने वाले दस्तावेज़ और अगले कदम", 13, ink, 6);
  scheme.documents.forEach((item, index) =>
    paragraph(`${index + 1}. ${item}`, 10),
  );
  paragraph(scheme.note, 10, muted);
  paragraph("आधिकारिक आवेदन और स्थानीय पुष्टि", 13, ink, 4);
  paragraph(scheme.application, 9);
  paragraph("नियमों का सरकारी स्रोत", 12, ink, 3);
  paragraph(scheme.source, 8, muted);
  paragraph(`स्रोत जाँच की तारीख  —  ${scheme.checkedOn}`, 9, muted);
  paragraph(
    "यह तैयारी सारांश है। इस PDF से आवेदन जमा नहीं होता और लाभ स्वीकृत नहीं होता।",
    10,
    muted,
  );
  document.end();
  return completed;
}
