import { assessSchemes, displayValue, fields, schemes } from "./schemes.ts";
import type { Profile, ProfilePatch, ProfileKey, SchemeId } from "./schemes.ts";

export type Intent =
  | "discover"
  | "confirm"
  | "correct"
  | "select"
  | "next"
  | "repeat"
  | "explain"
  | "unknown";

export function mergeProfile(profile: Profile, patch: ProfilePatch): Profile {
  const merged = { ...profile };
  for (const key of Object.keys(patch) as ProfileKey[]) {
    if (patch[key] === null) delete merged[key];
    else if (patch[key] !== undefined)
      Object.assign(merged, { [key]: patch[key] });
  }
  return merged;
}

export function buildTurn(
  profile: Profile,
  intent: Intent,
  selected: SchemeId | null = null,
  checklistIndex = 0,
) {
  const assessments = assessSchemes(profile);
  const selectedResult = assessments.find((result) => result.id === selected);
  if (selectedResult && ["unmet", "outside"].includes(selectedResult.status)) {
    selected = null;
    checklistIndex = 0;
  }
  let questionKey: ProfileKey | null = null;
  let reply: string;
  let ready = false;
  const chosen = schemes.find((scheme) => scheme.id === selected);
  const chosenResult = assessments.find((result) => result.id === selected);

  if (profile.state && profile.state !== "Madhya Pradesh") {
    reply =
      "इस समय मैं मध्य प्रदेश के लिए मदद कर सकता हूँ। आपके राज्य की सही प्रक्रिया इस प्रोटोटाइप में नहीं है। राज्य गलत सुना हो तो सुधार सकते हैं।";
  } else if (chosen && chosenResult?.status === "potential") {
    checklistIndex = Math.min(
      Math.max(0, checklistIndex),
      chosen.documents.length - 1,
    );
    ready = true;
    reply = `${chosen.name} की बताई गई शर्तें मेल खाती हैं। अंतिम स्वीकृति सरकारी सत्यापन पर निर्भर है। दस्तावेज़ ${checklistIndex + 1}। ${chosen.documents[checklistIndex]} ${checklistIndex < chosen.documents.length - 1 ? "अगला सुनने के लिए अगला कहें।" : "आपकी तैयारी सूची डाउनलोड के लिए तैयार है।"}`;
  } else {
    const possible = assessments.find(
      (result) => result.status === "potential",
    );
    const missing =
      chosenResult?.missing ??
      (possible
        ? []
        : (assessments
            .filter((result) => result.status === "unknown")
            .sort((a, b) => a.missing.length - b.missing.length)[0]?.missing ??
          []));
    const firstMissing = missing[0];
    if (firstMissing) {
      questionKey = firstMissing;
      reply = fields[firstMissing].question;
    } else if (possible) {
      const scheme = schemes.find((item) => item.id === possible.id)!;
      reply = `${scheme.name} की बताई गई शर्तें मेल खाती हैं। इसकी तैयारी सूची सुनने के लिए ${possible.id === "pension" ? "पेंशन" : "पीएम किसान"} कहें। अंतिम स्वीकृति सरकारी सत्यापन पर निर्भर है।`;
    } else {
      reply =
        "आपकी बताई जानकारी से इन दो योजनाओं की कुछ शर्तें पूरी नहीं हो रही हैं। कारण स्क्रीन पर हैं। जानकारी गलत हो तो बोलकर सुधारें। अन्य योजनाओं के लिए आधिकारिक कार्यालय से पूछें।";
    }
  }
  if (intent === "unknown" && questionKey)
    reply = `${fields[questionKey].label} की जानकारी अभी अनिश्चित है। इस शर्त की पुष्टि सरकारी रिकॉर्ड या स्थानीय कार्यालय से करें। जानकारी मिलने पर मुझे बताएँ। योजना समझने के लिए समझाओ कहें।`;
  return {
    profile,
    assessments,
    selected,
    checklistIndex,
    questionKey,
    reply,
    ready,
    confirmationPending: false,
  };
}

export type ConversationResult = ReturnType<typeof buildTurn> & {
  transcript: string;
};

export type TurnSession = {
  profile: Profile;
  selected: SchemeId | null;
  checklistIndex: number;
  questionKey: ProfileKey | null;
  confirmationPending: boolean;
  lastReply: string;
};
export type Extraction = {
  transcript: string;
  patch: ProfilePatch;
  intent: Intent;
  scheme: SchemeId | null;
};

export function respondToExtraction(
  session: TurnSession,
  extracted: Extraction,
): ConversationResult {
  const profile = mergeProfile(session.profile, extracted.patch);
  let selected = extracted.scheme ?? session.selected;
  let index =
    extracted.scheme && extracted.scheme !== session.selected
      ? 0
      : session.checklistIndex;
  if (extracted.intent === "next" && selected) index = Math.min(index + 1, 3);
  const previousMatch = assessSchemes(session.profile).find(
    (item) => item.id === session.selected,
  );
  const currentMatch = assessSchemes(profile).find(
    (item) => item.id === session.selected,
  );
  const invalidated =
    previousMatch?.status === "potential" &&
    currentMatch?.status !== "potential";
  if (invalidated) {
    selected = null;
    index = 0;
  }
  const result = buildTurn(profile, extracted.intent, selected, index);
  const changed = (Object.keys(extracted.patch) as ProfileKey[]).filter(
    (key) => profile[key] !== session.profile[key],
  );

  if (changed.length) {
    const details = changed
      .map(
        (key) =>
          `${fields[key].label} — ${profile[key] === undefined ? "अभी पता नहीं" : displayValue(profile[key]!)}`,
      )
      .join("। ");
    const changeNotice = invalidated
      ? `${schemes.find((item) => item.id === session.selected)!.name} का पिछला मेल बदल गया है। ${currentMatch?.reasons[0] || "एक ज़रूरी जानकारी अब अनिश्चित है।"}`
      : "";
    result.reply = `मैंने यह सुना। ${details}। ${changeNotice} क्या यह सही है? हाँ कहें या बोलकर सुधारें।`;
    result.confirmationPending = true;
    result.questionKey = null;
    result.ready = false;
  } else if (extracted.intent === "repeat" && session.lastReply) {
    result.reply = session.lastReply;
    result.questionKey = session.questionKey;
    result.confirmationPending = session.confirmationPending;
    result.ready = result.ready && !session.confirmationPending;
  } else if (session.confirmationPending && extracted.intent !== "confirm") {
    result.reply = "कौन सी जानकारी सुधारनी है? पूरी बात बोलें, या सही है तो हाँ कहें।";
    result.confirmationPending = true;
    result.questionKey = null;
    result.ready = false;
  } else if (extracted.intent === "explain") {
    const scheme = schemes.find((item) => item.id === selected);
    result.reply =
      session.questionKey === "bpl"
        ? "BPL का मतलब सरकारी गरीबी रेखा से नीचे की सूची है। केवल कम आय होना इस सूची में नाम होने का प्रमाण नहीं है। क्या आपके परिवार का नाम उस सूची में है? पता नहीं हो तो कहें पता नहीं।"
        : scheme
          ? `${scheme.description} ${scheme.note} ${result.questionKey ? fields[result.questionKey].question : scheme.documents[result.checklistIndex]}`
          : `आप अपनी जानकारी बोलें। मैं दो योजनाओं की शर्तें और तैयारी समझाऊँगा। ${result.reply}`;
  }
  return { ...result, transcript: extracted.transcript };
}
