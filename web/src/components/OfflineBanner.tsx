import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Bandeau affiché quand l'appareil n'a plus de connexion (application installée, ENF-04). */
export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  if (online) return null;
  return (
    <p className="offline-banner" role="status">
      Vous êtes hors ligne. L'application a besoin d'Internet pour afficher et enregistrer votre suivi.
    </p>
  );
}
