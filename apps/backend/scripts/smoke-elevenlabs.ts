const baseUrl = process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io/v1';
const apiKey = process.env.ELEVENLABS_API_KEY || '';

if (!apiKey) {
  console.error('ELEVENLABS_API_KEY missing');
  process.exit(1);
}

async function main() {
  const voicesRes = await fetch(`${baseUrl}/voices`, {
    headers: { 'xi-api-key': apiKey },
  });

  if (!voicesRes.ok) {
    const text = await voicesRes.text();
    throw new Error(`voices failed: ${voicesRes.status} ${voicesRes.statusText} ${text}`);
  }

  const voicesJson = await voicesRes.json();
  const voices = Array.isArray(voicesJson?.voices) ? voicesJson.voices : [];
  if (!voices.length) {
    throw new Error('voices list empty');
  }

  const first = voices[0];
  const voiceId = first.voice_id || first.voiceId;
  if (!voiceId) {
    throw new Error('voice id missing');
  }

  const ttsRes = await fetch(`${baseUrl}/text-to-speech/${voiceId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
      'xi-api-key': apiKey,
    },
    body: JSON.stringify({
      text: 'Merhaba, bu bir ElevenLabs smoke testidir.',
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.4,
        similarity_boost: 0.75,
      },
    }),
  });

  if (!ttsRes.ok) {
    const text = await ttsRes.text();
    throw new Error(`tts failed: ${ttsRes.status} ${ttsRes.statusText} ${text}`);
  }

  const audio = await ttsRes.arrayBuffer();
  const byteLength = audio.byteLength || 0;
  if (byteLength < 1000) {
    throw new Error(`tts audio too small: ${byteLength} bytes`);
  }

  console.log('ElevenLabs OK');
  console.log('voices:', voices.length);
  console.log('sample voice:', { id: voiceId, name: first.name || first.voice_name || 'unknown' });
  console.log('audio bytes:', byteLength);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
