// Electron utility process hosting Parakeet TDT 0.6B v3 (INT8) + Silero VAD.
// Runs completely on the local machine; audio never leaves this process tree.
//
// Protocol with speechSidecarManager.js:
//   main -> worker: {type:'init', modelDir, vadModel, threads}
//                   {type:'start'} {type:'audio', pcm: Uint8Array PCM16 mono 16k}
//                   {type:'stop', requestId} {type:'shutdown'}
//   worker -> main: {type:'ready', loadMs} {type:'init-error', error}
//                   {type:'final', text} {type:'partial', text}
//                   {type:'status', message} {type:'metrics', ...}
//                   {type:'stopped', requestId}

const port = process.parentPort;
if (!port) {
    console.error('parakeetWorker must run inside Electron utilityProcess');
    process.exit(1);
}

const SAMPLE_RATE = 16000;
const VAD_WINDOW = 512;
const VAD_THRESHOLD = 0.5;
const MIN_SPEECH_SEC = 0.25;
const MIN_SILENCE_SEC = 0.45;
const MAX_SPEECH_SEC = 12;

let sherpa = null;
let recognizer = null;
let vad = null;
let active = false;
let vadCarry = new Float32Array(0);

function post(message) {
    try { port.postMessage(message); } catch (_) {}
}

function toBuffer(data) {
    if (!data) return Buffer.alloc(0);
    if (Buffer.isBuffer(data)) return data;
    if (data instanceof ArrayBuffer) return Buffer.from(data);
    if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    if (typeof data === 'string') return Buffer.from(data, 'binary');
    return Buffer.from(data);
}

function pcm16ToFloat32(buf) {
    const count = Math.floor(buf.length / 2);
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) out[i] = buf.readInt16LE(i * 2) / 32768;
    return out;
}

function normalizeGain(samples) {
    let peak = 0;
    for (let i = 0; i < samples.length; i++) {
        const v = Math.abs(samples[i]);
        if (v > peak) peak = v;
    }
    if (peak < 0.002) return;
    const gain = Math.min(12, Math.max(1, 0.9 / peak));
    if (gain <= 1.001) return;
    for (let i = 0; i < samples.length; i++) samples[i] *= gain;
}

// Parakeet degrades on very long clips; VAD already caps segments near 12s, but
// this is a safety net for unexpectedly long segments. Cut only at the quietest
// 20 ms frame in a 10-20 second window.
function splitAtSilence(samples) {
    const maxChunk = SAMPLE_RATE * 20;
    if (samples.length <= maxChunk) return [samples];
    const frame = SAMPLE_RATE / 50;
    const minCut = SAMPLE_RATE * 10;
    const chunks = [];
    let start = 0;
    while (samples.length - start > maxChunk) {
        const searchStart = start + minCut;
        const searchEnd = start + maxChunk;
        let bestPos = searchStart;
        let bestEnergy = Infinity;
        for (let pos = searchStart; pos + frame <= searchEnd; pos += frame) {
            let sum = 0;
            for (let i = pos; i < pos + frame; i++) sum += samples[i] * samples[i];
            if (sum < bestEnergy) {
                bestEnergy = sum;
                bestPos = pos + Math.floor(frame / 2);
            }
        }
        if (bestPos <= start) bestPos = start + maxChunk;
        chunks.push(samples.subarray(start, bestPos));
        start = bestPos;
    }
    if (start < samples.length) chunks.push(samples.subarray(start));
    return chunks.filter((chunk) => chunk.length > 0);
}

function decodeSegment(samples, startSample) {
    if (!recognizer || !samples || samples.length < SAMPLE_RATE * 0.2) return;
    const copy = new Float32Array(samples.length);
    copy.set(samples);
    normalizeGain(copy);
    const chunks = splitAtSilence(copy);
    for (const chunk of chunks) {
        const started = Date.now();
        let text = '';
        try {
            const stream = recognizer.createStream();
            stream.acceptWaveform({ samples: chunk, sampleRate: SAMPLE_RATE });
            recognizer.decode(stream);
            const result = recognizer.getResult(stream);
            text = String(result && result.text ? result.text : '').trim();
        } catch (err) {
            post({ type: 'status', message: `warn: decode failed: ${err && err.message ? err.message : err}` });
            continue;
        }
        const decodeMs = Date.now() - started;
        const audioMs = Math.round((chunk.length / SAMPLE_RATE) * 1000);
        post({
            type: 'metrics',
            audioMs,
            decodeMs,
            startSample,
            segments: chunks.length,
        });
        if (text) post({ type: 'final', text });
    }
}

