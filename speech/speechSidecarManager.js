// Local Parakeet speech engine for Liturgia Worship.
//
// The old Python/Vosk WebSocket sidecar required Python, pip installs, a local
// listening port and firewall/UAC repair, and needed a watchdog to revive a
// process that could wedge after long services. This manager keeps the same
// public API used by main.js and the settings UI, but runs sherpa-onnx
// (Parakeet TDT 0.6B v3 INT8 + Silero VAD) inside an Electron utilityProcess.
// There is no Python, no localhost port and no elevation.

const { EventEmitter } = require('events');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const MODEL_ID = 'parakeet-tdt-0.6b-v3-int8';
const MODEL_SIZE = 'parakeet';
const WORKER_RECYCLE_MS = 4 * 60 * 60 * 1000; // recycle a long-lived warm worker
const WORKER_IDLE_BEFORE_RECYCLE_MS = 2 * 60 * 1000;
const WORKER_LOAD_TIMEOUT_MS = 90000;
const STOP_FLUSH_TIMEOUT_MS = 20000;

// Direct file downloads (no archive extraction). Sizes and SHA-256 values were
// verified against the sherpa-onnx Parakeet TDT 0.6B v3 INT8 release.
const MODEL_FILES = [
    {
        name: 'silero_vad.onnx',
        size: 643854,
        sha256: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6',
        url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx',
    },
    {
        name: 'tokens.txt',
        size: 93939,
        sha256: 'd58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d',
        url: 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/main/tokens.txt',
    },
    {
        name: 'decoder.int8.onnx',
        size: 11845274,
        sha256: '0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5',
        url: 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/main/decoder.int8.onnx',
    },
    {
        name: 'joiner.int8.onnx',
        size: 6355277,
        sha256: 'cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98',
        url: 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/main/joiner.int8.onnx',
    },
    {
        name: 'encoder.int8.onnx',
        size: 653312901,
        sha256: '269c3819b33395c9a85b68afa6378d76cb52ccb2f38cb9e657285c23e0a1ebe8',
        url: 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/main/encoder.int8.onnx',
    },
];
const MODEL_TOTAL_BYTES = MODEL_FILES.reduce((sum, file) => sum + file.size, 0);

function normalizeModelSize(value) {
    // There is one Parakeet model. Legacy settings ("small"/"medium"/"large")
    // normalize to it so old settings files keep working.
    return MODEL_SIZE;
}

function getModelDir(userDataDir) {
    return path.join(userDataDir, 'speech', 'models', MODEL_ID);
}

function fileMatchesSpec(filePath, spec) {
    try {
        return fs.statSync(filePath).size === spec.size;
    } catch (_) {
        return false;
    }
}

function modelFilesComplete(modelDir, specs = MODEL_FILES) {
    return specs.every((spec) => fileMatchesSpec(path.join(modelDir, spec.name), spec));
}

function sha256File(filePath) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const stream = fs.createReadStream(filePath);
        stream.on('error', reject);
        stream.on('data', (chunk) => hash.update(chunk));
        stream.on('end', () => resolve(hash.digest('hex')));
    });
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

