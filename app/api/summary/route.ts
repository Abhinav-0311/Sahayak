import { summarySchema } from "../../../lib/validation.ts";
import { assessSchemes } from "../../../lib/schemes.ts";
import { createSummary } from "../../../lib/pdf.ts";
import { jsonError, sameOrigin } from "../../../lib/http.ts";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return jsonError("अनुरोध स्वीकार नहीं है।", 403);
  if (Number(request.headers.get("content-length")) > 12000)
    return jsonError("जानकारी बहुत लंबी है।", 413);
  let input;
  try {
    input = summarySchema.parse(await request.json());
  } catch {
    return jsonError("तैयारी सूची की जानकारी सही नहीं है।", 400);
  }
  const assessment = assessSchemes(input.profile).find(
    (item) => item.id === input.selected,
  );
  if (assessment?.status !== "potential")
    return jsonError("पहले इस योजना की बाकी जानकारी पूरी करें और शर्तें जाँचें।", 422);
  try {
    const bytes = await createSummary(input.profile, input.selected);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="sahayak-preparation.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return jsonError("PDF नहीं बन सकी। बातचीत यहीं है। फिर कोशिश करें।", 500);
  }
}
