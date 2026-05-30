(function () {
    const config = window.TILDAMU_DIAGNOSIS || {};
    const W = config.words || [];
    const LANG = config.lang || 'ru';
    const API_BASE = (config.apiBase || '/api').replace(/\/$/, '');
    const API = {
        resolveChild: API_BASE + '/children/resolve',
        ensureWord: API_BASE + '/words/ensure',
        uploadAudio: API_BASE + '/audio/upload'
    };

    let wi = 0;
    let rec = false;
    let busy = false;
    let child = null;
    let mr = null;
    let ms = null;
    let chunks = [];
    let wt = null;
    const $ = (id) => document.getElementById(id);
    const bars = document.querySelectorAll('.waveform-bar');

    function show() {
        const word = W[wi];
        if (!word) return;
        $('currentWord').textContent = word.ru || '';
        const alt = LANG === 'kk' ? (word.kk || word.ru || '') : (LANG === 'en' ? (word.en || word.ru || '') : (word.kk || word.ru || ''));
        $('currentWordAlt').textContent = '(' + alt + ')';
        $('wordResult').classList.add('hidden');
    }

    function stat(mode, title, hint) {
        $('statusText').textContent = title;
        $('hintText').textContent = hint;
        if (mode === 'ready') {
            $('statusDot').className = 'w-3 h-3 rounded-full bg-green-500';
            $('recordBtn').className = 'w-32 h-32 rounded-full flex items-center justify-center shadow-2xl gradient-record-btn transition-all duration-300 transform hover:scale-105 active:scale-95 text-white';
            $('micIcon').classList.remove('hidden');
            $('stopIcon').classList.add('hidden');
        }
        if (mode === 'rec') {
            $('statusDot').className = 'w-3 h-3 rounded-full bg-red-500 animate-pulse';
            $('recordBtn').className = 'w-32 h-32 rounded-full flex items-center justify-center shadow-2xl gradient-record-btn-active animate-pulse-soft transition-all duration-300 text-white';
            $('micIcon').classList.add('hidden');
            $('stopIcon').classList.remove('hidden');
        }
        if (mode === 'ai') {
            $('statusDot').className = 'w-3 h-3 rounded-full bg-yellow-500 animate-pulse';
            $('recordBtn').className = 'w-32 h-32 rounded-full flex items-center justify-center shadow-2xl gradient-record-btn opacity-50 transition-all duration-300 text-white';
            $('micIcon').classList.remove('hidden');
            $('stopIcon').classList.add('hidden');
        }
    }

    function err(message) {
        $('micErrorText').textContent = message;
        $('micError').classList.remove('hidden');
        setTimeout(() => $('micError').classList.add('hidden'), 8000);
    }

    function stopWave() {
        clearInterval(wt);
        bars.forEach((bar) => {
            bar.style.height = '20%';
            bar.style.background = '#E5E7EB';
        });
    }

    function realWave() {
        wt = setInterval(() => {
            if (!rec) return;
            bars.forEach((bar) => {
                bar.style.height = Math.max(15, Math.random() * 100) + '%';
                bar.style.background = 'linear-gradient(to top,#7FB3D5,#A8E6CF)';
            });
        }, 80);
    }

    function stopMediaStream() {
        if (!ms) return;
        ms.getTracks().forEach((track) => track.stop());
        ms = null;
    }

    function formatDetail(detail) {
        if (!detail) return '';
        if (typeof detail === 'string') return detail;
        if (Array.isArray(detail)) return detail.map(formatDetail).filter(Boolean).join('; ');
        return detail.msg || detail.message || JSON.stringify(detail);
    }

    async function apiJson(url, options = {}) {
        const response = await fetch(url, options);
        let data = {};
        try { data = await response.json(); } catch (_error) {}
        if (!response.ok) throw new Error(formatDetail(data.detail) || data.message || 'Backend error: ' + response.status);
        return data;
    }

    function age() {
        const value = Number($('childAge').value || 5);
        return Number.isFinite(value) ? Math.max(2, Math.min(16, Math.round(value))) : 5;
    }

    async function ensureChild() {
        if (child) return child;
        const name = $('childName').value.trim() || 'Ребенок';
        child = await apiJson(API.resolveChild, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                full_name: name,
                age: age(),
                parent_name: 'diagnosis',
                gender: null,
                disorder_type: 'диагностика'
            })
        });
        return child;
    }

    async function ensureWord(word) {
        return apiJson(API.ensureWord, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: word.ru, age_group: age(), target_sound: null })
        });
    }

    async function handleRecord() {
        if (busy) return;
        if (rec && mr && mr.state === 'recording') {
            mr.stop();
            return;
        }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
            err('Браузер не поддерживает запись. Используйте Chrome, Edge, Firefox или Safari.');
            return;
        }
        try {
            ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        } catch (error) {
            err('Ошибка микрофона: ' + (error && error.message ? error.message : 'неизвестная ошибка'));
            return;
        }
        chunks = [];
        let mimeType = '';
        if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) mimeType = 'audio/webm;codecs=opus';
        else if (MediaRecorder.isTypeSupported('audio/webm')) mimeType = 'audio/webm';
        else if (MediaRecorder.isTypeSupported('audio/mp4')) mimeType = 'audio/mp4';
        mr = mimeType ? new MediaRecorder(ms, { mimeType }) : new MediaRecorder(ms);
        mr.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) chunks.push(event.data);
        };
        mr.onstop = upload;
        mr.start();
        rec = true;
        stat('rec', 'Идет запись...', 'Говорите четко. Нажмите ещё раз чтобы остановить.');
        realWave();
        setTimeout(() => {
            if (mr && mr.state === 'recording') mr.stop();
        }, 4000);
    }

    async function upload() {
        rec = false;
        busy = true;
        stopWave();
        stat('ai', 'AI анализирует...', 'Анализируем произношение...');
        const mime = (mr && mr.mimeType) ? mr.mimeType : 'audio/webm';
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: mime });
        if (!blob || blob.size === 0) {
            busy = false;
            stopMediaStream();
            err('Запись получилась пустой. Попробуйте ещё раз.');
            stat('ready', 'Готов к записи', 'Нажмите на микрофон чтобы начать запись');
            return;
        }
        try {
            const currentChild = await ensureChild();
            const currentWord = await ensureWord(W[wi]);
            const fd = new FormData();
            fd.append('child_id', String(currentChild.id));
            fd.append('word_id', String(currentWord.id));
            fd.append('attempt_number', 'x1');
            fd.append('file', blob, 'speech.' + ext);
            const result = await apiJson(API.uploadAudio, { method: 'POST', body: fd });
            await done(result);
        } catch (error) {
            err('Ошибка: ' + (error && error.message ? error.message : 'неизвестная ошибка'));
            stat('ready', 'Готов к записи', 'Попробуйте ещё раз');
        } finally {
            busy = false;
            stopMediaStream();
        }
    }

    async function done(result) {
        const score = (result.analysis && result.analysis.accuracy) || 0;
        $('wordResultText').textContent = W[wi].ru + ': ' + score + '/100';
        $('wordResult').classList.remove('hidden');
        if (wi < W.length - 1) {
            stat('ready', 'Готов к записи', 'Переходим к следующему слову.');
            setTimeout(() => {
                wi += 1;
                show();
            }, 1000);
            return;
        }
        stat('ai', 'Формируем отчёт...', 'Собираем AI-диагностику...');
        window.location.href = '/results?child_id=' + encodeURIComponent(child.id);
    }

    function skipWord() {
        if (rec || busy) return;
        if (wi < W.length - 1) {
            wi += 1;
            show();
            return;
        }
        window.location.href = child ? '/results?child_id=' + encodeURIComponent(child.id) : '/results';
    }

    function playSound() {
        if (!('speechSynthesis' in window)) return;
        const utterance = new SpeechSynthesisUtterance(W[wi].ru);
        utterance.lang = 'ru-RU';
        utterance.rate = 0.8;
        speechSynthesis.cancel();
        speechSynthesis.speak(utterance);
    }

    document.addEventListener('DOMContentLoaded', () => {
        show();
        $('recordBtn')?.addEventListener('click', handleRecord);
        $('playSoundBtn')?.addEventListener('click', playSound);
        $('skipWordBtn')?.addEventListener('click', skipWord);
    });
})();