class SpeechSidecarManager extends EventEmitter {
    constructor(options = {}) {
        super();
        this.host = 'local';
        let rootDir = options.rootDir || path.resolve(__dirname);
        if (rootDir.includes('.asar' + path.sep)) {
            rootDir = rootDir.replace(path.sep + 'app.asar' + path.sep, path.sep + 'app.asar.unpacked' + path.sep);
        }
        this.rootDir = rootDir;
        this.userDataDir = options.userDataDir || path.join(process.env.APPDATA || process.env.LOCALAPPDATA || process.cwd(), 'Liturgia');
        this.modelSize = normalizeModelSize(options.modelSize);
        this.workerPath = path.join(rootDir, 'parakeetWorker.js');

        this.sidecarProcess = null; // Electron UtilityProcess
        this.workerReady = false;
        this.workerStartedAt = 0;
        this.lastAudioAt = 0;
        this.sessionActive = false;
        this._pendingStops = new Map();
        this._stopRequestCounter = 0;
        this._preparing = null;
        this._spawnPromise = null;
        this._restartTimer = null;
        this._downloadAbort = null;
        this._manualStop = false;
        this.appQuitting = false;
        this.isStartingProcess = false;
        this.consecutiveSpawnFailures = 0;
        this.spawnFailureBackoffUntil = 0;
        this.logBuffer = [];
        this.maxLogSize = 200;
        this.state = {
            processRunning: false,
            managedProcess: false,
            portOpen: false,
            modelReady: false,
            downloadProgress: null,
            downloadBytes: 0,
            downloadTotalBytes: 0,
            statusMessage: 'sidecar-not-started',
            lastError: '',
            runtimeCommand: 'native utilityProcess (sherpa-onnx-node)',
            modelSize: MODEL_SIZE,
            modelDownloadDir: getModelDir(this.userDataDir),
            restarting: false,
            lastStartAt: 0,
        };
    }

    getStatus() {
        return {
            ...this.state,
            engine: MODEL_ID,
            modelSize: MODEL_SIZE,
            modelDownloadDir: getModelDir(this.userDataDir),
            sidecarWsUrl: 'local://parakeet',
            diagnosticLog: this.logBuffer.join('\n'),
        };
    }

    addLog(message) {
        const timestamp = new Date().toLocaleTimeString();
        const entry = `[${timestamp}] ${message}`;
        this.logBuffer.push(entry);
        if (this.logBuffer.length > this.maxLogSize) this.logBuffer.shift();
        console.log(`[speech-engine] ${message}`);
    }

    updateState(patch) {
        this.state = { ...this.state, ...patch };
        if (!this.state.modelDownloadDir) this.state.modelDownloadDir = getModelDir(this.userDataDir);
        this.emit('status', this.getStatus());
    }

    emitSpeechEvent(payload) {
        try {
            this.emit('speech-event', payload);
        } catch (err) {
            this.addLog(`speech-event listener failed: ${err && err.message ? err.message : err}`);
        }
    }

    getModelFolder() {
        return getModelDir(this.userDataDir);
    }

    async setModelSize(size, { restart = true } = {}) {
        // Single model now; accept the call for compatibility with the old UI.
        this.modelSize = normalizeModelSize(size);
        this.updateState({ modelSize: MODEL_SIZE });
        return { ok: true, modelSize: MODEL_SIZE, restarted: false };
    }

    clearSpawnBackoff() {
        this.consecutiveSpawnFailures = 0;
        this.spawnFailureBackoffUntil = 0;
    }

    scheduleUnexpectedRestart(delayMs = 1200) {
        if (this.appQuitting || this._manualStop || this._restartTimer) return;
        this._restartTimer = setTimeout(() => {
            this._restartTimer = null;
            if (this.appQuitting || this._manualStop) return;
            if (this.workerReady) return;
            this.ensureRunning().catch((err) => {
                this.addLog(`auto-restart failed: ${err && err.message ? err.message : err}`);
            });
        }, delayMs);
    }

