const {
    ID,
    SUCCESS_VISIBLE_MS,
    formatBytes,
    percentFromStatus,
    createSpeechDownloadNotice,
} = require('../lib/speechDownloadNotice');

function fakeCenter({ open = false } = {}) {
    return {
        entries: new Map(),
        calls: [],
        resolved: 0,
        open,
        add(input, options = {}) {
            this.calls.push({ input: { ...input }, options: { ...options } });
            const prior = this.entries.get(input.id);
            this.entries.set(input.id, {
                ...input,
                dismissed: options.quiet && prior ? prior.dismissed : false,
                read: options.quiet && prior ? prior.read : false,
            });
        },
        getMessages() { return [...this.entries.values()]; },
        resolve(id) { this.resolved++; this.entries.delete(id); },
        isOpen() { return this.open; },
    };
}

function timers() {
    let next = 0;
    const pending = new Map();
    return {
        setTimer(fn, ms) { const id = ++next; pending.set(id, { fn, ms }); return id; },
        clearTimer(id) { pending.delete(id); },
        pending,
        runAll() { for (const [id, item] of [...pending]) { pending.delete(id); item.fn(); } },
    };
}

describe('speech model download notification', () => {
    test('formats bytes and percent safely', () => {
        expect(formatBytes(0)).toBe('0 B');
        expect(formatBytes(1024 * 1024)).toBe('1.0 MB');
        expect(formatBytes(672181245)).toMatch(/MB$/);
        expect(percentFromStatus({ downloadProgress: 42.6 })).toBe(43);
        expect(percentFromStatus({ downloadBytes: 50, downloadTotalBytes: 200 })).toBe(25);
        expect(percentFromStatus({})).toBe(0);
    });

    test('ignores normal startup statuses when no download is active', () => {
        const center = fakeCenter();
        const notice = createSpeechDownloadNotice({ notifications: center });
        notice.update({ statusMessage: 'checking-speech-model', modelReady: false });
        notice.update({ statusMessage: 'loading-parakeet-model', modelReady: false });
        notice.update({ statusMessage: 'model-ready', modelReady: true });
        expect(center.calls).toHaveLength(0);
        expect(notice.getActive()).toBe(false);
    });

    test('renders inline download progress, then loading, ready and auto-dismisses', () => {
        const center = fakeCenter();
        const clock = timers();
        const notice = createSpeechDownloadNotice({ notifications: center, ...clock, now: () => 123 });
        notice.update({
            statusMessage: 'downloading-parakeet-model',
            modelReady: false,
            downloadProgress: 25,
            downloadBytes: 168 * 1024 * 1024,
            downloadTotalBytes: 672181245,
        });
        expect(center.calls).toHaveLength(1);
        expect(center.calls[0].options.quiet).toBe(false);
        expect(center.calls[0].input).toMatchObject({
            id: ID,
            title: 'Downloading speech model',
            inlineLabel: 'Downloading speech model · 25%',
            progress: 25,
            severity: 'info',
        });
        expect(center.calls[0].input.body).toContain('25%');

        notice.update({
            statusMessage: 'downloading-parakeet-model',
            modelReady: false,
            downloadProgress: 60,
            downloadBytes: 403 * 1024 * 1024,
            downloadTotalBytes: 672181245,
        });
        expect(center.calls[1].options.quiet).toBe(true);
        expect(center.calls[1].input.inlineLabel).toBe('Downloading speech model · 60%');
        expect(center.calls[1].input.progress).toBe(60);

        notice.update({ statusMessage: 'loading-parakeet-model', modelReady: false });
        expect(center.calls[2].input).toMatchObject({
            title: 'Loading speech model',
            inlineLabel: 'Loading speech model',
            progress: null,
        });
        expect(center.calls[2].options.quiet).toBe(true);

        notice.update({ statusMessage: 'model-ready', modelReady: true });
        expect(center.calls[3].input).toMatchObject({
            title: 'Speech model ready',
            inlineLabel: 'Speech model ready',
            severity: 'success',
        });
        expect(Object.prototype.hasOwnProperty.call(center.calls[3].input, 'progress')).toBe(false);
        expect(clock.pending.size).toBe(1);
        const [timer] = clock.pending.values();
        expect(timer.ms).toBe(SUCCESS_VISIBLE_MS);

        clock.runAll();
        expect(center.resolved).toBe(1);
        expect(notice.getActive()).toBe(false);
    });

    test('keeps the success card while the notification center is open', () => {
        const center = fakeCenter({ open: true });
        const clock = timers();
        const notice = createSpeechDownloadNotice({ notifications: center, ...clock });
        notice.update({ statusMessage: 'downloading-parakeet-model', downloadProgress: 100, downloadBytes: 672181245, downloadTotalBytes: 672181245 });
        notice.update({ statusMessage: 'model-ready', modelReady: true });
        clock.runAll();
        expect(center.resolved).toBe(0);
        expect([...clock.pending.values()][0].ms).toBe(1500);
        center.open = false;
        clock.runAll();
        expect(center.resolved).toBe(1);
    });

    test('respects dismissal of the inline progress card during quiet updates', () => {
        const center = fakeCenter();
        const notice = createSpeechDownloadNotice({ notifications: center });
        notice.update({ statusMessage: 'downloading-parakeet-model', downloadProgress: 10, downloadBytes: 10, downloadTotalBytes: 100 });
        center.entries.get(ID).dismissed = true;
        const before = center.calls.length;
        notice.update({ statusMessage: 'downloading-parakeet-model', downloadProgress: 20, downloadBytes: 20, downloadTotalBytes: 100 });
        expect(center.calls).toHaveLength(before);
    });

    test('shows download errors with Retry and supports retrying', () => {
        const center = fakeCenter();
        const notice = createSpeechDownloadNotice({ notifications: center });
        notice.update({ statusMessage: 'downloading-parakeet-model', downloadProgress: 5, downloadBytes: 5, downloadTotalBytes: 100 });
        notice.update({ statusMessage: 'model-error', modelReady: false, lastError: 'Download failed (HTTP 503).' });
        const errorCall = center.calls.at(-1);
        expect(errorCall.options.quiet).toBe(false);
        expect(errorCall.input).toMatchObject({
            title: 'Speech model download failed',
            severity: 'error',
            inlineLabel: 'Speech model needs attention',
            actions: [{ id: 'retry-speech-download', label: 'Retry' }],
        });
        notice.retry();
        const retryCall = center.calls.at(-1);
        expect(retryCall.input).toMatchObject({
            title: 'Preparing speech model',
            inlineLabel: 'Preparing speech model',
            progress: null,
        });
        expect(notice.getActive()).toBe(true);
        expect(notice.getPhase()).toBe('preparing');
    });

    test('clears a stale progress card persisted from an earlier app run', () => {
        const center = fakeCenter();
        center.entries.set(ID, {
            id: ID,
            title: 'Downloading speech model',
            inlineLabel: 'Downloading speech model · 45%',
            progress: 45,
            dismissed: false,
            read: false,
        });
        const notice = createSpeechDownloadNotice({ notifications: center });
        notice.update({ statusMessage: 'model-ready', modelReady: true });
        expect(center.resolved).toBe(1);
        expect(center.entries.has(ID)).toBe(false);
        expect(center.calls).toHaveLength(0);
    });

    test('clears the notice when speech recognition is disabled', () => {
        const center = fakeCenter();
        const notice = createSpeechDownloadNotice({ notifications: center });
        notice.update({ statusMessage: 'downloading-parakeet-model', downloadProgress: 20, downloadBytes: 20, downloadTotalBytes: 100 });
        notice.update({ aiDisabled: true });
        expect(center.entries.has(ID)).toBe(false);
        expect(notice.getActive()).toBe(false);
    });
});
