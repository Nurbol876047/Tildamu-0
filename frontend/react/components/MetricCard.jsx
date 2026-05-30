export function MetricCard({ label, value }) {
  return (
    <div className="bg-white rounded-2xl p-4 shadow-lg">
      <p className="text-2xl font-bold text-gray-800">{value}</p>
      <p className="text-sm text-gray-500">{label}</p>
    </div>
  );
}