    async _ensureModelFiles() {
        const modelDir = getModelDir(this.userDataDir);
        fs.mkdirSync(modelDir, { recursive: true });
        if (modelFilesComplete(modelDir)) {
            return modelDir;
        }

        this.updateState({
            modelReady: false,
            processRunning: false,
            portOpen: false,
            statusMessage: 'downloading-parakeet-model',
            downloadProgress: 0,
            downloadBytes: 0,
            downloadTotalBytes: MODEL_TOTAL_BYTES,
            lastError: '',
        });

        this._downloadAbort = new AbortController();
        const signal = this._downloadAbort.signal;
        let bytesCompleted = 0;
        const report = (fileBytes) => {
            const total = MODEL_TOTAL_BYTES;
            const downloaded = Math.max(0, Math.min(total, bytesCompleted + fileBytes));
            this.updateState({
                modelReady: false,
                processRunning: false,
                portOpen: false,
                statusMessage: 'downloading-parakeet-model',
                downloadProgress: Math.floor((downloaded / total) * 100),
                downloadBytes: downloaded,
                downloadTotalBytes: total,
                lastError: '',
            });
        };

        this.updateState({
            modelReady: false,
            processRunning: false,
            portOpen: false,
            statusMessage: 'checking-speech-model',
            downloadProgress: null,
            downloadBytes: 0,
            downloadTotalBytes: 0,
            lastError: '',
        });
        this.addLog(`Checking speech model in ${modelDir}`);

        for (const spec of MODEL_FILES) {
            if (signal.aborted) throw new Error('Speech model download cancelled');
            const finalPath = path.join(modelDir, spec.name);
            if (fileMatchesSpec(finalPath, spec)) {
                bytesCompleted += spec.size;
                report(0);
                continue;
            }
            try {
                if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
            } catch (_) {}
            await this._downloadFile(spec, finalPath, signal, (fileBytes) => report(fileBytes));
            bytesCompleted += spec.size;
            report(0);
        }

        if (!modelFilesComplete(modelDir)) {
            throw new Error('Speech model files are incomplete after download');
        }
        this.updateState({
            downloadProgress: null,
            downloadBytes: 0,
            downloadTotalBytes: 0,
        });
        this.addLog('Parakeet model ready');
        return modelDir;
    }

    async _downloadFile(spec, finalPath, signal, onProgress) {
        const partPath = `${finalPath}.part`;
        let existing = 0;
        try {
            existing = fs.statSync(partPath).size;
        } catch (_) {}
        if (existing > spec.size) {
            try { fs.unlinkSync(partPath); } catch (_) {}
            existing = 0;
        }
        if (existing === spec.size) {
            const hash = await sha256File(partPath);
            if (hash === spec.sha256) {
                fs.renameSync(partPath, finalPath);
                this.addLog(`Reused completed ${spec.name}`);
                return;
            }
            try { fs.unlinkSync(partPath); } catch (_) {}
            existing = 0;
        }

        this.addLog(`Downloading ${spec.name} (${Math.round(spec.size / 1024 / 1024)} MB)${existing > 0 ? `, resuming at ${Math.round(existing / 1024 / 1024)} MB` : ''}`);
        let lastProgressReport = 0;
        let lastError = null;
        for (let attempt = 1; attempt <= 3; attempt++) {
            if (signal.aborted) throw new Error('Speech model download cancelled');
            try {
                const headers = { 'User-Agent': 'Liturgia-Worship-Speech/1.0', Accept: '*/*' };
                if (existing > 0) headers.Range = `bytes=${existing}-`;
                const response = await fetch(spec.url, { headers, signal, redirect: 'follow' });
                if (response.status !== 200 && response.status !== 206) {
                    throw new Error(`HTTP ${response.status} downloading ${spec.name}`);
                }
                if (!response.body) throw new Error(`Empty response downloading ${spec.name}`);
                const append = response.status === 206 && existing > 0;
                let downloaded = append ? existing : 0;
                if (!append) {
                    existing = 0;
                    try { fs.unlinkSync(partPath); } catch (_) {}
                }
                const reader = response.body.getReader();
                const out = fs.createWriteStream(partPath, { flags: append ? 'a' : 'w' });
                try {
                    while (true) {
                        if (signal.aborted) throw new Error('Speech model download cancelled');
                        const { done, value } = await reader.read();
                        if (done) break;
                        if (value && value.length) {
                            downloaded += value.length;
                            if (!out.write(Buffer.from(value.buffer, value.byteOffset, value.byteLength))) {
                                await new Promise((resolve, reject) => {
                                    out.once('drain', resolve);
                                    out.once('error', reject);
                                });
                            }
                            const now = Date.now();
                            if (now - lastProgressReport >= 200 || downloaded === spec.size) {
                                lastProgressReport = now;
                                onProgress(downloaded);
                            }
                        }
                    }
                } finally {
                    await new Promise((resolve) => out.end(resolve));
                }
                if (downloaded !== spec.size) {
                    existing = downloaded;
                    throw new Error(`Incomplete download for ${spec.name} (${downloaded}/${spec.size} bytes)`);
                }
                onProgress(spec.size);
                const hash = await sha256File(partPath);
                if (hash !== spec.sha256) {
                    try { fs.unlinkSync(partPath); } catch (_) {}
                    existing = 0;
                    throw new Error(`Checksum mismatch for ${spec.name}`);
                }
                fs.renameSync(partPath, finalPath);
                this.addLog(`Downloaded ${spec.name}`);
                return;
            } catch (err) {
                if (signal.aborted || (err && err.name === 'AbortError')) {
                    throw new Error('Speech model download cancelled');
                }
                lastError = err;
                try { existing = fs.statSync(partPath).size; } catch (_) { existing = 0; }
                if (existing > spec.size) existing = 0;
                if (/Checksum mismatch/.test(String(err && err.message))) break;
                this.addLog(`Download attempt ${attempt} for ${spec.name} failed: ${err && err.message ? err.message : err}`);
                if (attempt < 3) await sleep(attempt * 1000);
            }
        }
        throw lastError || new Error(`Failed to download ${spec.name}`);
    }

