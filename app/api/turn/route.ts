import { respondToExtraction } from "../../../lib/conversation.ts";
import { sessionSchema } from "../../../lib/validation.ts";
import { extractTurn, ProviderError } from "../../../lib/gemini.ts";
import { jsonError, sameOrigin } from "../../../lib/http.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!sameOrigin(request))
    return jsonError("यह अनुरोध स्वीकार नहीं किया जा सकता।", 403);
  if (Number(request.headers.get("content-length")) > 12 * 1024 * 1024)
    return jsonError("रिकॉर्डिंग बहुत बड़ी है। 45 सेकंड तक बोलें।", 413);
  try {
    const form = await request.formData();
    const session = sessionSchema.parse(
      JSON.parse(String(form.get("session") || "{}")),
    );
    const text = form.get("text");
    const audio = form.get("audio");
    if (typeof text === "string" && text.trim() && audio instanceof File)
      return jsonError("एक बार में आवाज़ या लिखा हुआ संदेश भेजें।", 400);
    let input;
    if (audio instanceof File) {
      const mimeType = audio.type.split(";")[0];
      if (
        ![
          "audio/webm",
          "audio/wav",
          "audio/x-wav",
          "audio/mp4",
          "audio/mpeg",
          "audio/ogg",
        ].includes(mimeType)
      )
        return jsonError("यह ऑडियो प्रकार स्वीकार नहीं है।", 415);
      if (audio.size < 100 || audio.size > 10 * 1024 * 1024)
        return jsonError("रिकॉर्डिंग खाली या बहुत बड़ी है। फिर कोशिश करें।", 400);
      input = {
        audio: Buffer.from(await audio.arrayBuffer()).toString("base64"),
        mimeType,
      };
    } else if (typeof text === "string" && text.trim() && text.length <= 4000) {
      input = { text: text.trim() };
    } else return jsonError("कुछ बोलें या अपना संदेश लिखें।", 400);

    const extracted = await extractTurn(session, input);
    return Response.json(respondToExtraction(session, extracted), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ProviderError)
      return jsonError(error.message, error.status);
    return jsonError(
      "जानकारी का प्रारूप सही नहीं है। पेज ताज़ा करें या संदेश छोटा करके कोशिश करें।",
      400,
    );
  }
}
