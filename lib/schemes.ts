export const fields = {
  state: { label: "राज्य", question: "आप किस राज्य में रहते हैं?", kind: "text" },
  age: { label: "उम्र", question: "आपकी उम्र कितने साल है?", kind: "number" },
  district: { label: "ज़िला", question: "आप किस ज़िले में रहते हैं?", kind: "text" },
  bpl: {
    label: "BPL परिवार",
    question:
      "क्या आपके परिवार का नाम सरकारी BPL यानी गरीबी रेखा से नीचे की सूची में है? पता नहीं हो तो कह सकते हैं।",
    kind: "boolean",
  },
  farmer: {
    label: "खेती करते हैं",
    question: "क्या आप खेती करते हैं?",
    kind: "boolean",
  },
  ownsLand: {
    label: "खेती की ज़मीन",
    question:
      "पीएम-किसान में परिवार से मतलब पति, पत्नी और नाबालिग बच्चों से है। क्या इस परिवार के नाम खेती योग्य ज़मीन सरकारी भू-अभिलेख में दर्ज है?",
    kind: "boolean",
  },
  landDateEligible: {
    label: "ज़मीन की तारीख",
    question:
      "क्या यह ज़मीन 1 फ़रवरी 2019 को या उससे पहले परिवार के नाम थी, या उसके बाद किसी की मृत्यु होने पर विरासत में मिली? उसके बाद खरीदकर मिली हो या पता नहीं हो तो बताइए।",
    kind: "boolean",
  },
  institutionalLand: {
    label: "संस्था की ज़मीन",
    question: "क्या ज़मीन किसी संस्था या संगठन के नाम है?",
    kind: "boolean",
  },
  governmentExcluded: {
    label: "सरकारी नौकरी की शर्त",
    question:
      "क्या परिवार में कोई सरकारी मंत्रालय, विभाग, क्षेत्रीय या संलग्न कार्यालय, सरकारी उपक्रम या स्वायत्त सरकारी संस्था का वर्तमान या रिटायर्ड कर्मचारी है, या स्थानीय निकाय का नियमित कर्मचारी है? MTS, चतुर्थ श्रेणी और Group D कर्मचारी इस रोक से बाहर हैं।",
    kind: "boolean",
  },
  pensionExcluded: {
    label: "पेंशन की शर्त",
    question:
      "क्या परिवार में किसी को रिटायरमेंट के बाद दस हज़ार रुपये या अधिक मासिक पेंशन मिलती है? रिटायर्ड MTS, चतुर्थ श्रेणी और Group D कर्मचारी इस रोक से बाहर हैं।",
    kind: "boolean",
  },
  taxPayer: {
    label: "आयकर",
    question: "क्या परिवार में किसी ने पिछले आकलन वर्ष में आयकर चुकाया है?",
    kind: "boolean",
  },
  publicOffice: {
    label: "सार्वजनिक पद की शर्त",
    question:
      "क्या परिवार में कोई वर्तमान या पूर्व संवैधानिक पदाधिकारी, मंत्री, सांसद, विधायक, विधान परिषद सदस्य, नगर निगम महापौर या ज़िला पंचायत अध्यक्ष है?",
    kind: "boolean",
  },
  professional: {
    label: "पेशेवर की शर्त",
    question:
      "क्या परिवार में कोई पंजीकृत डॉक्टर, इंजीनियर, वकील, चार्टर्ड अकाउंटेंट या आर्किटेक्ट अपना पेशा करता है?",
    kind: "boolean",
  },
} as const;

export type ProfileKey = keyof typeof fields;
export type Profile = {
  state?: string;
  age?: number;
  district?: string;
  bpl?: boolean;
  farmer?: boolean;
  ownsLand?: boolean;
  landDateEligible?: boolean;
  institutionalLand?: boolean;
  governmentExcluded?: boolean;
  pensionExcluded?: boolean;
  taxPayer?: boolean;
  publicOffice?: boolean;
  professional?: boolean;
};
export type ProfilePatch = { [K in keyof Profile]?: Profile[K] | null };
export type SchemeId = "pm-kisan" | "pension";
type Condition = {
  key: ProfileKey;
  expected: boolean | number;
  reason: string;
};
export type Scheme = {
  id: SchemeId;
  name: string;
  english: string;
  category: string;
  benefit: string;
  description: string;
  conditions: Condition[];
  documents: string[];
  application: string;
  source: string;
  checkedOn: string;
  note: string;
};

