"use strict";

// The colour, the language, the apps that go round the logo, and the list of the apps.

const root = document.documentElement;
const remembered = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Some browsers keep nothing for some sites.
  }
};
const remember = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch { /* It looks the same until the page is closed. */ }
};

const PALETTES = ["burgundy", "deep-purple", "sierra-blue", "pacific-blue", "alpine-green", "titanium", "copper"];
const scene = dotScenes(document.querySelector("#scene"), { isLamp: true, first: 0 });

function setPalette(name) {
  root.dataset.palette = PALETTES.includes(name) ? name : "burgundy";
  colorsChanged++;
  scene.redraw();
}

const languageButton = document.querySelector(".language");

function setLanguage(language) {
  root.lang = language;
  root.dataset.language = language;
  languageButton.setAttribute("aria-checked", String(language === "en"));
  languageButton.setAttribute("aria-label", language === "en" ? "Language: English" : "ভাষা: বাংলা");
  document.querySelector(".palette").setAttribute("aria-label", language === "en" ? "Change the colour" : "রং বদলান");
}

document.querySelector(".palette").addEventListener("click", () => {
  const next = PALETTES[(PALETTES.indexOf(root.dataset.palette) + 1) % PALETTES.length];
  remember("palette", next);
  setPalette(next);
});
languageButton.addEventListener("click", () => {
  const next = root.dataset.language === "bn" ? "en" : "bn";
  remember("language", next);
  setLanguage(next);
});
setPalette(remembered("palette"));
setLanguage(remembered("language") === "en" ? "en" : "bn");

/** The apps go round the moon of the logo. A tap gives them a push. */
function orbit(svg) {
  const [behind, before, moon] = ["#behind", "#before", "#moon"].map((name) => svg.querySelector(name));
  const icons = new Map();
  let angle = 0.6;
  let last = null;
  let pushed = -Infinity;

  function draw(time) {
    angle += min(0.1, time - (last ?? time)) * (0.45 + 5 * Math.exp(-max(0, time - pushed) * 1.4));
    last = time;
    moon.setAttribute("transform", `translate(0 ${(sin(time * 1.1) * 0.8).toFixed(2)})`);
    [...icons.values()].forEach((icon, i) => {
      const at = angle + i * TURN / icons.size;
      const near = sin(at);
      const side = near < 0 ? behind : before;
      if (icon.parentNode !== side) side.append(icon);
      icon.setAttribute("transform", `translate(${(cos(at) * 44).toFixed(2)} ${(near * 13).toFixed(2)}) rotate(14) scale(${(0.86 + near * 0.2).toFixed(3)})`);
    });
  }

  svg.addEventListener("click", () => { pushed = performance.now() / 1000; });
  if (!isStill) moving.add(draw);
  return (apps) => {
    for (const icon of icons.values()) icon.remove();
    icons.clear();
    for (const { name, icon } of apps) {
      const image = document.createElementNS("http://www.w3.org/2000/svg", "image");
      for (const [key, value] of Object.entries({ href: icon, x: -8, y: -8, width: 16, height: 16 })) image.setAttribute(key, value);
      icons.set(name, image);
    }
    draw(last ?? 0);
  };
}
const showInOrbit = orbit(document.querySelector("#orbit"));

// An app is every public repository whose GitHub page has the button "Get the app" (a.get) with an
// .apk from the releases behind it. So a new app comes here by itself as soon as its own page is live.
const OWNER = "marufndc15";
const SITE = `https://${OWNER}.github.io/`;
const list = document.querySelector(".folders");
const cardOf = (name) => [...list.children].find((card) => card.dataset.app === name);

const refreshOrbit = () => showInOrbit([...list.children].map((card) => ({ name: card.dataset.app, icon: card.querySelector("img").src })));

function show(name, page) {
  const address = `${SITE}${name}/`;
  const file = page.querySelector("a.get")?.getAttribute("href") ?? "";
  if (!file.startsWith(`https://github.com/${OWNER}/`) || !file.endsWith(".apk")) return;
  let card = cardOf(name);
  if (!card) {
    card = list.children[0].cloneNode(true);
    card.dataset.app = name;
    list.append(card);
  }
  const { palette } = page.documentElement.dataset;
  card.dataset.palette = PALETTES.includes(palette) ? palette : "titanium";
  const icon = new URL(page.querySelector("link[rel=icon]")?.getAttribute("href") ?? "icon.png", address).href;
  if (card.querySelector("img").src !== icon) card.querySelector("img").src = icon;
  card.querySelector("h3").textContent = page.title || name;
  const line = (language) => page.querySelector(`.tagline[lang=${language}]`)?.textContent;
  const any = page.querySelector(".tagline")?.textContent ?? page.querySelector("meta[name=description]")?.content ?? "";
  for (const language of ["bn", "en"]) card.querySelector(`p[lang=${language}]`).textContent = line(language) ?? any;
  card.querySelector(".load").href = file;
  card.querySelector(".more").href = address;
}

async function renew() {
  let names;
  try {
    const answer = await fetch(`https://api.github.com/users/${OWNER}/repos?sort=created&direction=asc&per_page=100`);
    if (!answer.ok) throw new Error(String(answer.status));
    names = (await answer.json()).filter((repo) => repo.has_pages && repo.name !== `${OWNER}.github.io`).map((repo) => repo.name);
    remember("apps", JSON.stringify(names));
  } catch {
    // GitHub answers only 60 times an hour to one network: then the list of the last visit does.
    names = JSON.parse(remembered("apps") ?? "[]");
  }
  const known = [...list.children].map((card) => card.dataset.app);
  const pages = await Promise.all([...new Set([...known, ...names])].map(async (name) => {
    try {
      const answer = await fetch(`${SITE}${name}/`);
      return [name, answer.ok ? new DOMParser().parseFromString(await answer.text(), "text/html") : null, answer.status];
    } catch {
      return [name, null, 0]; // No internet: the card stays as it is.
    }
  }));
  for (const [name, page, status] of pages) {
    if (page) show(name, page);
    else if (status === 404 && list.children.length > 1) cardOf(name)?.remove();
  }
  refreshOrbit();
}
refreshOrbit();
renew();