    async _prepareAndStart() {
        if (this.appQuitting || this._manualStop) return false;
        try {
            if (!this.workerReady) {
                this.updateState({ statusMessage: 'checking-speech-model', lastError: '' });
                const modelDir = await this._ensureModelFiles();
                if (this.appQuitting || this._manualStop) return false;
                await this._spawnWorker(modelDir);
            }
            return this.workerReady;
        } catch (err) {
            if (this.appQuitting || this._manualStop) return false;
            const message = err && err.message ? err.message : String(err);
            this.addLog(`Speech engine preparation failed: ${message}`);
            this.consecutiveSpawnFailures += 1;
            const backoffMs = Math.min(30000, 2000 * Math.pow(2, Math.min(4, this.consecutiveSpawnFailures - 1)));
            this.spawnFailureBackoffUntil = Date.now() + backoffMs;
            this.updateState({
                processRunning: false,
                portOpen: false,
                modelReady: false,
                statusMessage: 'model-error',
                lastError: message,
                downloadProgress: null,
                downloadBytes: 0,
                downloadTotalBytes: 0,
                restarting: false,
            });
            this.scheduleUnexpectedRestart(backoffMs);
            return false;
        }
    }

    async _spawnWorker(modelDir) {
        if (this.workerReady && this.sidecarProcess) return true;
        if (this._spawnPromise) return this._spawnPromise;
        this._spawnPromise = (async () => {
            const { utilityProcess } = require('electron');
            this.updateState({
                statusMessage: 'loading-parakeet-model',
                processRunning: true,
                managedProcess: true,
                portOpen: false,
                modelReady: false,
                lastError: '',
                downloading: false,
                downloadProgress: null,
                downloadBytes: 0,
                downloadTotalBytes: 0,
                lastStartAt: Date.now(),
            });
            this.addLog('Starting native Parakeet engine');

            const child = utilityProcess.fork(this.workerPath, [], {
                serviceName: 'Liturgia Speech Engine',
                stdio: ['ignore', 'pipe', 'pipe'],
            });
            this.sidecarProcess = child;
            this.workerReady = false;
            this.workerStartedAt = Date.now();
            this.lastAudioAt = Date.now();

            let settled = false;
            const readyPromise = new Promise((resolve, reject) => {
                const timer = setTimeout(() => {
                    if (settled) return;
                    settled = true;
                    reject(new Error('Timed out loading Parakeet speech model'));
                }, WORKER_LOAD_TIMEOUT_MS);
                const finish = (fn, value) => {
                    if (settled) return;
                    settled = true;
                    clearTimeout(timer);
                    fn(value);
                };
                this._workerReadyResolver = () => finish(resolve, true);
                this._workerErrorResolver = (err) => finish(reject, err);
            });

            child.on('message', (message) => this._onWorkerMessage(message));
            if (child.stdout) child.stdout.on('data', (buf) => {
                String(buf).split(/\r?\n/).filter((l) => l.trim()).forEach((line) => this.addLog(line.trim()));
            });
            if (child.stderr) child.stderr.on('data', (buf) => {
                String(buf).split(/\r?\n/).filter((l) => l.trim()).forEach((line) => this.addLog(`stderr: ${line.trim()}`));
            });
            child.on('exit', (code, signal) => this._onWorkerExit(child, code, signal));
            child.on('error', (type, location) => {
                this.addLog(`utilityProcess error: ${type || 'error'} ${location || ''}`.trim());
            });

            child.postMessage({
                type: 'init',
                modelDir,
                vadModel: path.join(modelDir, 'silero_vad.onnx'),
                threads: Math.max(2, Math.min(4, require('os').cpus().length - 1)),
            });
            try {
                await readyPromise;
            } catch (err) {
                if (this.sidecarProcess === child) {
                    this.sidecarProcess = null;
                }
                try { child.kill(); } catch (_) {}
                throw err;
            }
        })().finally(() => {
            this._spawnPromise = null;
            this._workerReadyResolver = null;
            this._workerErrorResolver = null;
        });
        return this._spawnPromise;
    }

