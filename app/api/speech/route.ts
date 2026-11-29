import { z } from "zod";
import { callGemini, ProviderError } from "../../../lib/gemini.ts";
import { jsonError, sameOrigin } from "../../../lib/http.ts";
import { requestLocalVoice } from "../../../lib/local-voice.ts";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return jsonError("अनुरोध स्वीकार नहीं है।", 403);
  if (Number(request.headers.get("content-length")) > 12000)
    return jsonError("संदेश बहुत लंबा है।", 413);
  try {
    const { text } = z
      .object({ text: z.string().trim().min(1).max(1800) })
      .strict()
      .parse(await request.json());
    if (!process.env.GEMINI_API_KEY) {
      const response = await requestLocalVoice("speak", text);
      return new Response(response.body, {
        headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
      });
    }
    const result = await callGemini("gemini-2.5-flash-preview-tts", {
      contents: [
        {
          parts: [
            {
              text: `Read the following Hindi text clearly and calmly. Speak only this text: ${text}`,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
        },
      },
    });
    const audio = result.candidates?.[0]?.content?.parts?.find(
      (part: { inlineData?: unknown }) => part.inlineData,
    )?.inlineData;
    if (!audio?.data)
      throw new ProviderError("आवाज़ उपलब्ध नहीं है। जवाब स्क्रीन पर पढ़ सकते हैं।");
    const pcm = Buffer.from(audio.data, "base64");
    const sampleRate = Number(
      /rate=(\d+)/.exec(audio.mimeType || "")?.[1] || 24000,
    );
    const header = Buffer.alloc(44);
    header.write("RIFF", 0);
    header.writeUInt32LE(36 + pcm.length, 4);
    header.write("WAVEfmt ", 8);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write("data", 36);
    header.writeUInt32LE(pcm.length, 40);
    return new Response(Buffer.concat([header, pcm]), {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
    });
  } catch (error) {
    return jsonError(
      error instanceof ProviderError
        ? error.message
        : "आवाज़ बनाने का संदेश सही नहीं है।",
      error instanceof ProviderError ? error.status : 400,
    );
  }
}
