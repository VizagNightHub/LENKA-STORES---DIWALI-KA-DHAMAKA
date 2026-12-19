// GANI Voice Engine — Real ElevenLabs Human Male Voice + Browser Fallback + Mic Input

let currentAudio: HTMLAudioElement | null = null;
let currentAudioUrl: string | null = null;

function stopCurrentAudio(): void {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  if (currentAudioUrl) {
    try {
      URL.revokeObjectURL(currentAudioUrl);
    } catch {
      // ignore
    }
    currentAudioUrl = null;
  }
}

const PREFERRED_MALE_VOICE_KEYWORDS = [
  "prabhat",
  "mohan",
  "rishi",
  "ravi",
  "google uk english male",
  "david",
  "mark",
  "daniel",
  "alex",
  "male",
];

function speakWithBrowserFallback(
  text: string,
  lang: "en-IN" | "te-IN",
  onEnd?: () => void
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.98;
    utterance.pitch = 0.9;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    let chosen: SpeechSynthesisVoice | null = null;
    for (let k = 0; k < PREFERRED_MALE_VOICE_KEYWORDS.length; k++) {
      const kw = PREFERRED_MALE_VOICE_KEYWORDS[k];
      const match = voices.find((v) => v.name.toLowerCase().includes(kw));
      if (match) {
        chosen = match;
        break;
      }
    }
    if (!chosen) {
      chosen =
        voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
        voices[0] ||
        null;
    }
    if (chosen) utterance.voice = chosen;

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
  } catch {
    onEnd?.();
  }
}

export function speakAsGani(
  text: string,
  options?: { lang?: "en-IN" | "te-IN"; onEnd?: () => void }
): void {
  if (typeof window === "undefined") {
    options?.onEnd?.();
    return;
  }

  stopGaniVoice();

  const cleanText = text
    .replace(/\[\[[^\]]+\]\]/g, "")
    .replace(/[*_#`]/g, "")
    .trim();

  if (!cleanText) {
    options?.onEnd?.();
    return;
  }

  const lang = options?.lang || "en-IN";

  // Try real ElevenLabs human voice first!
  fetch("/api/gani/speak", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: cleanText }),
  })
    .then((res) => {
      if (!res.ok) throw new Error("Fallback to browser TTS");
      return res.blob();
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      currentAudioUrl = url;
      const audio = new Audio(url);
      currentAudio = audio;
      audio.onended = () => {
        stopCurrentAudio();
        options?.onEnd?.();
      };
      audio.onerror = () => {
        stopCurrentAudio();
        speakWithBrowserFallback(cleanText, lang, options?.onEnd);
      };
      audio.play().catch(() => {
        stopCurrentAudio();
        speakWithBrowserFallback(cleanText, lang, options?.onEnd);
      });
    })
    .catch(() => {
      speakWithBrowserFallback(cleanText, lang, options?.onEnd);
    });
}

export function stopGaniVoice(): void {
  stopCurrentAudio();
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
