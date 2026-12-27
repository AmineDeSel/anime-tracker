import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

/**
 * Génère /sw.js au build (ENF-04), sans dépendance : la liste des fichiers de l'application
 * (« coquille ») et un numéro de version tiré de leur contenu. Rien n'est généré en dev,
 * où le service worker n'est pas enregistré.
 */
export function serviceWorker(): Plugin {
  return {
    name: "anime-tracker-sw",
    apply: "build",
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      const shell = ["/index.html", "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png", ...files.filter((f) => f !== "index.html").map((f) => `/${f}`)];
      const template = readFileSync(new URL("./sw-template.js", import.meta.url), "utf8");
      const hash = createHash("sha256").update(template);
      for (const f of files.sort()) {
        const item = bundle[f]!;
        hash.update(f).update(item.type === "chunk" ? item.code : item.source);
      }
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: template.replace('"__VERSION__"', JSON.stringify(hash.digest("hex").slice(0, 12)))
          .replace("__SHELL__;", `${JSON.stringify([...new Set(shell)])};`),
      });
    },
  };
}
