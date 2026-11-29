import { respondToExtraction } from "../../../lib/conversation.ts";
import { sessionSchema } from "../../../lib/validation.ts";
import { extractTurn, ProviderError } from "../../../lib/gemini.ts";
import { jsonError, sameOrigin } from "../../../lib/http.ts";
import { extractLocally } from "../../../lib/local-extraction.ts";
import { requestLocalVoice } from "../../../lib/local-voice.ts";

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
    const useGemini = Boolean(process.env.GEMINI_API_KEY);
    let extracted;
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
      const bytes = await audio.arrayBuffer();
      if (useGemini) {
        extracted = await extractTurn(session, {
          audio: Buffer.from(bytes).toString("base64"),
          mimeType,
        });
      } else {
        const response = await requestLocalVoice("transcribe", bytes);
        const { transcript } = await response.json();
        if (typeof transcript !== "string" || transcript.length > 4000)
          throw new ProviderError("स्थानीय आवाज़ सेवा का जवाब सही नहीं है।");
        if (!transcript.trim())
          return jsonError("आवाज़ साफ़ सुनाई नहीं दी। थोड़ा पास आकर दोबारा बोलें।", 422);
        extracted = extractLocally(session, transcript);
      }
    } else if (typeof text === "string" && text.trim() && text.length <= 4000) {
      extracted = useGemini
        ? await extractTurn(session, { text: text.trim() })
        : extractLocally(session, text.trim());
    } else return jsonError("कुछ बोलें या अपना संदेश लिखें।", 400);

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
