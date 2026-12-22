/** @jest-environment node */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const createSpeechSidecarManager = require('../speech/speechSidecarManager');
const {
    MODEL_FILES,
    MODEL_ID,
    MODEL_SIZE,
    MODEL_TOTAL_BYTES,
    normalizeModelSize,
    getModelDir,
    modelFilesComplete,
} = createSpeechSidecarManager;

function tempDir() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'liturgia-speech-test-'));
}

describe('local Parakeet speech engine', () => {
    test('uses one Parakeet model and normalizes legacy Vosk size settings', () => {
        const manager = createSpeechSidecarManager({ userDataDir: tempDir(), modelSize: 'small' });
        const status = manager.getStatus();
        expect(normalizeModelSize('small')).toBe(MODEL_SIZE);
        expect(normalizeModelSize('large')).toBe(MODEL_SIZE);
        expect(status.engine).toBe(MODEL_ID);
        expect(status.modelSize).toBe('parakeet');
        expect(status.sidecarWsUrl).toBe('local://parakeet');
        expect(status.runtimeCommand).toMatch(/utilityProcess/i);
        expect(status.statusMessage).toBe('sidecar-not-started');
        manager.dispose();
    });

    test('setModelSize accepts the legacy selector and keeps Parakeet selected', async () => {
        const manager = createSpeechSidecarManager({ userDataDir: tempDir() });
        const result = await manager.setModelSize('medium', { restart: false });
        expect(result).toEqual({ ok: true, modelSize: 'parakeet', restarted: false });
        expect(manager.getStatus().modelSize).toBe('parakeet');
        manager.dispose();
    });

    test('model manifest covers Parakeet TDT 0.6B v3 INT8 and Silero VAD with verified sizes', () => {
        const names = MODEL_FILES.map((f) => f.name);
        expect(names).toEqual(expect.arrayContaining([
            'silero_vad.onnx',
            'tokens.txt',
            'encoder.int8.onnx',
            'decoder.int8.onnx',
            'joiner.int8.onnx',
        ]));
        for (const file of MODEL_FILES) {
            expect(file.size).toBeGreaterThan(0);
            expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
            expect(file.url).toMatch(/^https:\/\//);
        }
        expect(MODEL_TOTAL_BYTES).toBe(MODEL_FILES.reduce((sum, f) => sum + f.size, 0));
        expect(MODEL_TOTAL_BYTES).toBeGreaterThan(600 * 1024 * 1024);
    });

    test('model folder lives in writable userData and completeness checks sizes', () => {
        const dir = tempDir();
        const manager = createSpeechSidecarManager({ userDataDir: dir });
        const modelDir = getModelDir(dir);
        expect(manager.getModelFolder()).toBe(modelDir);
        expect(modelDir.startsWith(path.join(dir, 'speech', 'models', MODEL_ID))).toBe(true);
        const specs = [
            { name: 'a.bin', size: 3 },
            { name: 'b.bin', size: 5 },
        ];
        expect(modelFilesComplete(modelDir, specs)).toBe(false);
        fs.mkdirSync(modelDir, { recursive: true });
        fs.writeFileSync(path.join(modelDir, 'a.bin'), Buffer.alloc(3));
        fs.writeFileSync(path.join(modelDir, 'b.bin'), Buffer.alloc(4));
        expect(modelFilesComplete(modelDir, specs)).toBe(false);
        fs.writeFileSync(path.join(modelDir, 'b.bin'), Buffer.alloc(5));
        expect(modelFilesComplete(modelDir, specs)).toBe(true);
        manager.dispose();
    });
});

describe('speech model downloader', () => {
    function serve(buffer) {
        return new Promise((resolve) => {
            const server = http.createServer((req, res) => {
                const range = req.headers.range;
                let start = 0;
                if (range && /^bytes=(\d+)-$/.test(range)) start = Number(range.match(/^bytes=(\d+)-$/)[1]);
                res.writeHead(start > 0 ? 206 : 200, {
                    'Content-Type': 'application/octet-stream',
                    'Content-Length': buffer.length - start,
                    ...(start > 0 ? { 'Content-Range': `bytes ${start}-${buffer.length - 1}/${buffer.length}` } : {}),
                });
                res.end(buffer.subarray(start));
            });
            server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/model.bin` }));
        });
    }

    test('downloads to .part, verifies sha256, and resumes via Range', async () => {
        const data = crypto.randomBytes(180 * 1024);
        const hash = crypto.createHash('sha256').update(data).digest('hex');
        const { server, url } = await serve(data);
        try {
            const dir = tempDir();
            const manager = createSpeechSidecarManager({ userDataDir: dir });
            const finalPath = path.join(dir, 'model.bin');
            const partPath = `${finalPath}.part`;
            fs.writeFileSync(partPath, data.subarray(0, 70000));
            const progress = [];
            await manager._downloadFile(
                { name: 'model.bin', size: data.length, sha256: hash, url },
                finalPath,
                new AbortController().signal,
                (bytes) => progress.push(bytes),
            );
            expect(fs.existsSync(finalPath)).toBe(true);
            expect(fs.existsSync(partPath)).toBe(false);
            expect(fs.readFileSync(finalPath).equals(data)).toBe(true);
            expect(progress[progress.length - 1]).toBe(data.length);
            manager.dispose();
        } finally {
            server.close();
        }
    });

    test('rejects a checksum mismatch instead of keeping a corrupt model file', async () => {
        const data = crypto.randomBytes(40 * 1024);
        const { server, url } = await serve(data);
        try {
            const dir = tempDir();
            const manager = createSpeechSidecarManager({ userDataDir: dir });
            const finalPath = path.join(dir, 'bad.bin');
            await expect(manager._downloadFile(
                { name: 'bad.bin', size: data.length, sha256: '0'.repeat(64), url },
                finalPath,
                new AbortController().signal,
                () => {},
            )).rejects.toThrow(/Checksum mismatch/);
            expect(fs.existsSync(finalPath)).toBe(false);
            expect(fs.existsSync(`${finalPath}.part`)).toBe(false);
            manager.dispose();
        } finally {
            server.close();
        }
    });
});

describe('speech UI Vosk workarounds removed', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'speech', 'index.html'), 'utf8');

    test('no longer imports remote Transformers.js or opens a WebSocket sidecar', () => {
        expect(html).not.toMatch(/cdn\.jsdelivr\.net\/npm\/@huggingface\/transformers/);
        expect(html).not.toMatch(/new WebSocket\(/);
        expect(html).toContain('speechRuntime.speechStart');
        expect(html).toContain('speechRuntime.speechSendAudio');
    });

    test('removes Vosk-specific forced word remaps and phonetic Bible aliases', () => {
        expect(html).not.toMatch(/\\bburst\\b\/g, "first"/);
        expect(html).not.toContain('"vegas"');
        expect(html).not.toContain('dude around me');
        expect(html).not.toContain('first this alliance');
    });
});
