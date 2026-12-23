import { useEffect, useState } from "react";

type ApiState = "chargement" | "ok" | "base indisponible" | "API injoignable";

export function HomePage() {
  const [api, setApi] = useState<ApiState>("chargement");

  useEffect(() => {
    fetch("/api/health")
      .then((res) => setApi(res.ok ? "ok" : "base indisponible"))
      .catch(() => setApi("API injoignable"));
  }, []);

  return (
    <section>
      <h1>Suivez vos animes, épisode par épisode</h1>
      <p>Les saisons sont regroupées en séries pour un suivi simple.</p>
      <p className="muted">État du service : {api}</p>
    </section>
  );
}