function drainVadSegments() {
    while (vad && !vad.isEmpty()) {
        const segment = vad.front(false);
        vad.pop();
        const samples = segment && segment.samples ? segment.samples : null;
        if (samples && samples.length) decodeSegment(samples, segment.start || 0);
    }
}

function feedAudio(floatSamples) {
    if (!active || !vad || !floatSamples || !floatSamples.length) return;
    const combined = new Float32Array(vadCarry.length + floatSamples.length);
    combined.set(vadCarry);
    combined.set(floatSamples, vadCarry.length);
    let offset = 0;
    while (offset + VAD_WINDOW <= combined.length) {
        vad.acceptWaveform(combined.subarray(offset, offset + VAD_WINDOW));
        offset += VAD_WINDOW;
        drainVadSegments();
    }
    vadCarry = offset < combined.length ? combined.slice(offset) : new Float32Array(0);
}

function resetSession() {
    active = false;
    vadCarry = new Float32Array(0);
    if (vad) {
        try { vad.reset(); } catch (_) {}
    }
}

function startSession() {
    resetSession();
    active = true;
    post({ type: 'status', message: 'parakeet-listening' });
}

function stopSession(requestId) {
    if (active && vad) {
        try { vad.flush(); } catch (_) {}
        drainVadSegments();
    }
    resetSession();
    post({ type: 'stopped', requestId });
}

function init(message) {
    const started = Date.now();
    post({ type: 'status', message: 'loading-parakeet-model' });
    sherpa = require('sherpa-onnx-node');
    const modelDir = message.modelDir;
    const threads = Math.max(1, Math.min(8, Number(message.threads) || 3));
    recognizer = new sherpa.OfflineRecognizer({
        featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
        modelConfig: {
            transducer: {
                encoder: require('path').join(modelDir, 'encoder.int8.onnx'),
                decoder: require('path').join(modelDir, 'decoder.int8.onnx'),
                joiner: require('path').join(modelDir, 'joiner.int8.onnx'),
            },
            tokens: require('path').join(modelDir, 'tokens.txt'),
            numThreads: threads,
            provider: 'cpu',
            debug: false,
            modelType: 'nemo_transducer',
        },
    });
    vad = new sherpa.Vad({
        sileroVad: {
            model: message.vadModel,
            threshold: VAD_THRESHOLD,
            minSpeechDuration: MIN_SPEECH_SEC,
            minSilenceDuration: MIN_SILENCE_SEC,
            maxSpeechDuration: MAX_SPEECH_SEC,
            windowSize: VAD_WINDOW,
        },
        sampleRate: SAMPLE_RATE,
        numThreads: 1,
        provider: 'cpu',
        debug: false,
    }, 60);
    post({ type: 'ready', loadMs: Date.now() - started, threads });
}

process.on('uncaughtException', (err) => {
    try {
        post({ type: 'status', message: `error: uncaught: ${err && err.message ? err.message : err}` });
    } catch (_) {}
    process.exit(1);
});
process.on('unhandledRejection', (err) => {
    try {
        post({ type: 'status', message: `error: unhandled: ${err && err.message ? err.message : err}` });
    } catch (_) {}
});

port.on('message', (event) => {
    const message = event && event.data ? event.data : event;
    if (!message || typeof message !== 'object') return;
    switch (message.type) {
        case 'init':
            try {
                init(message);
            } catch (err) {
                post({ type: 'init-error', error: err && err.message ? err.message : String(err) });
            }
            break;
        case 'start':
            startSession();
            break;
        case 'audio':
            try {
                if (active) feedAudio(pcm16ToFloat32(toBuffer(message.pcm)));
            } catch (err) {
                post({ type: 'status', message: `warn: audio failed: ${err && err.message ? err.message : err}` });
            }
            break;
        case 'stop':
            stopSession(message.requestId);
            break;
        case 'ping':
            post({ type: 'pong', id: message.id });
            break;
        case 'shutdown':
            resetSession();
            post({ type: 'bye' });
            setTimeout(() => process.exit(0), 30);
            break;
        default:
            break;
    }
});
