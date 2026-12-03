/* EwidChat Live Talk: real-time speech-to-speech over WebRTC.
   The standard OpenAI API key stays on the server; the browser receives only a short-lived client secret. */
export function createLiveTalk({ getHeaders, onStatus = () => {} }) {
  let pc = null, mic = null, channel = null, audio = null, starting = false, generation = 0;
  const status = message => onStatus(message || '');

  function cleanup() {
    if (channel) { try { channel.close(); } catch {} channel = null; }
    if (pc) { try { pc.close(); } catch {} pc = null; }
    if (mic) { for (const track of mic.getTracks()) track.stop(); mic = null; }
    if (audio) { audio.pause(); audio.srcObject = null; audio.remove(); audio = null; }
    starting = false;
  }

  async function start(language = 'en-US') {
    if (pc || starting) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      status('Live Talk needs microphone access on HTTPS or localhost, in a supported browser.');
      return;
    }
    starting = true;
    const run = ++generation;
    status('Requesting microphone access…');
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (run !== generation) { for (const track of mic.getTracks()) track.stop(); mic = null; return; }
      const tokenResponse = await fetch('api/live/session', {
        method: 'POST', headers: getHeaders(), body: JSON.stringify({ language })
      });
      const tokenData = await tokenResponse.json().catch(() => ({}));
      if (run !== generation) return;
      if (!tokenResponse.ok || !tokenData.value) {
        const messages = {
          live_unavailable: 'Live Talk needs an OpenAI API key in the server .env file.',
          live_key: 'The OpenAI API key for Live Talk was rejected. Check OPENAI_API_KEY.',
          live_provider: 'Could not start the live voice service. Check the OpenAI API and try again.',
          rate_limited: 'Too many Live Talk starts. Wait a minute and try again.',
          password: 'Your session expired. Unlock EwidChat again.',
          locked: 'Too many password attempts. Try again later.'
        };
        throw new Error(messages[tokenData.code] || 'Could not create a secure Live Talk session.');
      }

      pc = new RTCPeerConnection();
      audio = document.createElement('audio');
      audio.autoplay = true;
      audio.playsInline = true;
      audio.hidden = true;
      document.body.append(audio);
      pc.ontrack = event => {
        if (audio) {
          audio.srcObject = event.streams[0];
          audio.play().catch(() => status('Live Talk is connected. Tap the page once to enable audio playback.'));
        }
      };
      mic.getTracks().forEach(track => pc.addTrack(track, mic));
      channel = pc.createDataChannel('oai-events');
      channel.onopen = () => status('Live Talk is on. Speak naturally; you can interrupt the assistant.');
      channel.onmessage = event => {
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type === 'input_audio_buffer.speech_started') status('Listening…');
        else if (message.type === 'response.created') status('Thinking…');
        else if (message.type === 'response.audio.delta') status('Speaking…');
        else if (message.type === 'response.done') status('Listening…');
        else if (message.type === 'error') status('Live Talk reported an error. You can end the session and try again.');
      };
      pc.onconnectionstatechange = () => {
        if (!pc) return;
        if (pc.connectionState === 'failed') {
          generation++;
          status('Live connection failed. Check your internet and try again.');
          cleanup();
        } else if (pc.connectionState === 'connected') status('Live Talk is on. Speak naturally.');
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const answer = await fetch('https://api.openai.com/v1/realtime/calls', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + tokenData.value, 'content-type': 'application/sdp' },
        body: pc.localDescription.sdp
      });
      if (run !== generation) return;
      if (!answer.ok) throw new Error('OpenAI could not establish the live audio connection (' + answer.status + ').');
      await pc.setRemoteDescription({ type: 'answer', sdp: await answer.text() });
      starting = false;
      status('Connecting Live Talk…');
    } catch (error) {
      if (run !== generation) return;
      cleanup();
      status(error && error.message ? error.message : 'Live Talk could not start. Check microphone permission and try again.');
    }
  }

  function stop() {
    generation++;
    if (!pc && !starting) { status(''); return; }
    cleanup();
    status('Live Talk ended.');
  }

  return { start, stop, get active() { return !!pc || starting; } };
}