    _onWorkerMessage(message) {
        if (!message || typeof message !== 'object') return;
        if (message.type === 'ready') {
            this.workerReady = true;
            this.consecutiveSpawnFailures = 0;
            this.spawnFailureBackoffUntil = 0;
            this.workerStartedAt = Date.now();
            this.lastAudioAt = Date.now();
            this.lastSpeechAt = Date.now();
            this._lastPongAt = Date.now();
            this._lastPingAt = 0;
            this.updateState({
                processRunning: true,
                managedProcess: true,
                portOpen: true,
                modelReady: true,
                statusMessage: 'model-ready',
                lastError: '',
            });
            this.addLog(`Parakeet engine ready in ${message.loadMs || 0} ms`);
            if (this._workerReadyResolver) this._workerReadyResolver();
            return;
        }
        if (message.type === 'init-error' || message.type === 'error') {
            const err = new Error(message.error || 'Speech engine failed to load');
            if (this._workerErrorResolver) this._workerErrorResolver(err);
            else this.addLog(`Worker error: ${err.message}`);
            return;
        }
        if (message.type === 'pong') {
            this._lastPongAt = Date.now();
            return;
        }
        if (message.type === 'stopped') {
            const pending = this._pendingStops.get(message.requestId);
            if (pending) {
                clearTimeout(pending.timer);
                this._pendingStops.delete(message.requestId);
                pending.resolve(true);
            }
            return;
        }
        if (message.type === 'log' && message.message) {
            this.addLog(message.message);
            return;
        }
        if (message.type === 'metrics') {
            this.lastSpeechAt = Date.now();
            this.addLog(`Decoded ${message.audioMs} ms audio in ${message.decodeMs} ms`);
            this.emitSpeechEvent(message);
            return;
        }
        if (message.type === 'partial' || message.type === 'final' || message.type === 'status') {
            this.emitSpeechEvent(message);
        }
    }

