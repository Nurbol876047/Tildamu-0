export function FeatureCard({ href, title, description }) {
  return (
    <a href={href} className="block no-underline group">
      <div className="gradient-card-blue border-0 shadow-lg hover:shadow-xl transition-shadow h-full rounded-2xl p-6 space-y-4">
        <div className="w-14 h-14 rounded-2xl gradient-icon-blue flex items-center justify-center text-white font-bold">
          {title.slice(0, 1)}
        </div>
        <h3 className="text-xl font-semibold text-gray-800">{title}</h3>
        <p className="text-gray-600">{description}</p>
      </div>
    </a>
  );
}
