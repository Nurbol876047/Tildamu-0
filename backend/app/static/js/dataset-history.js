(function () {
    const list = document.getElementById('historyList');
    const empty = document.getElementById('historyEmpty');
    const totals = document.getElementById('historyTotals');
    const search = document.getElementById('historySearch');
    const refresh = document.getElementById('historyRefresh');

    function esc(value) {
        return String(value ?? '').replace(/[&<>"']/g, (char) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        }[char]));
    }

    function formatSize(bytes) {
        if (!bytes) return '0 KB';
        if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
        return (bytes / 1024 / 1024).toFixed(1) + ' MB';
    }

    function riskClass(risk) {
        if (risk === 'жоғары') return 'bg-red-100 text-red-700';
        if (risk === 'орташа') return 'bg-orange-soft/30 text-orange-700';
        return 'bg-mint/30 text-mint-dark';
    }

    async function load() {
        const params = new URLSearchParams({ limit: '500' });
        if (search && search.value.trim()) params.set('search', search.value.trim());
        const response = await fetch('/api/audio/history?' + params.toString());
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'Не удалось загрузить историю');
        render(data);
    }

    function render(data) {
        const items = data.items || [];
        empty.classList.toggle('hidden', items.length > 0);
        totals.innerHTML = [
            ['Детей', data.totals?.children || 0],
            ['Записей', data.totals?.recordings || 0],
            ['Объем', formatSize(data.totals?.bytes || 0)]
        ].map(([label, value]) => (
            '<div class="rounded-2xl bg-gray-50 p-4"><p class="text-xs uppercase tracking-widest text-gray-500 font-bold">' + label + '</p><p class="text-2xl font-bold text-gray-800">' + value + '</p></div>'
        )).join('');

        const grouped = new Map();
        items.forEach((item) => {
            const key = item.child_id + ':' + item.child_name;
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key).push(item);
        });

        list.innerHTML = Array.from(grouped.entries()).map(([key, records]) => {
            const first = records[0];
            const rows = records.map((item) => {
                const analysis = item.analysis_result || {};
                const risk = analysis.risk_level || '-';
                return '<div class="rounded-2xl border border-gray-100 bg-gray-50 p-4 space-y-3">'
                    + '<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">'
                    + '<div><p class="font-bold text-gray-800">' + esc(item.word) + ' · ' + esc(item.attempt_number) + '</p><p class="text-xs text-gray-500">' + esc(new Date(item.created_at).toLocaleString()) + '</p></div>'
                    + '<span class="self-start px-3 py-1 rounded-full text-xs font-bold ' + riskClass(risk) + '">' + esc(risk) + '</span>'
                    + '</div>'
                    + '<audio controls preload="metadata" src="' + esc(item.audio_url) + '" class="w-full"></audio>'
                    + '<div class="grid md:grid-cols-3 gap-2 text-xs text-gray-500">'
                    + '<span>Accuracy: <b>' + esc(analysis.accuracy || 0) + '%</b></span>'
                    + '<span>Размер: <b>' + esc(formatSize(item.file_size)) + '</b></span>'
                    + '<button data-delete="' + esc(item.id) + '" class="text-left font-bold text-red-500 hover:text-red-600">Удалить запись</button>'
                    + '</div></div>';
            }).join('');
            return '<article class="bg-white/80 border border-white/50 rounded-3xl shadow-lg p-6 space-y-4">'
                + '<div class="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">'
                + '<div><h2 class="text-2xl font-bold text-gray-800">' + esc(first.child_name) + '</h2><p class="text-sm text-gray-500">ID ' + esc(first.child_external_id) + ' · ' + esc(first.child_age) + ' лет · ' + esc(first.disorder_type) + '</p></div>'
                + '<span class="px-3 py-1 rounded-full bg-blue-50 text-blue-soft text-xs font-bold">' + records.length + ' записей</span>'
                + '</div>'
                + '<div class="grid lg:grid-cols-2 gap-3">' + rows + '</div>'
                + '</article>';
        }).join('');
    }

    list?.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-delete]');
        if (!button) return;
        if (!confirm('Удалить эту запись?')) return;
        const response = await fetch('/api/audio/' + button.dataset.delete, { method: 'DELETE' });
        if (!response.ok) alert('Не удалось удалить запись');
        await load();
    });

    refresh?.addEventListener('click', load);
    search?.addEventListener('input', () => {
        clearTimeout(search._timer);
        search._timer = setTimeout(load, 350);
    });
    document.addEventListener('DOMContentLoaded', load);
})();
