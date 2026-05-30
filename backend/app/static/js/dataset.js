(function () {
    const config = window.TILDAMU_DATASET || {};
    const W = config.words || [];
    const LANG = config.lang || 'ru';
    const FASTAPI = (config.apiBase || '/api').replace(/\/$/, '');
    const API = {
        resolveChild: FASTAPI + '/children/resolve',
        ensureWord: FASTAPI + '/words/ensure',
        uploadAudio: FASTAPI + '/audio/upload',
        childAudio: (childId) => FASTAPI + '/audio/child/' + childId,
        childReport: (childId) => FASTAPI + '/reports/child/' + childId,
        childReportHtml: (childId) => FASTAPI + '/reports/child/' + childId + '/html'
    };

    const MAX_ATTEMPTS_PER_WORD = 3;
    const WORD_TOTAL = W.length;
    let wi = 0;
    let currentAttempt = 1;
    let rec = false;
    let busy = false;
    let sesOk = false;
    let mr = null;
    let ms = null;
    let ch = [];
    let wt = null;
    let ac = null;
    let an = null;
    let backendChildId = null;
    let backendReportUrl = null;
    let sessionHistory = [];
    let pendingRecordings = [];
    let pendingRecordingId = 0;

    const $ = (id) => document.getElementById(id);
    const bars = document.querySelectorAll('.waveform-bar');

    function esc(value) {
        return String(value ?? '').replace(/[&<>"']/g, (char) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        }[char]));
    }

    function riskBadgeClass(risk) {
        if (risk === 'жоғары') return 'bg-red-100 text-red-700';
        if (risk === 'орташа') return 'bg-orange-soft/30 text-orange-700';
        return 'bg-mint/30 text-mint-dark';
    }

    function normalizedWord(value) {
        return String(value || '').trim().toLowerCase();
    }

    function currentWordText() {
        return W[wi] ? W[wi].ru : '';
    }

    function savedAttemptCountForWord(wordText = currentWordText()) {
        return sessionHistory.filter((item) => {
            const analysis = item.analysis || {};
            return normalizedWord(analysis.expected_word || item.word || '') === normalizedWord(wordText);
        }).length;
    }

    function pendingAttemptCountForWord(wordText = currentWordText()) {
        return pendingRecordings.filter((recording) => normalizedWord(recording.word.ru) === normalizedWord(wordText)).length;
    }

    function attemptCountForWord(wordText = currentWordText()) {
        return savedAttemptCountForWord(wordText) + pendingAttemptCountForWord(wordText);
    }

    function completedWordCount() {
        return W.filter((word) => attemptCountForWord(word.ru) >= MAX_ATTEMPTS_PER_WORD).length;
    }

    function nextIncompleteWordIndex(startIndex = 0) {
        for (let i = Math.max(0, startIndex); i < W.length; i += 1) {
            if (attemptCountForWord(W[i].ru) < MAX_ATTEMPTS_PER_WORD) return i;
        }
        for (let i = 0; i < Math.max(0, startIndex); i += 1) {
            if (attemptCountForWord(W[i].ru) < MAX_ATTEMPTS_PER_WORD) return i;
        }
        return -1;
    }

    function updateAttemptText() {
        if ($('attemptText')) $('attemptText').textContent = 'Попытка ' + currentAttempt + ' из ' + MAX_ATTEMPTS_PER_WORD;
    }

    function renderWordProgress() {
        const completed = completedWordCount();
        const percent = WORD_TOTAL ? Math.round((completed / WORD_TOTAL) * 100) : 0;
        if ($('wordProgressCount')) $('wordProgressCount').textContent = completed + '/' + WORD_TOTAL + ' слов';
        if ($('wordProgressBar')) $('wordProgressBar').style.width = percent + '%';
        if ($('wordProgressMeta')) {
            $('wordProgressMeta').textContent = completed >= WORD_TOTAL
                ? 'Все слова записаны по 3 раза'
                : 'Текущее слово: ' + currentWordText() + ' · попытка ' + currentAttempt + ' из ' + MAX_ATTEMPTS_PER_WORD;
        }
        if (!$('wordProgressList')) return;
        $('wordProgressList').innerHTML = W.map((word, index) => {
            const attempts = Math.min(MAX_ATTEMPTS_PER_WORD, attemptCountForWord(word.ru));
            const isCurrent = index === wi && attempts < MAX_ATTEMPTS_PER_WORD;
            const isDone = attempts >= MAX_ATTEMPTS_PER_WORD;
            const classes = isDone
                ? 'bg-mint/25 border-mint/30 text-mint-dark'
                : (isCurrent ? 'bg-blue-50 border-blue-soft/40 text-blue-700 ring-2 ring-blue-soft/15' : 'bg-white border-gray-100 text-gray-500');
            return '<div class="rounded-2xl border px-3 py-2 text-xs font-bold transition-all ' + classes + '">'
                + '<div class="flex items-center justify-between gap-2">'
                + '<span class="truncate">' + esc(index + 1) + '. ' + esc(word.ru) + '</span>'
                + '<span>' + attempts + '/3</span>'
                + '</div></div>';
        }).join('');
    }

    function syncAttemptFromHistory() {
        const nextAttempt = attemptCountForWord() + 1;
        currentAttempt = Math.min(MAX_ATTEMPTS_PER_WORD, Math.max(1, nextAttempt));
        updateAttemptText();
        renderWordProgress();
    }

    function renderPendingRecordings() {
        const panel = $('pendingRecordingPanel');
        const audio = $('pendingAudio');
        const text = $('pendingRecordingText');
        const list = $('pendingRecordingList');
        const latest = pendingRecordings[pendingRecordings.length - 1] || null;
        const count = pendingRecordings.length;

        if (panel) panel.classList.toggle('hidden', count === 0);
        if (audio) {
            if (latest) audio.src = latest.url;
            else audio.removeAttribute('src');
        }
        if (text) text.textContent = count ? count + ' WAV в очереди. Можно продолжать запись или отправить все в историю.' : '';
        if (list) {
            list.innerHTML = pendingRecordings.map((recording, index) => (
                '<div class="flex items-center justify-between gap-3 rounded-xl bg-gray-50 border border-gray-100 px-3 py-2 text-xs">'
                + '<span class="font-semibold text-gray-700">' + esc(index + 1) + '. ' + esc(recording.word.ru) + ' · попытка ' + esc(recording.attempt) + '/3</span>'
                + '<button type="button" data-remove-pending="' + esc(recording.id) + '" class="font-bold text-red-500 hover:text-red-600">Удалить</button>'
                + '</div>'
            )).join('');
        }
        if ($('sendAudioBtn')) $('sendAudioBtn').disabled = count === 0;
        if ($('discardRecordingBtn')) $('discardRecordingBtn').disabled = count === 0;
    }

    function removePendingRecording(recordingId) {
        const index = pendingRecordings.findIndex((recording) => Number(recording.id) === Number(recordingId));
        if (index === -1) return;
        const [recording] = pendingRecordings.splice(index, 1);
        if (recording && recording.url) URL.revokeObjectURL(recording.url);
        renderPendingRecordings();
        syncAttemptFromHistory();
    }

    function participantValidation() {
        const name = $('childName').value.trim();
        const age = Number($('childAge').value);
        const externalId = $('childId').value.trim();
        const gender = $('childGender').value.trim();
        const disorder = $('disorderType').value.trim();
        if (!name || !Number.isFinite(age) || age < 2 || age > 16 || !externalId || !gender || !disorder) {
            return { ok: false, message: 'Заполните данные ребёнка полностью: имя, возраст, ID, пол и тип нарушения.' };
        }
        return { ok: true, message: '' };
    }

    function updateParticipantState() {
        const validation = participantValidation();
        const notice = $('participantNotice');
        if (notice) {
            notice.textContent = validation.ok ? '' : validation.message;
            notice.classList.toggle('hidden', validation.ok);
        }
        return validation;
    }

    function renderHistory() {
        const panel = $('historyPanel');
        const list = $('historyList');
        if (!list) return;
        const hasItems = sessionHistory.length > 0;
        if (panel) panel.classList.toggle('hidden', !hasItems);
        list.innerHTML = sessionHistory.map((item, index) => {
            const analysis = item.analysis || {};
            const audio = item.audio || {};
            const risk = analysis.risk_level || '-';
            return '<div class="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm space-y-3">'
                + '<div class="flex items-start justify-between gap-3"><div>'
                + '<p class="text-xs text-gray-400 font-bold uppercase tracking-widest">#' + esc(index + 1) + ' · audio ' + esc(audio.id || '') + '</p>'
                + '<h3 class="text-lg font-bold text-gray-800">' + esc(analysis.expected_word || item.word || '') + ' → ' + esc(analysis.recognized_word || '') + '</h3>'
                + '</div><span class="px-3 py-1 rounded-full text-xs font-bold ' + riskBadgeClass(risk) + '">' + esc(risk) + '</span></div>'
                + '<div class="w-full h-2 rounded-full bg-gray-100 overflow-hidden"><div class="h-full rounded-full bg-blue-soft" style="width:' + Number(analysis.accuracy || 0) + '%"></div></div>'
                + '<div class="grid md:grid-cols-2 gap-2 text-xs text-gray-500">'
                + '<span>Accuracy: <b>' + esc(analysis.accuracy || 0) + '%</b></span>'
                + '<span>Қате: <b>' + esc(analysis.mistake_type || '-') + '</b></span>'
                + '<span class="md:col-span-2">Ұсыныс: ' + esc(analysis.recommendation || '') + '</span>'
                + '</div></div>';
        }).join('');
    }

    async function loadBackendHistory() {
        if (!backendChildId) return;
        const records = await apiJson(API.childAudio(backendChildId));
        sessionHistory = (records || [])
            .filter((record) => record.analysis_result)
            .map((record) => ({
                word: record.analysis_result.expected_word,
                audio: record,
                analysis: record.analysis_result
            }));
        renderHistory();
        const nextIndex = nextIncompleteWordIndex(0);
        wi = nextIndex === -1 ? Math.max(0, W.length - 1) : nextIndex;
        syncAttemptFromHistory();
    }

    async function refreshReport() {
        if (!backendChildId) return;
        renderReport(await apiJson(API.childReport(backendChildId)));
    }

    function renderReport(report) {
        if (!report || Number(report.total_audio || 0) <= 0) return;
        $('reportPanel')?.classList.remove('hidden');
        $('reportBody')?.classList.remove('hidden');
        $('reportSummary').textContent = report.summary || '';
        $('reportAttempts').textContent = String(report.total_audio || 0);
        $('reportAccuracy').textContent = String(report.average_accuracy || 0) + '%';
        $('reportRisk').textContent = report.overall_risk_level || '-';
        $('reportWords').textContent = String(report.words_practiced || 0);
        $('reportActions').innerHTML = (report.next_actions || []).map((action) => '<li class="rounded-xl bg-gray-50 px-3 py-2">' + esc(action) + '</li>').join('');
        if ($('openReportLink')) {
            $('openReportLink').href = backendReportUrl || API.childReportHtml(backendChildId);
            $('openReportLink').classList.remove('hidden');
        }
    }

    function show() {
        const w = W[wi];
        if (!w) return;
        syncAttemptFromHistory();
        const main = LANG === 'kk' ? (w.kk || w.ru) : (LANG === 'en' ? (w.en || w.ru) : w.ru);
        const alt = LANG === 'ru' ? (w.kk || w.en) : w.ru;
        $('currentWord').textContent = main;
        $('currentWordAlt').textContent = '(' + alt + ')';
        if (w.phoneme) {
            $('phonemeBadge').textContent = w.phoneme;
            $('phonemeBadgeContainer').classList.remove('hidden');
        } else {
            $('phonemeBadgeContainer').classList.add('hidden');
        }
        if (w.image) $('wordImage').src = w.image;
        $('wordResult').classList.add('hidden');
    }

    function stat(mode, title, hint) {
        $('statusText').textContent = title;
        $('hintText').textContent = hint;
        if (mode === 'ready') {
            $('statusDot').className = 'w-3 h-3 rounded-full bg-green-500';
            $('recordBtn').className = 'w-32 h-32 rounded-full flex items-center justify-center shadow-2xl gradient-record-btn transition-all duration-300 transform hover:scale-105 active:scale-95 relative z-10 text-white';
            $('micIcon').classList.remove('hidden');
            $('stopIcon').classList.add('hidden');
        }
        if (mode === 'rec') {
            $('statusDot').className = 'w-3 h-3 rounded-full bg-red-500 animate-pulse';
            $('recordBtn').className = 'w-32 h-32 rounded-full flex items-center justify-center shadow-2xl gradient-record-btn-active animate-pulse-soft transition-all duration-300 relative z-10 text-white';
            $('micIcon').classList.add('hidden');
            $('stopIcon').classList.remove('hidden');
        }
        if (mode === 'ai') {
            $('statusDot').className = 'w-3 h-3 rounded-full bg-yellow-500 animate-pulse';
            $('recordBtn').className = 'w-32 h-32 rounded-full flex items-center justify-center shadow-2xl gradient-record-btn opacity-50 transition-all duration-300 relative z-10 text-white';
            $('micIcon').classList.remove('hidden');
            $('stopIcon').classList.add('hidden');
        }
    }

    function err(msg) {
        const box = $('micError');
        const text = $('micErrorText');
        if (!box || !text) {
            alert(msg);
            return;
        }
        text.textContent = msg;
        box.classList.remove('hidden');
        setTimeout(() => box.classList.add('hidden'), 8000);
    }

    function stopWave() {
        clearInterval(wt);
        bars.forEach((bar) => {
            bar.style.height = '20%';
            bar.style.background = '#E5E7EB';
        });
    }

    function realWave(stream) {
        try {
            ac = new (window.AudioContext || window.webkitAudioContext)();
            an = ac.createAnalyser();
            an.fftSize = 64;
            ac.createMediaStreamSource(stream).connect(an);
            const data = new Uint8Array(an.frequencyBinCount);
            (function draw() {
                if (!rec) return;
                an.getByteFrequencyData(data);
                bars.forEach((bar, index) => {
                    const value = data[index % data.length] || 0;
                    bar.style.height = Math.max(8, (value / 255) * 100) + '%';
                    bar.style.background = 'linear-gradient(to top,#7FB3D5,#A8E6CF)';
                });
                requestAnimationFrame(draw);
            })();
        } catch (_error) {
            wt = setInterval(() => {
                bars.forEach((bar) => {
                    bar.style.height = Math.max(15, Math.random() * 100) + '%';
                    bar.style.background = 'linear-gradient(to top,#7FB3D5,#A8E6CF)';
                });
            }, 80);
        }
    }

    function stopMediaStream() {
        if (!ms) return;
        ms.getTracks().forEach((track) => track.stop());
        ms = null;
    }

    function formatBackendDetail(detail) {
        if (!detail) return '';
        if (typeof detail === 'string') return detail;
        if (Array.isArray(detail)) return detail.map(formatBackendDetail).filter(Boolean).join('; ');
        if (typeof detail === 'object') {
            const location = Array.isArray(detail.loc) ? detail.loc.filter((part) => part !== 'body').join('.') : '';
            const message = detail.msg || detail.message || detail.detail || JSON.stringify(detail);
            return location ? location + ': ' + message : message;
        }
        return String(detail);
    }

    async function apiJson(url, options = {}) {
        const response = await fetch(url, options);
        let data = {};
        try {
            data = await response.json();
        } catch (_error) {
            data = {};
        }
        if (!response.ok) {
            const msg = formatBackendDetail(data.detail) || data.message || 'Backend error: ' + response.status;
            throw new Error(msg);
        }
        return data;
    }

    function childAgeGroup() {
        const age = Number($('childAge').value || 5);
        if (!Number.isFinite(age)) return 5;
        return Math.max(2, Math.min(16, Math.round(age)));
    }

    async function ses() {
        if (sesOk) return;
        const validation = updateParticipantState();
        if (!validation.ok) throw new Error(validation.message);
        const child = await apiJson(API.resolveChild, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                full_name: $('childName').value.trim(),
                age: childAgeGroup(),
                parent_name: $('childId').value.trim(),
                gender: $('childGender').value,
                disorder_type: $('disorderType').value.trim()
            })
        });
        backendChildId = child.id;
        backendReportUrl = API.childReportHtml(backendChildId);
        sesOk = true;
        await loadBackendHistory();
        show();
        try { await refreshReport(); } catch (_error) {}
    }

    async function ensureBackendWord(word) {
        return apiJson(API.ensureWord, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                text: word.ru,
                age_group: childAgeGroup(),
                target_sound: word.phoneme || null
            })
        });
    }

    async function handleRecord() {
        if (busy) return;
        if (rec && mr && mr.state === 'recording') {
            mr.stop();
            return;
        }
        const validation = updateParticipantState();
        if (!validation.ok) {
            err(validation.message);
            stat('ready', 'Заполните данные ребёнка', validation.message);
            return;
        }
        const incompleteIndex = nextIncompleteWordIndex(wi);
        if (incompleteIndex === -1) {
            stat('ready', 'Серия завершена', 'Все 15 слов записаны по 3 раза.');
            return;
        }
        if (incompleteIndex !== wi && attemptCountForWord() >= MAX_ATTEMPTS_PER_WORD) {
            wi = incompleteIndex;
            show();
        }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
            err('Браузер не поддерживает запись. Используйте Chrome, Edge, Firefox или Safari.');
            return;
        }
        busy = true;
        try {
            ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
            await ses();
            syncAttemptFromHistory();
            if (attemptCountForWord() >= MAX_ATTEMPTS_PER_WORD) {
                stopMediaStream();
                busy = false;
                err('Для слова "' + currentWordText() + '" уже сохранены 3 записи.');
                return;
            }
        } catch (error) {
            stopMediaStream();
            busy = false;
            err('Ошибка: ' + (error && error.message ? error.message : 'не удалось подготовить запись'));
            stat('ready', 'Готов к записи', 'Нажмите на микрофон, чтобы начать запись');
            return;
        }
        ch = [];
        let mimeType = '';
        if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) mimeType = 'audio/webm;codecs=opus';
        else if (MediaRecorder.isTypeSupported('audio/webm')) mimeType = 'audio/webm';
        else if (MediaRecorder.isTypeSupported('audio/mp4')) mimeType = 'audio/mp4';
        try {
            mr = mimeType ? new MediaRecorder(ms, { mimeType }) : new MediaRecorder(ms);
        } catch (error) {
            busy = false;
            err('Не удалось запустить запись: ' + (error && error.message ? error.message : 'ошибка MediaRecorder'));
            stopMediaStream();
            return;
        }
        mr.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) ch.push(event.data);
        };
        mr.onerror = () => {
            err('Ошибка записи аудио.');
            rec = false;
            busy = false;
            stopWave();
            stopMediaStream();
            stat('ready', 'Готов к записи', 'Нажмите на микрофон, чтобы начать запись');
        };
        mr.onstop = preparePendingRecording;
        mr.start();
        rec = true;
        busy = false;
        stat('rec', 'Идет запись...', 'Говорите четко. Нажмите ещё раз чтобы остановить.');
        realWave(ms);
        setTimeout(() => {
            if (mr && mr.state === 'recording') mr.stop();
        }, 4000);
    }

    async function preparePendingRecording() {
        rec = false;
        busy = true;
        stopWave();
        if (ac) {
            try { await ac.close(); } catch (_error) {}
        }
        ac = null;
        stat('ai', 'Подготовка WAV', 'Готовим запись к отправке.');
        const mime = (mr && mr.mimeType) ? mr.mimeType : 'audio/webm';
        const blob = new Blob(ch, { type: mime });
        if (!blob || blob.size === 0) {
            err('Запись получилась пустой. Попробуйте ещё раз.');
            busy = false;
            stat('ready', 'Готов к записи', 'Нажмите на микрофон, чтобы начать запись');
            stopMediaStream();
            return;
        }
        try {
            const wavBlob = await convertBlobToWav(blob);
            const url = URL.createObjectURL(wavBlob);
            const recording = { id: ++pendingRecordingId, blob: wavBlob, url, word: W[wi], wordIndex: wi, attempt: currentAttempt };
            pendingRecordings.push(recording);
            renderPendingRecordings();
            busy = false;
            advanceAfterLocalRecording(recording);
        } catch (error) {
            err('Не удалось подготовить WAV: ' + (error && error.message ? error.message : 'ошибка обработки аудио'));
            busy = false;
            stat('ready', 'Готов к записи', 'Нажмите на микрофон, чтобы начать запись');
        } finally {
            stopMediaStream();
        }
    }

    function advanceAfterLocalRecording(recording) {
        const attempts = attemptCountForWord(recording.word.ru);
        renderWordProgress();
        if (attempts < MAX_ATTEMPTS_PER_WORD) {
            currentAttempt = attempts + 1;
            updateAttemptText();
            stat('ready', 'Готов к записи', 'Запишите это же слово еще раз: попытка ' + currentAttempt + ' из ' + MAX_ATTEMPTS_PER_WORD + '.');
            return;
        }
        const nextIndex = nextIncompleteWordIndex(recording.wordIndex + 1);
        if (nextIndex !== -1) {
            wi = nextIndex;
            currentAttempt = Math.min(MAX_ATTEMPTS_PER_WORD, attemptCountForWord(W[wi].ru) + 1);
            show();
            stat('ready', 'Готов к записи', 'Слово "' + recording.word.ru + '" готово. Продолжайте запись следующего слова.');
            return;
        }
        currentAttempt = MAX_ATTEMPTS_PER_WORD;
        stat('ready', 'Серия записана', 'Все 15 слов записаны по 3 раза. Нажмите "Отправить все".');
    }

    function writeAscii(view, offset, value) {
        for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
    }

    function audioBufferToWav(buffer) {
        const channels = Math.max(1, buffer.numberOfChannels);
        const sampleRate = buffer.sampleRate;
        const frameCount = buffer.length;
        const bytesPerSample = 2;
        const blockAlign = channels * bytesPerSample;
        const dataSize = frameCount * blockAlign;
        const output = new ArrayBuffer(44 + dataSize);
        const view = new DataView(output);
        const channelData = [];
        for (let channel = 0; channel < channels; channel += 1) channelData.push(buffer.getChannelData(channel));
        writeAscii(view, 0, 'RIFF');
        view.setUint32(4, 36 + dataSize, true);
        writeAscii(view, 8, 'WAVE');
        writeAscii(view, 12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, channels, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * blockAlign, true);
        view.setUint16(32, blockAlign, true);
        view.setUint16(34, 16, true);
        writeAscii(view, 36, 'data');
        view.setUint32(40, dataSize, true);
        let offset = 44;
        for (let i = 0; i < frameCount; i += 1) {
            for (let channel = 0; channel < channels; channel += 1) {
                const sample = Math.max(-1, Math.min(1, channelData[channel][i] || 0));
                view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
                offset += bytesPerSample;
            }
        }
        return output;
    }

    async function convertBlobToWav(blob) {
        const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextCtor) throw new Error('браузер не поддерживает подготовку WAV');
        const context = new AudioContextCtor();
        try {
            const sourceBuffer = await blob.arrayBuffer();
            const audioBuffer = await context.decodeAudioData(sourceBuffer.slice(0));
            return new Blob([audioBufferToWav(audioBuffer)], { type: 'audio/wav' });
        } finally {
            try { await context.close(); } catch (_error) {}
        }
    }

    async function sendPendingRecordings() {
        if (busy || rec) return;
        if (pendingRecordings.length === 0) {
            err('Сначала запишите хотя бы один голос.');
            return;
        }
        const validation = updateParticipantState();
        if (!validation.ok) {
            err(validation.message);
            return;
        }
        const queue = [...pendingRecordings];
        busy = true;
        stat('ai', 'AI анализирует...', 'Отправляем ' + queue.length + ' записей в историю.');
        let uploaded = 0;
        try {
            await ses();
            for (const recording of queue) {
                if (!pendingRecordings.some((item) => item.id === recording.id)) continue;
                const backendWord = await ensureBackendWord(recording.word);
                const fd = new FormData();
                fd.append('child_id', String(backendChildId));
                fd.append('word_id', String(backendWord.id));
                fd.append('attempt_number', 'x' + Math.min(MAX_ATTEMPTS_PER_WORD, Math.max(1, recording.attempt)));
                fd.append('file', recording.blob, 'speech.wav');
                const response = await apiJson(API.uploadAudio, { method: 'POST', body: fd });
                removePendingRecording(recording.id);
                const analysis = response.analysis || {};
                sessionHistory.unshift({ word: recording.word.ru, audio: response.audio || {}, analysis });
                uploaded += 1;
                renderHistory();
                renderWordProgress();
                stat('ai', 'AI анализирует...', 'Отправлено ' + uploaded + ' из ' + queue.length + ' записей.');
            }
            await refreshReport();
            const nextIndex = nextIncompleteWordIndex(wi);
            if (nextIndex !== -1) {
                wi = nextIndex;
                show();
                stat('ready', 'Готов к записи', 'Отправлено ' + uploaded + ' записей. Можно продолжать сбор датасета.');
            } else {
                currentAttempt = MAX_ATTEMPTS_PER_WORD;
                stat('ready', 'Серия завершена', 'Отправлено ' + uploaded + ' записей. Все 15 слов готовы.');
            }
        } catch (error) {
            err('Ошибка: ' + (error && error.message ? error.message : 'неизвестная ошибка'));
            stat('ready', 'Готов к записи', pendingRecordings.length ? 'Оставшиеся записи можно отправить еще раз.' : 'Можно продолжать запись.');
        } finally {
            busy = false;
            renderPendingRecordings();
        }
    }

    function skipWord() {
        if (rec && mr && mr.state === 'recording') {
            mr.stop();
            return;
        }
        if (busy) return;
        const nextIndex = nextIncompleteWordIndex(wi + 1);
        if (nextIndex !== -1) {
            wi = nextIndex;
            currentAttempt = 1;
            show();
            return;
        }
        if (backendChildId) refreshReport().then(() => stat('ready', 'Серия завершена', 'История и общий отчет сохранены ниже.'));
        else err('Сначала запишите хотя бы одно слово, чтобы backend создал общий отчет.');
    }

    function playSound() {
        if (!('speechSynthesis' in window)) return;
        const word = W[wi] || {};
        const main = LANG === 'kk' ? (word.kk || word.ru) : (LANG === 'en' ? (word.en || word.ru) : word.ru);
        const utterance = new SpeechSynthesisUtterance(main);
        utterance.lang = LANG === 'kk' ? 'kk-KZ' : (LANG === 'en' ? 'en-US' : 'ru-RU');
        utterance.rate = 0.8;
        speechSynthesis.cancel();
        speechSynthesis.speak(utterance);
    }

    function bindParticipantFields() {
        ['childName', 'childAge', 'childId', 'childGender', 'disorderType'].forEach((id) => {
            const el = $(id);
            if (!el) return;
            const eventName = el.tagName === 'SELECT' ? 'change' : 'input';
            el.addEventListener(eventName, updateParticipantState);
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        show();
        renderHistory();
        renderWordProgress();
        updateParticipantState();
        bindParticipantFields();
        $('recordBtn')?.addEventListener('click', handleRecord);
        $('sendAudioBtn')?.addEventListener('click', sendPendingRecordings);
        $('discardRecordingBtn')?.addEventListener('click', () => {
            const latest = pendingRecordings[pendingRecordings.length - 1];
            if (latest) removePendingRecording(latest.id);
            stat('ready', 'Готов к записи', 'Нажмите на микрофон, чтобы начать запись');
        });
        $('pendingRecordingList')?.addEventListener('click', (event) => {
            const button = event.target.closest('[data-remove-pending]');
            if (!button || busy || rec) return;
            removePendingRecording(button.dataset.removePending);
        });
        $('playSoundBtn')?.addEventListener('click', playSound);
        $('skipWordBtn')?.addEventListener('click', skipWord);
    });
})();
