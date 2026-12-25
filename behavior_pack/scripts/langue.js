import { EN } from "./anglais.js";

/** Les textes sont écrits en français dans le code ; `anglais.js` donne leur traduction. Une seule langue par monde. */
let langue = "fr";
export const estAnglais = () => langue === "en";
export const parle = (l) => { langue = l === "en" ? "en" : "fr"; };

const pose = (t, v) => t.replace(/\{(\d+)\}/g, (_, i) => String(v[i]));

/**
 * T("texte") ou T`texte ${valeur}`. Un texte sans traduction reste en français.
 * @param {string | TemplateStringsArray} t
 * @param {...any} v
 * @returns {string}
 */
export function T(t, ...v) {
  if (typeof t === "string") return langue === "en" ? EN[t] ?? t : t;
  const cle = t.reduce((s, m, i) => `${s}{${i - 1}}${m}`);
  return pose(langue === "en" ? EN[cle] ?? cle : cle, v);
}

/** Une expression par langue : ce que null comprend. */
export const deux = (fr, en) => {
  const r = () => (langue === "en" ? en : fr);
  return { test: (/** @type {string} */ n) => r().test(n), exec: (/** @type {string} */ n) => r().exec(n) };
};
