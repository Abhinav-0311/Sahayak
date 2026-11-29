import type { Extraction, TurnSession } from "./conversation.ts";
import { fields } from "./schemes.ts";
import type { ProfilePatch } from "./schemes.ts";

const hindiNumbers =
  "शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्नासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे सौ".split(
    " ",
  );
const ones = "zero one two three four five six seven eight nine".split(" ");
const teens = "ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const numbers = new Map(hindiNumbers.map((word, value) => [word.normalize(), value]));
for (const [index, word] of [...ones, ...teens].entries()) numbers.set(word, index);
for (const [index, ten] of tens.entries()) {
  for (const [unit, one] of ones.entries()) {
    numbers.set(unit ? `${ten} ${one}` : ten, (index + 2) * 10 + unit);
  }
}
for (const [word, value] of Object.entries({
  saath: 60, saathh: 60, sath: 60, iksath: 61, basath: 62, baasath: 62,
  baasatth: 62, tirsath: 63, unsath: 59, उनसठ: 59, उन्सठ: 59, बासट: 62,
  उनसट: 59, बासध: 62, पांच: 5, छः: 6,
})) numbers.set(word.normalize(), value);

const yes = /^(?:हाँ|हां|हा|जी|सही है|सही|yes|haan|han|ha|ji|sahi hai|correct|जी हाँ|जी हां|हाँ सही है|हां सही है|yes correct|बिल्कुल सही|जी सही है)$/u;
const no = /^(?:नहीं|नही|जी नहीं|ना|गलत|no|nahi|nahin|nah|गलत है)$/u;
const unknown = /पता नह[ीं]+|मालूम नह[ीं]+|नह[ीं]+ पता|pata (?:nahi|nahin)|not sure|don.t know/u;
const denied = /(?:^| )(?:नहीं|नही|नहिं|nahi|nahin|not|no)(?: |$)/u;
const pension = /पेंशन|पेन्शन|पैंशन|वृद्धावस्था|बु[ढ़ढ]़?ापा|\bpension\b|दूसरी वाली|dusri wali/u;
const pmKisan = /(?:पी\s*एम|प्रधानमंत्री|\bpm)\s*(?:किसान|kisan)|पहली वाली|pehli wali/u;
const state = /(?:मध्य|मद्द्य)\s*प्रदेश|मध(?:्य)?प्रदेश|एम\s*पी|\bm\s*p\b|\bmadhya\s*pradesh\b/u;
const ageContext = /उम्र|उमर|आयु|साल|वर्ष|\b(?:age|years?|saal|umar|umr)\b/u;

function extractAge(words: string[]): number | undefined {
  let age: number | undefined;
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index];
    const pair = numbers.get(`${word} ${words[index + 1]}`);
    if (pair !== undefined) {
      if (!denied.test(words[index + 2] ?? "")) age = pair;
      index += 1;
    } else {
      const number = /^\d{1,3}$/u.test(word) ? Number(word) : numbers.get(word);
      if (number !== undefined && number <= 120 &&
          !denied.test(words[index + 1] ?? "")) age = number;
    }
  }
  return age;
}

export function extractLocally(session: TurnSession, transcript: string): Extraction {
  const text = transcript.toLowerCase().normalize()
    .replace(/[०-९]/gu, (digit) => String(digit.charCodeAt(0) - 0x966))
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
  const patch: ProfilePatch = {};
  const result: Extraction = { transcript, patch, intent: "unknown", scheme: null };
  if (!text) return result;
  if (/^(?:(?:दुबारा|दोबारा|फिर से)(?: बोलिए| बताइए)?|repeat(?: that)?|dobara)$/u.test(text))
    return { ...result, intent: "repeat" };
  if (/^(?:(?:अगला|आगे)(?: सुनाओ| बताओ| दस्तावेज़| दस्तावेज)?|next(?: document)?|agla)$/u.test(text))
    return { ...result, intent: "next" };
  if (/समझा[ओइए]+|समझाइए|samjhao|explain|मतलब क्या/u.test(text))
    return { ...result, intent: "explain" };
  if (session.confirmationPending && yes.test(text))
    return { ...result, intent: "confirm" };
  if (session.confirmationPending && no.test(text))
    return { ...result, intent: "correct" };

  const question = session.questionKey;
  if (question && unknown.test(text) && !ageContext.test(text)) {
    patch[question] = null;
    return result;
  }
  const bplPattern = /बी\s*पी\s*एल|भी\s*पील|\bb\s*p\s*l\b|गरीबी रेखा/u;
  const bplClause = transcript.split(/[।,.!?]/u).find((clause) => bplPattern.test(clause.toLowerCase()));
  if (bplClause && unknown.test(bplClause.toLowerCase())) patch.bpl = null;
  else if (bplClause && !/\?|क्या|चाहिए|जरूरी|ज़रूरी|should/u.test(transcript) &&
      /(?:^| )(?:है|हैं|हू[ँं]|हूँ|हूं|नहीं|नही|haan|nahi|yes|no)(?: |$)|\b(?:we are|we.re|my family is|on the list)\b/u.test(bplClause.trim().toLowerCase())) {
    patch.bpl = !denied.test(bplClause.trim().toLowerCase());
  }

  const stateMatch = state.exec(text);
  if (stateMatch && !/\?|कौन|which/u.test(transcript)) {
    const afterState = text.slice(stateMatch.index + stateMatch[0].length).trim();
    if (!/^(?:(?:से|में|se|mein) )?(?:नहीं|नही|nahi|nahin|not)(?: |$)/u.test(afterState))
      patch.state = "Madhya Pradesh";
  }
  // A bare yes/no answers only the field Sahayak actually asked about.
  if (question && fields[question].kind === "boolean") {
    if (yes.test(text)) Object.assign(patch, { [question]: true });
    else if (no.test(text)) Object.assign(patch, { [question]: false });
  }
  if ((question === "age" || ageContext.test(text)) &&
      !/\?|कितन[ेी]|how old/u.test(transcript)) {
    // Do not pick up unrelated numbers from subsequent statements.
    const ageClause = text.split(/(?:^| )(?:मुझे|हमारे|मेरे परिवार|बी\s*पी\s*एल|bpl)(?: |$)/u)[0];
    patch.age = extractAge(ageClause.split(" "));
    if (patch.age === undefined) delete patch.age;
  }
  if (/सीहोर|\bsehore\b/u.test(text)) patch.district = "Sehore";
  if (pension.test(text) && (!question || question === "state" || question === "age" ||
      /वृद्धावस्था|जानकारी|योजना|old age/u.test(text))) result.scheme = "pension";
  else if (pmKisan.test(text)) result.scheme = "pm-kisan";
  if (result.scheme) result.intent = "select";
  else if (Object.keys(patch).length) result.intent = "discover";
  return result;
}