    _onWorkerExit(child, code, signal) {
        if (this.sidecarProcess !== child) return;
        const wasReady = this.workerReady;
        this.sidecarProcess = null;
        this.workerReady = false;
        this.sessionActive = false;
        for (const [id, pending] of this._pendingStops.entries()) {
            clearTimeout(pending.timer);
            pending.resolve(false);
            this._pendingStops.delete(id);
        }
        if (this._workerErrorResolver) {
            this._workerErrorResolver(new Error(`Speech engine exited during startup (code=${code}, signal=${signal || 'none'})`));
        }
        if (this.appQuitting || this._manualStop) {
            this.updateState({ processRunning: false, portOpen: false, modelReady: false, statusMessage: 'sidecar-stopped' });
            return;
        }
        this.addLog(`Parakeet engine exited unexpectedly (code=${code}, signal=${signal || 'none'})`);
        this.updateState({
            processRunning: false,
            portOpen: false,
            modelReady: false,
            statusMessage: 'sidecar-exited',
            lastError: `Speech engine exited (code=${code}, signal=${signal || 'none'})`,
        });
        this.emitSpeechEvent({ type: 'status', message: 'engine-exited' });
        if (wasReady) this.scheduleUnexpectedRestart(1000);
    }

    async ensureRunning() {
        if (this.appQuitting) return false;
        if (this.workerReady && this.sidecarProcess) {
            const now = Date.now();
            if (this._shouldRecycleWorker()) {
                this.addLog('Recycling warm Parakeet worker after long uptime');
                return this.restart();
            }
            if (now - (this._lastPongAt || 0) > 25000) {
                this.addLog('Parakeet worker stopped responding; restarting');
                return this.restart();
            }
            if (!this._lastPingAt || now - this._lastPingAt >= 5000) {
                this._lastPingAt = now;
                try { this.sidecarProcess.postMessage({ type: 'ping', id: now }); } catch (_) {}
            }
            this._manualStop = false;
            return true;
        }
        // Never block app startup on a first-run model download or model load.
        // Kick off preparation in the background and report status through events.
        this._manualStop = false;
        if (!this._preparing) {
            if (Date.now() < this.spawnFailureBackoffUntil) return false;
            this._preparing = this._prepareAndStart().finally(() => {
                this._preparing = null;
            });
        }
        return true;
    }

    _shouldRecycleWorker() {
        if (!this.workerReady) return false;
        const now = Date.now();
        if ((now - this.workerStartedAt) <= WORKER_RECYCLE_MS) return false;
        // Only recycle at a quiet moment so an in-progress phrase is not lost.
        return !this.sessionActive || (now - (this.lastSpeechAt || 0)) > WORKER_IDLE_BEFORE_RECYCLE_MS;
    }

    startSession() {
        if (!this.workerReady || !this.sidecarProcess) return false;
        this._manualStop = false;
        this.sessionActive = true;
        this.lastAudioAt = Date.now();
        this._loggedAudioInSession = false;
        try {
            this.sidecarProcess.postMessage({ type: 'start' });
            this.addLog('Speech session started');
            return true;
        } catch (err) {
            this.addLog(`startSession failed: ${err && err.message ? err.message : err}`);
            this.sessionActive = false;
            return false;
        }
    }

    sendAudio(pcm) {
        if (!this.workerReady || !this.sidecarProcess) return false;
        this.lastAudioAt = Date.now();
        try {
            if (!this._loggedAudioInSession) {
                this._loggedAudioInSession = true;
                this.addLog('Audio streaming started');
            }
            this.sidecarProcess.postMessage({ type: 'audio', pcm });
            return true;
        } catch (err) {
            this.addLog(`sendAudio failed: ${err && err.message ? err.message : err}`);
            return false;
        }
    }

    stopSession() {
        if (!this.workerReady || !this.sidecarProcess || !this.sessionActive) {
            this.sessionActive = false;
            return Promise.resolve(true);
        }
        this.sessionActive = false;
        const requestId = ++this._stopRequestCounter;
        return new Promise((resolve) => {
            const timer = setTimeout(() => {
                this._pendingStops.delete(requestId);
                resolve(false);
            }, STOP_FLUSH_TIMEOUT_MS);
            this._pendingStops.set(requestId, { resolve, timer });
            try {
                this.sidecarProcess.postMessage({ type: 'stop', requestId });
            } catch (_) {
                clearTimeout(timer);
                this._pendingStops.delete(requestId);
                resolve(false);
            }
        });
    }

