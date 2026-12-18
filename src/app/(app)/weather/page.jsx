"use client";

import { Loading } from "@/components/ui/Loader";
import { BackButton } from "@/components/ui/BackButton";
import { WeatherTop } from "@/features/weather/WeatherTop";
import { useWeather } from "@/features/weather/useWeather";
import { getPlace } from "@/features/weather/weather";
import { t as tr } from "@/lib/i18n";
import { useT } from "@/features/i18n/LangProvider";

// Hava durumu tam sayfa (ana sayfadaki Hava kutusu açar). 2026-11-22'den beri ana sayfayla aynı açık tema ve aynı Hava kutusu (WeatherTop, WxPanel).
export default function WeatherPage() {
  useT();
  const { w, refresh } = useWeather();
  const place = getPlace();
  if (w?.today) return <WeatherTop key={w.place || place.name} w={w} refresh={refresh} />;
  return (
    <main className="iph iph-page acik sahne-pg hv-kg dz dzp">
      <header className="iph-hd">
        <BackButton href="/" />
        <h1 className="iph-date sahne-t">
          <b>{tr("Hava")}</b>
          <small>{place.name}</small>
        </h1>
      </header>
      <Loading className="py-8" />
    </main>
  );
}
