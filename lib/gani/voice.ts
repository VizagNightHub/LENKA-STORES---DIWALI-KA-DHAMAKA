// GANI Voice Engine — Adult Male Executive Tone + Speech-to-Text (en-IN / te-IN)

const PREFERRED_MALE_VOICE_KEYWORDS = [
  "prabhat", // Microsoft Edge Indian English Adult Male (Neural)
  "mohan", // Microsoft Edge Telugu Adult Male (Neural)
  "rishi", // macOS Indian English Male
  "ravi", // Windows Indian English Male
  "google uk english male",
  "david",
  "mark",
  "daniel",
  "alex",
  "male",
];

function pickBestMaleVoice(
  voices: SpeechSynthesisVoice[],
  langPref: "en-IN" | "te-IN"
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const targetPrefix = langPref === "te-IN" ? "te" : "en-in";

  // 1. Exact preferred male neural/local voice
  for (let k = 0; k < PREFERRED_MALE_VOICE_KEYWORDS.length; k++) {
    const kw = PREFERRED_MALE_VOICE_KEYWORDS[k];
    const match = voices.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }

  // 2. Same language fallback
  const langMatch = voices.find((v) =>
    v.lang.toLowerCase().startsWith(targetPrefix)
  );
  if (langMatch) return langMatch;

  // 3. Any Indian / English fallback
  const enMatch = voices.find((v) => v.lang.toLowerCase().startsWith("en"));
  return enMatch || voices[0];
}

export function speakAsGani(
  text: string,
  options?: { lang?: "en-IN" | "te-IN"; onEnd?: () => void }
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    options?.onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();

    const cleanText = text
      .replace(/\[\[[^\]]+\]\]/g, "")
      .replace(/[*_#`]/g, "")
      .trim();

    if (!cleanText) {
      options?.onEnd?.();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    const lang = options?.lang || "en-IN";
    utterance.lang = lang;
    // Adult male executive tuning
    utterance.rate = 0.98;
    utterance.pitch = 0.9;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    const chosen = pickBestMaleVoice(voices, lang);
    if (chosen) utterance.voice = chosen;

    utterance.onend = () => options?.onEnd?.();
    utterance.onerror = () => options?.onEnd?.();

    window.speechSynthesis.speak(utterance);
  } catch {
    options?.onEnd?.();
  }
}

export function stopGaniVoice(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

interface SpeechRecognitionResultLike {
  transcript: string;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<SpeechRecognitionResultLike>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as unknown as Record<string, unknown>;
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export function startListeningOnce(options: {
  lang?: "en-IN" | "te-IN";
  onResult: (transcript: string) => void;
  onError?: () => void;
  onEnd?: () => void;
}): (() => void) | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as Record<string, unknown>;
  const SpeechCtor = (win.SpeechRecognition ||
    win.webkitSpeechRecognition) as (new () => SpeechRecognitionLike) | undefined;

  if (!SpeechCtor) {
    options.onError?.();
    return null;
  }

  try {
    const recognition = new SpeechCtor();
    recognition.lang = options.lang || "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      const first = event.results?.[0]?.[0]?.transcript || "";
      if (first.trim()) options.onResult(first.trim());
    };
    recognition.onerror = () => options.onError?.();
    recognition.onend = () => options.onEnd?.();
    recognition.start();

    return () => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    };
  } catch {
    options.onError?.();
    return null;
  }
}