    async restart() {
        this.updateState({
            restarting: true,
            statusMessage: 'restarting-sidecar',
            modelReady: false,
            portOpen: false,
            lastError: '',
            downloadProgress: null,
            downloadBytes: 0,
            downloadTotalBytes: 0,
        });
        const wasSessionActive = this.sessionActive;
        await this.stopProcess({ keepRestarting: true });
        this._manualStop = false;
        this.consecutiveSpawnFailures = 0;
        this.spawnFailureBackoffUntil = 0;
        if (this.appQuitting) {
            this.updateState({ restarting: false, statusMessage: 'sidecar-stopped' });
            return false;
        }
        this._preparing = this._prepareAndStart().finally(() => {
            this._preparing = null;
        });
        // Don't hold the settings UI hostage to a first-run 641 MB download.
        const started = await Promise.race([
            this._preparing,
            sleep(20000).then(() => this.workerReady),
        ]);
        this.updateState({
            restarting: false,
            statusMessage: this.workerReady ? 'model-ready' : this.state.statusMessage,
        });
        if (this.workerReady && wasSessionActive) {
            this.emitSpeechEvent({ type: 'status', message: 'engine-recycled' });
        }
        return !!started || this.workerReady;
    }

    async stopProcess({ keepRestarting = false } = {}) {
        this._manualStop = true;
        if (this._restartTimer) {
            clearTimeout(this._restartTimer);
            this._restartTimer = null;
        }
        if (this._downloadAbort) {
            try { this._downloadAbort.abort(); } catch (_) {}
            this._downloadAbort = null;
        }
        // Wait for any in-flight preparation to observe the abort and unwind.
        if (this._preparing) {
            try { await Promise.race([this._preparing, sleep(1500)]); } catch (_) {}
        }
        for (const [id, pending] of this._pendingStops.entries()) {
            clearTimeout(pending.timer);
            pending.resolve(false);
            this._pendingStops.delete(id);
        }
        this.sessionActive = false;
        this.workerReady = false;
        const child = this.sidecarProcess;
        if (this._workerErrorResolver) {
            try { this._workerErrorResolver(new Error('Speech engine stopped')); } catch (_) {}
        }
        this.sidecarProcess = null;
        if (child) {
            try { child.postMessage({ type: 'shutdown' }); } catch (_) {}
            await new Promise((resolve) => {
                let done = false;
                const finish = () => {
                    if (done) return;
                    done = true;
                    resolve();
                };
                try { child.once('exit', finish); } catch (_) { finish(); }
                setTimeout(() => {
                    try { child.kill(); } catch (_) {}
                    finish();
                }, 800);
            });
        }
        this.updateState({
            processRunning: false,
            managedProcess: false,
            portOpen: false,
            modelReady: false,
            downloadProgress: null,
            downloadBytes: 0,
            downloadTotalBytes: 0,
            statusMessage: keepRestarting ? 'restarting-sidecar' : 'sidecar-stopped',
            restarting: !!keepRestarting,
            lastError: '',
        });
    }

    dispose() {
        this.appQuitting = true;
        if (this._restartTimer) {
            clearTimeout(this._restartTimer);
            this._restartTimer = null;
        }
        try { this.stopProcess(); } catch (_) {}
    }
}

module.exports = function createSpeechSidecarManager(options = {}) {
    return new SpeechSidecarManager(options);
};
module.exports.SpeechSidecarManager = SpeechSidecarManager;
module.exports.MODEL_FILES = MODEL_FILES;
module.exports.MODEL_ID = MODEL_ID;
module.exports.MODEL_SIZE = MODEL_SIZE;
module.exports.MODEL_TOTAL_BYTES = MODEL_TOTAL_BYTES;
module.exports.normalizeModelSize = normalizeModelSize;
module.exports.getModelDir = getModelDir;
module.exports.modelFilesComplete = modelFilesComplete;
