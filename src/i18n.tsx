import React, { useEffect, useState } from 'react';
import { tcDict, scDict, enDict } from './i18n-data';

export type Lang = 'zh-Hans' | 'zh-Hant' | 'en';
const KEY = 'portal-lang';
export function getLang(): Lang {
  const v = localStorage.getItem(KEY);
  return v === 'zh-Hant' || v === 'en' || v === 'zh-Hans' ? v : 'en';
}
function dictFor(lang: Lang) { return lang === 'en' ? enDict : lang === 'zh-Hant' ? tcDict : scDict; }

const originals = new WeakMap<Text, string>();
const lastApplied = new WeakMap<Text, string>();
const attrOriginals = new WeakMap<Element, Record<string, string>>();
let applying = false;

function translateText(original: string, lang: Lang): string {
  const dict = dictFor(lang);
  const trimmed = original.trim();
  if (!trimmed) return original;
  if (dict[trimmed]) return original.replace(trimmed, dict[trimmed]);
  let out = original;
  const keys = Object.keys(dict).filter((k) => k.length >= 4 && out.includes(k)).sort((a, b) => b.length - a.length);
  for (const k of keys) out = out.split(k).join(dict[k]);
  return out;
}

export function applyLanguage(lang: Lang) {
  if (applying) return;
  applying = true;
  try {
    document.documentElement.lang = lang;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p || p.closest('[data-no-translate], script, style, textarea')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
      const current = node.nodeValue ?? '';
      if (!originals.has(node) || (lastApplied.has(node) && current !== lastApplied.get(node))) originals.set(node, current);
      const next = translateText(originals.get(node)!, lang);
      lastApplied.set(node, next);
      if (current !== next) node.nodeValue = next;
    }
    document.querySelectorAll('[placeholder], [title], [aria-label]').forEach((el) => {
      if (el.closest('[data-no-translate]')) return;
      let store = attrOriginals.get(el);
      if (!store) { store = {}; attrOriginals.set(el, store); }
      for (const attr of ['placeholder', 'title', 'aria-label']) {
        const val = el.getAttribute(attr);
        if (val == null) continue;
        if (!(attr in store)) store[attr] = val;
        const next = translateText(store[attr], lang);
        if (val !== next) el.setAttribute(attr, next);
      }
    });
  } finally { applying = false; }
}

export function initLanguage() {
  let timer: number | undefined;
  const run = () => applyLanguage(getLang());
  const observer = new MutationObserver(() => {
    if (applying) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(run, 60);
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener('portal-lang-change', run);
  run();
}

export function LanguageSwitcher() {
  const [lang, setLang] = useState<Lang>(getLang());
  useEffect(() => { applyLanguage(lang); }, [lang]);
  return (
    <div data-no-translate className="lang-switcher" role="group" aria-label="Language">
      {([['zh-Hans', '简体'], ['zh-Hant', '繁體'], ['en', 'English']] as [Lang, string][]).map(([value, label]) => (
        <button
          key={value}
          type="button"
          className={lang === value ? 'lang-btn active' : 'lang-btn'}
          onClick={() => { localStorage.setItem(KEY, value); setLang(value); window.dispatchEvent(new Event('portal-lang-change')); }}
        >{label}</button>
      ))}
    </div>
  );
}
