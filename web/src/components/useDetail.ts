import { useEffect, useState } from "react";
import { api, ApiError } from "../api";

export type DetailState<T> =
  | { state: "loading" }
  | { state: "notFound" }
  | { state: "error"; message: string }
  | { state: "ok"; data: T };

/** Charge une fiche ; 404 → « Page introuvable », 503 → message d'indisponibilité (ENF-05). */
export function useDetail<T>(path: string): DetailState<T> {
  // Le résultat est rangé avec l'adresse qui l'a demandé : au changement d'adresse, l'ancienne
  // fiche n'est jamais présentée comme celle de la nouvelle adresse.
  const [stored, setStored] = useState<{ path: string; result: DetailState<T> }>({ path, result: { state: "loading" } });
  const setResult = (result: DetailState<T>) => setStored({ path, result });
  useEffect(() => {
    let cancelled = false;
    setResult({ state: "loading" });
    api<T>(path)
      .then((data) => !cancelled && setResult({ state: "ok", data }))
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) setResult({ state: "notFound" });
        else setResult({ state: "error", message: err instanceof ApiError ? err.message : "Une erreur est survenue." });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  return stored.path === path ? stored.result : { state: "loading" };
}
