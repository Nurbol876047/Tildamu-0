(function () {
    if (!window.React || !window.ReactDOM) return;

    const e = window.React.createElement;

    function MetricCard({ label, value, tone }) {
        return e('div', { className: 'bg-white rounded-2xl p-4 shadow-lg hidden md:block ' + (tone || '') },
            e('p', { className: 'text-2xl font-bold text-gray-800' }, value),
            e('p', { className: 'text-sm text-gray-500' }, label)
        );
    }

    function FeatureCard({ href, gradient, iconGradient, title, description, linkText }) {
        return e('a', { href, className: 'block no-underline group' },
            e('div', { className: gradient + ' border-0 shadow-lg hover:shadow-xl transition-shadow cursor-pointer h-full rounded-2xl p-6 space-y-4' },
                e('div', { className: 'w-14 h-14 rounded-2xl ' + iconGradient + ' flex items-center justify-center text-white font-bold' }, title.slice(0, 1)),
                e('h3', { className: 'text-xl font-semibold text-gray-800' }, title),
                e('p', { className: 'text-gray-600' }, description),
                e('div', { className: 'flex items-center gap-2 text-blue-soft' }, e('span', { className: 'text-sm' }, linkText))
            )
        );
    }

    function mountHomeStats() {
        const root = document.getElementById('react-home-stats');
        if (!root) return;
        const children = root.dataset.children || '0';
        const audio = root.dataset.audio || '0';
        const analysis = root.dataset.analysis || '0';
        const accuracy = root.dataset.accuracy || '0';
        window.ReactDOM.createRoot(root).render(
            e('div', null,
                e('div', { className: 'absolute -bottom-4 -left-4' },
                    e(MetricCard, { label: 'Детей в системе', value: children, tone: '' })
                ),
                e('div', { className: 'absolute -top-4 -right-4' },
                    e(MetricCard, { label: 'Анализов проведено', value: analysis, tone: '' })
                ),
                e('div', { className: 'absolute bottom-20 -right-8' },
                    e(MetricCard, { label: 'Аудиозаписей', value: audio, tone: '' })
                ),
                e('div', { className: 'absolute top-20 -left-8' },
                    e(MetricCard, { label: 'Средняя точность', value: accuracy + '%', tone: '' })
                )
            )
        );
    }

    function mountFeatureGrid() {
        const root = document.getElementById('react-feature-grid');
        if (!root) return;
        const features = [
            ['/', 'gradient-card-blue', 'gradient-icon-blue', 'AI Диагностика', 'Запись речи и автоматический анализ произношения.', 'Начать'],
            ['/results', 'gradient-card-green', 'gradient-icon-green', 'Результаты', 'Общие отчеты, accuracy, риски и рекомендации.', 'Посмотреть'],
            ['/recommendations', 'gradient-card-orange', 'gradient-icon-orange', 'Упражнения', 'Домашняя практика и следующие действия.', 'Открыть'],
            ['/therapist', 'gradient-card-purple', 'gradient-icon-purple', 'Панель логопеда', 'Карточки детей, история записей и прогресс.', 'Перейти']
        ];
        window.ReactDOM.createRoot(root).render(
            e('div', { className: 'grid md:grid-cols-2 lg:grid-cols-4 gap-6' },
                features.map(([href, gradient, iconGradient, title, description, linkText]) => (
                    e(FeatureCard, { key: title, href, gradient, iconGradient, title, description, linkText })
                ))
            )
        );
    }

    document.addEventListener('DOMContentLoaded', () => {
        mountHomeStats();
        mountFeatureGrid();
    });
})();
