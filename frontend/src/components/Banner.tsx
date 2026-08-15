// src/components/Banner.tsx

export default function Banner() {
  return (
    <div className="relative bg-gray-900 text-white py-20 px-6 overflow-hidden">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
        <div className="space-y-6 z-10">
          <span className="inline-block px-3 py-1 bg-rose-500 rounded-full text-xs font-semibold tracking-wide uppercase">
            Nouvelle Collection
          </span>
          <h1 className="text-4xl md:text-6xl font-extrabold leading-tight">
            Refresh Your <span className="text-rose-400">Skin</span>
          </h1>
          <p className="text-gray-300 text-lg md:text-xl">
            Découvrez notre gamme exclusive de soins du visage pour révéler votre éclat naturel.
          </p>
          <div className="flex gap-4">
            <button className="px-6 py-3 bg-rose-500 text-white font-semibold rounded-lg hover:bg-rose-600 transition">
              Acheter maintenant
            </button>
            <button className="px-6 py-3 border border-white text-white font-semibold rounded-lg hover:bg-white hover:text-gray-900 transition">
              En savoir plus
            </button>
          </div>
        </div>
        <div className="relative h-100 md:h-125 bg-gray-800 rounded-2xl overflow-hidden flex items-center justify-center">
            {/* Placeholder for Hero Image */}
            <p className="text-gray-500">Image Hero</p>
        </div>
      </div>
    </div>
  );
}