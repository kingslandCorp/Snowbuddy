// Centred and zoomed to take in all the resort areas, from the Scottish
// Highlands down to the Pyrenees and across to the Dolomites.
const WINDY_SRC =
  "https://embed.windy.com/embed2.html?lat=50&lon=5&zoom=4&level=surface&overlay=snowcover&menu=&message=&marker=&calendar=now&pressure=&type=map&location=coordinates&detail=&metricWind=default&metricTemp=default&radarRange=-1";

export function SnowHeatmap() {
  return (
    <div className="mx-auto mb-10 max-w-3xl overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-3">
        <h2 className="font-display text-lg tracking-wide text-slate-900">EUROPE SNOW OVERVIEW</h2>
      </div>

      <div className="relative aspect-[4/3] w-full sm:aspect-[16/9]">
        <iframe
          title="Europe snow depth map"
          src={WINDY_SRC}
          className="absolute inset-0 h-full w-full border-0"
          loading="lazy"
        />
      </div>

      <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-400">
        Live snow-depth map from Windy.com. Drag and zoom to explore.
      </p>
    </div>
  );
}
