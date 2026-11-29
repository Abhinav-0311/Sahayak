import { ProviderError } from "./gemini.ts";

export async function requestLocalVoice(
  path: "transcribe" | "speak",
  body: string | ArrayBuffer,
) {
  const endpoint = process.env.LOCAL_VOICE_URL;
  if (!endpoint)
    throw new ProviderError("स्थानीय आवाज़ सेवा उपलब्ध नहीं है। Docker Compose से ऐप शुरू करें।", 503);
  let response: Response;
  try {
    response = await fetch(new URL(path, endpoint + "/"), {
      method: "POST",
      body,
      signal: AbortSignal.timeout(path === "speak" ? 15000 : 45000),
      cache: "no-store",
    });
  } catch {
    throw new ProviderError("स्थानीय आवाज़ सेवा ने जवाब नहीं दिया। फिर से कोशिश करें।", 503);
  }
  if (response.status === 422)
    throw new ProviderError("रिकॉर्डिंग सुनाई नहीं दी। दोबारा थोड़ा साफ़ बोलें।", 422);
  if (response.status === 429)
    throw new ProviderError("आवाज़ सेवा एक रिकॉर्डिंग सुन रही है। थोड़ा रुककर फिर बोलें।", 429);
  if (!response.ok)
    throw new ProviderError("स्थानीय आवाज़ सेवा में दिक्कत है। फिर से कोशिश करें।");
  return response;
}
