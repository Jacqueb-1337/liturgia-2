'use strict';

// Projects the native Parakeet speech-model preparation status into Liturgia's
// existing operator notification pill. The download percentage is rendered
// inline in the pill, then the same card transitions to loading, ready (auto-
// dismisses after a quiet period) or an error with a Retry action.

const ID = 'speech-model-download';
const SUCCESS_VISIBLE_MS = 6000;

function formatBytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  if (value >= 1024 ** 3) return (value / 1024 ** 3).toFixed(2) + ' GB';
  if (value >= 1024 ** 2) return (value / 1024 ** 2).toFixed(1) + ' MB';
  if (value >= 1024) return Math.round(value / 1024) + ' KB';
  return Math.round(value) + ' B';
}

function percentFromStatus(status) {
  const direct = Number(status?.downloadProgress);
  if (Number.isFinite(direct)) return Math.max(0, Math.min(100, Math.round(direct)));
  const done = Math.max(0, Number(status?.downloadBytes) || 0);
  const total = Number(status?.downloadTotalBytes) || 0;
  if (total > 0) return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
  return 0;
}

function isDownloadingStatus(status) {
  const message = String(status?.statusMessage || '');
  if (/^downloading/i.test(message)) return true;
  return Number(status?.downloadBytes) > 0 && Number(status?.downloadTotalBytes) > 0;
}

function createSpeechDownloadNotice({
  notifications,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  now = () => Date.now(),
} = {}) {
  if (!notifications?.add || !notifications?.resolve) {
    throw new Error('Speech download notice needs a notification center');
  }
  let active = false;
  let phase = 'idle';
  let successTimer = null;

  function clearSuccessTimer() {
    if (successTimer != null) {
      clearTimer(successTimer);
      successTimer = null;
    }
  }

  function findNotice() {
    return notifications.getMessages?.().find((entry) => entry.id === ID) || null;
  }

  function resolveNotice() {
    active = false;
    phase = 'idle';
    clearSuccessTimer();
    notifications.resolve(ID);
  }

  function isDismissed() {
    return findNotice()?.dismissed === true;
  }

  function add(payload, quiet) {
    notifications.add({
      id: ID,
      origin: 'local',
      ...payload,
    }, { quiet: !!quiet });
  }

  function scheduleSuccessDismiss() {
    clearSuccessTimer();
    const tick = () => {
      successTimer = null;
      if (phase !== 'ready') return;
      // If the operator opened the center to read the message, keep the card
      // present until the panel is closed instead of yanking it mid-read.
      if (notifications.isOpen?.()) {
        successTimer = setTimer(tick, 1500);
        return;
      }
      active = false;
      phase = 'idle';
      notifications.resolve(ID);
    };
    successTimer = setTimer(tick, SUCCESS_VISIBLE_MS);
    return successTimer;
  }

  function update(status) {
    if (!status || typeof status !== 'object') return;
    if (status.aiDisabled) {
      if (active || phase !== 'idle') resolveNotice();
      return;
    }

    const message = String(status.statusMessage || '');
    const persisted = findNotice();
    if (!active && persisted && !/model-error|model-load-failed/i.test(message)) {
      // Never leave a stale progress card from a previous app run in the pill.
      notifications.resolve(ID);
    }

    if (isDownloadingStatus(status)) {
      clearSuccessTimer();
      const first = !active || phase !== 'downloading';
      active = true;
      phase = 'downloading';
      if (!first && isDismissed()) return;
      const percent = percentFromStatus(status);
      const total = Math.max(0, Number(status.downloadTotalBytes) || 0);
      const done = Math.max(0, Math.min(total || Infinity, Number(status.downloadBytes) || 0));
      const bytesText = total > 0
        ? `${formatBytes(done)} of ${formatBytes(total)}`
        : formatBytes(done);
      add({
        revision: `downloading:${percent}:${bytesText}`,
        title: 'Downloading speech model',
        body: `Downloading Parakeet TDT 0.6B v3 (${percent}%). ${bytesText}.`,
        severity: 'info',
        progress: percent,
        inlineLabel: `Downloading speech model · ${percent}%`,
        actions: [],
      }, !first);
      return;
    }

    if ((status.modelReady || /^model-ready$/i.test(message)) && active) {
      active = false;
      phase = 'ready';
      add({
        revision: `ready:${now()}`,
        title: 'Speech model ready',
        body: 'Local Parakeet transcription is ready on this computer.',
        severity: 'success',
        inlineLabel: 'Speech model ready',
        actions: [],
      }, true);
      scheduleSuccessDismiss();
      return;
    }

    if (!status.modelReady && /model-error|model-load-failed|sidecar-exited/.test(message)) {
      if (!active && /sidecar-exited/.test(message)) return;
      clearSuccessTimer();
      active = false;
      phase = 'error';
      const error = String(status.lastError || (message.includes('model-error')
        ? 'The local speech model could not be prepared.'
        : 'The speech engine stopped unexpectedly.')).slice(0, 900);
      const downloadIssue = /download|cancel|checksum|fetch|network|incomplete|HTTP/i.test(error);
      const title = downloadIssue ? 'Speech model download failed' : 'Speech engine needs attention';
      add({
        revision: `error:${title}:${error}`,
        title,
        body: error,
        severity: 'error',
        inlineLabel: 'Speech model needs attention',
        actions: [{ id: 'retry-speech-download', label: 'Retry' }],
      }, false);
      return;
    }

    if (active) {
      // Model files are downloaded; keep the pill alive with an indeterminate
      // bar while the worker loads or restarts.
      const loading = /loading-parakeet-model|restarting-sidecar/i.test(message);
      const title = loading ? 'Loading speech model' : 'Preparing speech model';
      if (!isDismissed()) {
        add({
          revision: `${phase}:${message || (status.modelReady ? 'ready' : 'preparing')}`,
          title,
          body: loading
            ? 'Loading Parakeet for local transcription…'
            : 'Preparing the local Parakeet speech engine…',
          severity: 'info',
          progress: null,
          inlineLabel: title,
          actions: [],
        }, true);
      }
    }
  }

  function retry() {
    clearSuccessTimer();
    active = true;
    phase = 'preparing';
    add({
      revision: `retry:${now()}`,
      title: 'Preparing speech model',
      body: 'Restarting the local Parakeet speech engine…',
      severity: 'info',
      progress: null,
      inlineLabel: 'Preparing speech model',
      actions: [],
    }, false);
  }

  return {
    update,
    retry,
    resolve: resolveNotice,
    getActive: () => active,
    getPhase: () => phase,
  };
}

module.exports = {
  ID,
  SUCCESS_VISIBLE_MS,
  formatBytes,
  percentFromStatus,
  isDownloadingStatus,
  createSpeechDownloadNotice,
};
