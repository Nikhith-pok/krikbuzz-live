export function isVoiceSupported() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  );
}

export function startVoiceCapture({ onResult, onError, onEnd }) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    onError?.('Voice input is not supported in this browser.');
    return null;
  }

  const recognition = new SpeechRec();
  recognition.lang = 'en-IN';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript?.trim();
    if (transcript) onResult?.(transcript);
  };
  recognition.onerror = (event) => {
    onError?.(
      event.error === 'not-allowed'
        ? 'Microphone permission denied.'
        : 'Could not capture voice. Try again.'
    );
  };
  recognition.onend = () => {
    onEnd?.();
  };

  recognition.start();
  return recognition;
}