export const schemes: Scheme[] = [
  {
    id: "pm-kisan",
    name: "पीएम-किसान सम्मान निधि",
    english: "PM-KISAN",
    category: "किसान सहायता",
    benefit: "₹6,000 / वर्ष",
    description:
      "खेती योग्य ज़मीन वाले किसान परिवारों के लिए सहायता। लागू अपात्रता शर्तों की जाँच ज़रूरी है।",
    conditions: [
      {
        key: "ownsLand",
        expected: true,
        reason: "परिवार के नाम खेती योग्य ज़मीन दर्ज होना आवश्यक है।",
      },
      {
        key: "landDateEligible",
        expected: true,
        reason: "ज़मीन की तारीख और विरासत की शर्त की आधिकारिक जाँच आवश्यक है।",
      },
      {
        key: "institutionalLand",
        expected: false,
        reason: "संस्थागत भू-स्वामी इस योजना से बाहर हैं।",
      },
      {
        key: "governmentExcluded",
        expected: false,
        reason: "बताई गई सरकारी नौकरी की अपात्रता शर्त लागू होती है।",
      },
      {
        key: "pensionExcluded",
        expected: false,
        reason: "बताई गई रिटायरमेंट पेंशन की अपात्रता शर्त लागू होती है।",
      },
      {
        key: "taxPayer",
        expected: false,
        reason:
          "पिछले आकलन वर्ष में आयकर चुकाने वाले परिवार की अपात्रता शर्त लागू होती है।",
      },
      {
        key: "publicOffice",
        expected: false,
        reason: "बताए गए सार्वजनिक पद की अपात्रता शर्त लागू होती है।",
      },
      {
        key: "professional",
        expected: false,
        reason: "बताए गए पंजीकृत पेशेवर की अपात्रता शर्त लागू होती है।",
      },
    ],
    documents: [
      "आधार पहचान और उससे जुड़ा मोबाइल तैयार रखें। यहाँ नंबर दर्ज न करें।",
      "परिवार के नाम के भू-अभिलेख और ज़मीन मिलने की तारीख या विरासत का प्रमाण तैयार रखें।",
      "बैंक खाते की जानकारी और IFSC साथ रखें। यहाँ खाता नंबर दर्ज न करें।",
      "आधिकारिक पोर्टल पर e-KYC और भू-अभिलेख सत्यापन की प्रक्रिया जाँचें।",
    ],
    application: "https://pmkisan.gov.in/",
    source:
      "https://www.pmkisan.gov.in/Documents/Revised%20Operational%20Guidelines%20-%20PM-Kisan%20Scheme.pdf",
    checkedOn: "2026-11-27",
    note: "परिवार से आशय पति, पत्नी और नाबालिग बच्चों से है। अंतिम सत्यापन राज्य और आधिकारिक पोर्टल करते हैं।",
  },
  {
    id: "pension",
    name: "इंदिरा गांधी राष्ट्रीय वृद्धावस्था पेंशन",
    english: "Old-age pension · IGNOAPS",
    category: "वृद्धावस्था सहायता",
    benefit: "60 वर्ष से",
    description:
      "60 वर्ष या अधिक आयु और सरकारी BPL सूची में शामिल परिवारों के लिए पेंशन की प्रारंभिक जाँच।",
    conditions: [
      { key: "age", expected: 60, reason: "उम्र कम से कम 60 वर्ष होनी चाहिए।" },
      {
        key: "bpl",
        expected: true,
        reason: "परिवार का सरकारी BPL सूची में शामिल होना आवश्यक है।",
      },
    ],
    documents: [
      "उम्र का प्रमाण, जैसे जन्म प्रमाणपत्र, मतदाता पहचान या मान्य स्कूल प्रमाणपत्र तैयार रखें।",
      "सरकारी BPL सूची में परिवार के शामिल होने का प्रमाण साथ रखें।",
      "स्थानीय कार्यालय से फोटो, पहचान, समग्र आईडी और भुगतान खाते की मौजूदा आवश्यकताएँ पूछें।",
      "ग्राम पंचायत या नगर निकाय कार्यालय में वर्तमान आवेदन प्रक्रिया और पेंशन राशि की पुष्टि करें।",
    ],
    application: "https://socialsecurity.mp.gov.in/Home.aspx",
    source: "https://nsap.nic.in/Guidelines/nsap_guidelines_oct2014.pdf",
    checkedOn: "2026-11-27",
    note: "यह राष्ट्रीय आयु और BPL शर्तों की प्रारंभिक जाँच है। मध्य प्रदेश में वर्तमान राशि, स्थानीय दस्तावेज़ और स्वीकृति की पुष्टि कार्यालय से करें।",
  },
];

export type Assessment = {
  id: SchemeId;
  status: "potential" | "unknown" | "unmet" | "outside";
  missing: ProfileKey[];
  reasons: string[];
};

export function assessSchemes(profile: Profile): Assessment[] {
  return schemes.map((scheme) => {
    if (profile.state && profile.state !== "Madhya Pradesh") {
      return {
        id: scheme.id,
        status: "outside",
        missing: [],
        reasons: [
          "इस प्रोटोटाइप में मध्य प्रदेश की प्रक्रिया शामिल है। दूसरे राज्य के लिए स्थानीय जानकारी चाहिए।",
        ],
      };
    }
    const missing: ProfileKey[] = profile.state ? [] : ["state"];
    const reasons: string[] = [];
    for (const condition of scheme.conditions) {
      const value = profile[condition.key];
      if (value === undefined) missing.push(condition.key);
      else if (
        typeof condition.expected === "number"
          ? Number(value) < condition.expected
          : value !== condition.expected
      ) {
        reasons.push(condition.reason);
      }
    }
    return {
      id: scheme.id,
      status: reasons.length
        ? "unmet"
        : missing.length
          ? "unknown"
          : "potential",
      missing,
      reasons,
    };
  });
}

export function displayValue(value: string | number | boolean): string {
  if (typeof value === "boolean") return value ? "हाँ" : "नहीं";
  if (value === "Madhya Pradesh") return "मध्य प्रदेश";
  return String(value);
}
