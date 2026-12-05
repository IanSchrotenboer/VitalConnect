// Functionele test van de preview: elke hoofdhandeling geeft de juiste uitkomst (niet alleen "geen fout").
// Draai: node tests/functioneel-preview.mjs
// Controleert Vandaag (ringen, percentages, motivatie), aanpassen (ringen, tegels, herstel), detail (periodes),
// profiel (naam, thema), training (loggen, bewerken, verwijderen, importeren, filters), slaap, gezondheid,
// opslag na herladen en uitloggen. Elke mislukte verwachting komt in de lijst; aan het eind: geslaagd of de lijst.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(execSync("npm root -g").toString().trim() + "/playwright");
const URL = "file://" + path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../prototype/index.html");
const KEY = "vitalconnect.preview.v1";
const fouten = [];
const verwacht = (ok, wat) => { if (!ok) fouten.push(wat); };

const browser = await chromium.launch();
async function start(opslag, opties = {}) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, ...opties });
  const p = await ctx.newPage();
  p.setDefaultTimeout(3000);
  p.on("pageerror", (e) => fouten.push(`JavaScript-fout: ${e.message}`));
  p.on("dialog", (d) => { fouten.push(`onverwachte dialoog: ${d.message()}`); d.dismiss(); });
  await p.goto(URL);
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(opslag)]);
  await p.reload();
  await p.evaluate(() => document.getElementById("splash")?.remove());
  await p.waitForTimeout(400);
  return p;
}
const zichtbaar = (p, sel) => p.locator(sel).first().isVisible().catch(() => false);
const terug = async (p) => { await p.locator("[data-act=back]:visible").first().click().catch(() => {}); await p.waitForTimeout(100); };
const naarKoppelingen = async (p) => { await p.click("[data-tab=today]"); await p.click("[data-act=settings]"); await p.click("[data-ptab=conn]"); };

// ---------- Vandaag ----------
{
  const p = await start({ onb: null, prof: { name: "Ian" } });
  const r = await p.evaluate(() => {
    const rings = __vc.state().rings.filter((id) => __vc.goal(id) && !__vc.MI[id].lo).slice(0, 3);
    const fr = rings.map((id) => __vc.today(id) / __vc.goal(id));
    const pcts = [...document.querySelectorAll("#v-today .leg .pc")].map((e) => e.textContent);
    // Alleen beweging kun je vandaag nog bijsturen; staat alleen slaap open, dan kijkt de zin vooruit naar vanavond
    const openRings = rings.map((id, i) => [id, fr[i]]).filter((x) => x[1] < 1);
    const open = openRings.filter((x) => __vc.MI[x[0]].cat === "act").sort((a, b) => b[1] - a[1])[0];
    const nacht = !open && openRings.some((x) => x[0] === "sleep" || x[0] === "sscore");
    return {
      n: rings.length, cirkels: document.querySelectorAll("#v-today .rp").length, pcts,
      verwachtPcts: fr.map((f) => Math.round(f * 100) + "%"),
      motivatie: document.querySelector("#v-today .mot span")?.textContent ?? "",
      open: open ? __vc.MI[open[0]].n.toLowerCase() : null, nacht,
      herstel: document.querySelector("#v-today .hadv")?.textContent ?? "",
      letOpKleur: (() => { const d = [...document.querySelectorAll("#v-today .hl .dot")][0]; return d ? getComputedStyle(d).backgroundColor : ""; })(),
      groet: document.querySelector("#v-today h1")?.textContent ?? "",
      tegelKleur: getComputedStyle(document.querySelector("#v-today .dtile")).backgroundColor,
      inTegels: rings.some((id) => document.querySelector(`#v-today [data-open="${id}"]`)),
    };
  });
  verwacht(r.n === 3 && r.cirkels === 3, `Vandaag: 3 ringen verwacht, ${r.cirkels} getekend`);
  verwacht(JSON.stringify(r.pcts) === JSON.stringify(r.verwachtPcts), `Vandaag: percentages ${r.pcts} ≠ ${r.verwachtPcts}`);
  verwacht(r.open ? r.motivatie.includes(r.open) : r.nacht ? r.motivatie.startsWith("Vanavond op tijd naar bed") : r.motivatie.includes("gehaald"),
    `Vandaag: motivatie "${r.motivatie}" past niet bij de open ringen (beweging: ${r.open}, alleen slaap: ${r.nacht})`);
  verwacht(!/^Een signaal|^Eén signaal/.test(r.herstel) || r.herstel === "", `Herstel: advies noemt niet welk signaal afwijkt: "${r.herstel}"`);
  verwacht(!/rgb\(255, 244, 224\)|rgb\(46, 39, 23\)/.test(r.letOpKleur), `Herstel: statusstip heeft een achtergrondkleur (${r.letOpKleur})`);
  verwacht(r.groet.includes("Ian"), `Vandaag: begroeting zonder naam ("${r.groet}")`);
  verwacht(r.tegelKleur === "rgb(255, 255, 255)", `Vandaag licht: ringtegel niet wit (${r.tegelKleur})`);
  verwacht(!r.inTegels, "Vandaag: een metric uit de ringen staat ook als tegel");

  // Vernieuwen: bezig, daarna bijgewerkt
  await p.click("#syncBtn");
  const bezig = await p.textContent("#v-today .upd");
  verwacht(/Bijwerken/.test(bezig), `Vernieuwen: geen "Bijwerken…" (${bezig})`);
  await p.waitForTimeout(1800);
  verwacht(/Bijgewerkt om/.test(await p.textContent("#v-today .upd")), "Vernieuwen: daarna geen \"Bijgewerkt om\"");

  // Detail met periodes
  const eerste = await p.getAttribute("#v-today [data-open]:not([data-open=herstel])", "data-open");
  await p.click(`#v-today [data-open="${eerste}"]`);
  verwacht(await zichtbaar(p, "#v-detail"), "Detail: scherm opent niet");
  for (const d of [7, 30, 90, 365]) {
    await p.click(`[data-per="${d}"]`);
    const ok = await p.evaluate((d) => __vc.period() === d && document.querySelector(`[data-per="${d}"]`).getAttribute("aria-pressed") === "true", d);
    verwacht(ok, `Detail: periode ${d} wordt niet gekozen`);
  }
  verwacht(await p.locator("#v-detail details.uk").count() > 0, "Detail: uitleg over je lichaam ontbreekt");
  await terug(p);
  verwacht(await zichtbaar(p, "#v-today"), "Detail: terug gaat niet naar Vandaag");

  // Aanpassen: ring weg en terug, herstel uit
  await p.click("[data-act=edit]");
  const weg = await p.getAttribute("[data-rdel]", "data-rdel");
  await p.click(`[data-rdel="${weg}"]`);
  verwacht(await p.evaluate((id) => !__vc.state().rings.includes(id), weg), "Aanpassen: ring weghalen werkt niet");
  await p.click(`[data-radd="${weg}"]`);
  verwacht(await p.evaluate((id) => __vc.state().rings.includes(id), weg), "Aanpassen: ring toevoegen werkt niet");
  await p.uncheck("[data-lay=herstel]");
  await p.click("[data-act=done]");
  verwacht(!(await p.evaluate(() => !!document.querySelector("#v-today .herst"))), "Aanpassen: herstel uitzetten haalt de tegel niet weg");
  await p.click("[data-act=edit]"); await p.check("[data-lay=herstel]"); await p.click("[data-act=done]");

  // Profiel: naam en thema
  await p.click("[data-act=settings]");
  await p.fill("#p-name", "Fleur"); await p.dispatchEvent("#p-name", "change");
  await p.click("[data-act=psave]").catch(() => {});
  await terug(p);
  verwacht((await p.textContent("#v-today h1")).includes("Fleur"), "Profiel: nieuwe naam niet in de begroeting");
  await p.click("[data-act=settings]");
  await p.click('[data-theme-set="dark"]');
  const donker = await p.evaluate(() => document.documentElement.dataset.theme);
  await terug(p);
  const tegelDonker = await p.evaluate(() => { const c = getComputedStyle(document.querySelector("#v-today .dtile")); return c.backgroundColor + " / " + c.borderTopColor; });
  // Ontwerp G: diep salie met een fijne rand op OLED-zwart
  verwacht(donker === "dark" && tegelDonker === "rgb(15, 29, 25) / rgb(29, 48, 41)", `Thema donker: ${donker}, tegel ${tegelDonker}`);
  // Procenten in de hoofdtegel: eigen kolom, verticaal gecentreerd naast elk doel, tekst in het midden
  const pc = await p.evaluate(() => [...document.querySelectorAll("#v-today .leg li")].map((li) => {
    const a = li.getBoundingClientRect(), e = li.querySelector(".pc"), b = e.getBoundingClientRect();
    return { mid: Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2), x: Math.round(b.right), align: getComputedStyle(e).textAlign };
  }));
  verwacht(pc.length > 0 && pc.every((r) => r.mid <= 2 && r.align === "center" && r.x === pc[0].x),
    `Procenten niet gecentreerd naast de doelen: ${JSON.stringify(pc)}`);

  // Opslag blijft na herladen
  await p.reload(); await p.evaluate(() => document.getElementById("splash")?.remove()); await p.waitForTimeout(300);
  const na = await p.evaluate(() => ({ naam: __vc.state().prof.name, thema: __vc.state().theme }));
  verwacht(na.naam === "Fleur" && na.thema === "dark", `Herladen: naam/thema niet bewaard (${JSON.stringify(na)})`);

  // Slaap en Gezondheid
  await p.click("[data-tab=sleep]");
  verwacht(/Slaap/.test(await p.textContent("#v-sleep")), "Slaap: tabblad is leeg");
  await p.click("[data-tab=health]");
  verwacht((await p.locator("#v-health [data-open]").count()) > 3, "Gezondheid: te weinig statistieken");

  // Uitloggen
  await p.click("[data-tab=today]"); await p.click("[data-act=settings]");
  await p.click("[data-act=logout]");
  verwacht(await zichtbaar(p, "#v-auth"), "Uitloggen: inlogscherm verschijnt niet");
  await p.context().close();
}

// ---------- Training ----------
{
  const p = await start({ onb: null, prof: { birth: "1991-04-18", sex: "male" } });
  await p.click("[data-tab=training]");
  const voor = await p.evaluate(() => __vc.visibleWk().list.length);

  // Loggen
  await p.click("[data-act=wnew]");
  await p.click("[data-wsport=cycling]");
  await p.fill("#wtitle", "Testrit"); await p.fill("#wh", "1"); await p.fill("#wm", "5"); await p.fill("#wkm", "32,5"); await p.fill("#wavg", "140");
  await p.click("[data-act=wsave]");
  const gelogd = await p.evaluate(() => __vc.state().wk.find((w) => w.title === "Testrit"));
  verwacht(gelogd && gelogd.sport === "cycling" && gelogd.dur === 3900 && Math.round(gelogd.dist) === 32500 && gelogd.avg === 140,
    `Loggen: verkeerde waarden ${JSON.stringify(gelogd)}`);
  verwacht((await p.textContent("#v-training")).includes("Testrit"), "Loggen: training staat niet in de lijst");
  verwacht(await p.evaluate(() => __vc.visibleWk().list.length) === voor + 1, "Loggen: aantal trainingen klopt niet");

  // Bewerken
  await p.click(`[data-wk="${gelogd.id}"]`);
  await p.click("[data-act=wedit]");
  await p.fill("#wm", "20"); await p.click("[data-act=wsave]");
  verwacht(await p.evaluate((id) => __vc.state().wk.find((w) => w.id === id)?.dur, gelogd.id) === 4800, "Bewerken: duur niet aangepast");
  verwacht(await p.evaluate(() => __vc.state().wk.filter((w) => w.title === "Testrit").length) === 1, "Bewerken: training dubbel opgeslagen");

  // Verwijderen (met bevestiging in het scherm)
  await p.click(`[data-wk="${gelogd.id}"]`);
  await p.click("[data-act=wdel]"); await p.click("[data-act=wdelok]");
  verwacht(await p.evaluate((id) => !__vc.state().wk.some((w) => w.id === id), gelogd.id), "Verwijderen: training staat er nog");

  // Importeren: twee Strava-trainingen met dezelfde naam blijven twee trainingen
  const strava = JSON.stringify([
    { id: 101, name: "Ochtendloop", sport_type: "Run", start_date: "2026-11-20T06:30:00Z", elapsed_time: 2700, distance: 8000 },
    { id: 102, name: "Ochtendloop", sport_type: "Run", start_date: "2026-11-21T06:30:00Z", elapsed_time: 2400, distance: 7000 },
  ]);
  await p.click("[data-act=wimp]").catch(() => {});
  await p.setInputFiles("#wfile", [{ name: "strava.json", mimeType: "application/json", buffer: Buffer.from(strava) }]);
  await p.waitForTimeout(400);
  verwacht(/2 trainingen gevonden/.test(await p.textContent("#v-detail")), "Importeren: niet 2 trainingen gevonden");
  await p.click("[data-act=wsaveimp]");
  verwacht(await p.evaluate(() => __vc.state().wk.filter((w) => w.title === "Ochtendloop").length) === 2, "Importeren: niet beide trainingen opgeslagen");
  // Nog een keer importeren: bijwerken, niet verdubbelen
  await p.click("[data-act=wimp]").catch(() => {});
  await p.setInputFiles("#wfile", [{ name: "strava.json", mimeType: "application/json", buffer: Buffer.from(strava) }]);
  await p.waitForTimeout(300); await p.click("[data-act=wsaveimp]");
  verwacht(await p.evaluate(() => __vc.state().wk.filter((w) => w.title === "Ochtendloop").length) === 2, "Importeren: opnieuw importeren verdubbelt");

  // Filters
  await naarKoppelingen(p);
  await p.click('[data-wmin="20"]');
  verwacht(await p.evaluate(() => __vc.visibleWk().list.every((w) => w.sport !== "walking" || w.dur >= 1200 || w.source === "manual" || w.source === "file")),
    "Filter 20 min: kortere wandelingen tellen nog mee");
  await p.check("[data-ntf=wlight]");
  verwacht(await p.evaluate(() => { const lim = __vc.hrLimit(); return __vc.visibleWk().list.every((w) => w.sport !== "walking" || w.source === "manual" || w.source === "file" ||
    (w.avg != null && lim != null ? w.avg >= lim : w.dist == null || w.dist / w.dur * 3.6 >= 4)); }), "Filter licht: lichte wandelingen tellen nog mee");
  for (const [k, ok] of [["health_connect", (w) => w.source !== "google_health"], ["google_health", (w) => w.source !== "health_connect" && w.origin !== "HEALTH_CONNECT"]]) {
    await p.click(`[data-wsrc="${k}"]`);
    verwacht(await p.evaluate((src) => __vc.visibleWk().list.every((w) => w.source === "manual" || w.source === "file" ||
      (src === "health_connect" ? w.source === "health_connect" : w.source === "google_health" && w.origin !== "HEALTH_CONNECT")), k), `Bron ${k}: verkeerde trainingen`);
  }
  await p.click('[data-wsrc="auto"]');
  verwacht(await p.evaluate(() => __vc.state().wsrc === "auto" && __vc.state().wmin === 20 && __vc.state().wlight === true), "Filters: keuzes niet bewaard");
  await terug(p); await p.click("[data-tab=training]");
  const noot = await p.evaluate(() => [...document.querySelectorAll("#v-training .gl")].map((e) => e.textContent).find((t) => t.startsWith("Verborgen")) ?? "");
  verwacht(/^Verborgen: .*\.$/.test(noot) && !/niet mee/.test(noot), `Training: filtermelding "${noot}" zegt niet dat er iets verborgen is`);
  await p.context().close();
}

// Critique 1.16.0: betekenis van getallen, lange schermen en bediening
{
  const p = await start({ onb: null, prof: { name: "Ian" } });
  const r = await p.evaluate(() => {
    const tegel = document.querySelector('#v-today [data-open="weight"]');
    return {
      gewicht: tegel?.querySelector(".gl")?.textContent ?? "", gewichtBalk: !!tegel?.querySelector(".bar"),
      herstel: document.querySelector("#v-today .hs")?.textContent ?? "",
    };
  });
  verwacht(r.gewicht === "" || (/boven je doel|Doel gehaald/.test(r.gewicht) && !/%/.test(r.gewicht)), `Gewicht: "${r.gewicht}" toont een percentage in plaats van de afstand`);
  verwacht(!r.gewichtBalk, "Gewicht: tegel toont een voortgangsbalk bij lager-is-beter");
  verwacht(/\/100$/.test(r.herstel), `Herstel: score "${r.herstel}" zonder schaal`);
  await p.click("[data-tab=health]");
  const g = await p.evaluate(() => ({ kaarten: document.querySelectorAll("#v-health .stack.hl > .card").length,
    zes: [...document.querySelectorAll("#v-health .stack.hl > .card")].some((c) => c.querySelectorAll(".st > div").length > 3),
    gemeten: document.querySelector("#v-health").innerHTML.includes("dagen gemeten") }));
  verwacht(g.kaarten > 0 && !g.zes && !g.gemeten, "Gezondheid: kaarten zijn niet compact (meer dan 3 cijfers of 'dagen gemeten')");
  await p.click("[data-tab=training]");
  const t = await p.evaluate(() => {
    const kop = [...document.querySelectorAll("#v-training .wkw")];
    return { koppen: kop.slice(0, 2).map((k) => k.querySelector("b").textContent), oud: kop[2]?.getAttribute("aria-expanded"), iconen: document.querySelectorAll("#v-training .wk .spi svg").length,
      rij: document.querySelectorAll("#v-training .wk").length, kcal: [...document.querySelectorAll("#v-training .wkf")].map((e) => e.textContent).join(" ") };
  });
  verwacht(t.koppen[0] === "Deze week" && t.koppen[1] === "Vorige week" && t.oud === "false", `Training: weken ${t.koppen.join(", ")}, oudere week open: ${t.oud}`);
  verwacht(t.iconen === t.rij && t.rij > 0, `Training: ${t.iconen} sporticonen bij ${t.rij} trainingen`);
  verwacht(!/\b\d{4} kcal/.test(t.kcal) && !/♥ \d+(?!\d| bpm)/.test(t.kcal), `Training: getallen zonder punt of eenheid: ${t.kcal.slice(0, 120)}`);
  const voor = await p.evaluate(() => document.querySelectorAll("#v-training .wk").length);
  await p.locator("#v-training .wkw").nth(2).click();
  verwacht(await p.evaluate((v) => document.querySelectorAll("#v-training .wk").length > v, voor), "Training: oudere week klapt niet open");
  // Bug 1.17.0: deze en vorige week klapten niet dicht
  for (const i of [0, 1]) {
    const kop = p.locator("#v-training .wkw").nth(i);
    const n0 = await p.evaluate(() => document.querySelectorAll("#v-training .wk").length);
    await kop.click();
    const dicht = await p.locator("#v-training .wkw").nth(i).getAttribute("aria-expanded");
    const n1 = await p.evaluate(() => document.querySelectorAll("#v-training .wk").length);
    verwacht(dicht === "false" && n1 < n0, `Training: week ${i + 1} klapt niet dicht (${dicht}, ${n0} → ${n1})`);
    await p.locator("#v-training .wkw").nth(i).click();
    verwacht(await p.locator("#v-training .wkw").nth(i).getAttribute("aria-expanded") === "true", `Training: week ${i + 1} klapt niet weer open`);
  }
  await p.click("[data-act=wfilter]");
  const k = await p.evaluate(() => ({ eerste: document.querySelector("#v-settings .sh h2")?.textContent ?? "",
    zichtbaar: (() => { const b = document.querySelector("#c-training")?.getBoundingClientRect(); return !!b && b.top < innerHeight && b.bottom > 0; })() }));
  verwacht(k.eerste.startsWith("Gekoppeld"), `Koppelingen: begint met "${k.eerste}" in plaats van de bronnen`);
  verwacht(k.zichtbaar, "Koppelingen: Filter brengt je niet bij het trainingsfilter");
  await terug(p); await p.click("[data-tab=health]");
  await p.locator('#v-health [data-open="steps"]').click();
  const d = await p.evaluate(() => { const l = document.querySelector("#v-detail .back span"); return l ? getComputedStyle(l).color : ""; });
  verwacht(d !== "" && !/rgb\(216, 111, 49\)/.test(d), `Detail: categorielabel in categoriekleur (${d})`);
  const svg = p.locator("#dfig"); await svg.focus();
  const v0 = await svg.getAttribute("aria-valuenow"); await p.keyboard.press("ArrowLeft");
  const v1 = await p.locator("#dfig").getAttribute("aria-valuenow");
  verwacht(v0 != null && v1 != null && Number(v1) === Number(v0) - 1, `Detail: pijltoets kiest geen andere dag (${v0} → ${v1})`);
  await p.context().close();
}

// Geboortedatum: de knop opent Profiel met de cursor in het veld; Record-waarden halen 4,5:1 op wit
{
  const p = await start({ onb: null, prof: { name: "Ian" } });
  await p.click("[data-tab=training]");
  await p.locator("[data-act=birth]:visible").first().click();
  verwacht(await p.evaluate(() => document.activeElement?.id === "p-birth"), "Geboortedatum: knop opent het veld niet");
  await terug(p); await p.click("[data-tab=health]");
  const minimum = await p.evaluate(() => {
    const lum = (c) => { const v = c.match(/\d+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const els = [...document.querySelectorAll("#v-health .st b[style]")]; if (!els.length) return 0;
    return Math.min(...els.map((b) => {
      const l = lum(getComputedStyle(b).color); return (1 + 0.05) / (l + 0.05); }));
  });
  verwacht(minimum >= 4.5, `Gezondheid: Record-waarde haalt maar ${minimum.toFixed(2)}:1 op wit`);
  await p.context().close();
}

// "Nieuw in Vital Connect" (zoals BOA Paraat): één keer na een update, niet voor nieuwe gebruikers, terug te lezen via Profiel
{
  try { execSync("python3 tests/nieuw-preview.py --check", { cwd: path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), stdio: "pipe" }); }
  catch (e) { verwacht(false, "Nieuw: preview loopt achter op de release-notities (python3 tests/nieuw-preview.py)"); }
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 } });
  await ctx.addInitScript(() => { window.__toonNieuw = true; });
  const p = await ctx.newPage(); p.setDefaultTimeout(3000);
  p.on("pageerror", (e) => fouten.push(`JavaScript-fout: ${e.message}`));
  await p.goto(URL);
  // bestaande gebruiker van vóór deze versie (geen "gezien" in de opslag)
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ onb: null, prof: { name: "Ian" } })]);
  await p.reload(); await p.evaluate(() => document.getElementById("splash")?.remove()); await p.waitForTimeout(900);
  const n = await p.evaluate(() => __vc.nieuw().length);
  if (n) {
    verwacht(await zichtbaar(p, "#nieuw"), "Nieuw: bestaande gebruiker ziet het venster niet na de update");
    verwacht(await p.locator("#nieuw .nieuw li").count() === n, `Nieuw: venster toont niet de ${n} punten`);
    verwacht(await p.evaluate(() => document.activeElement?.dataset.act === "nieuwok"), "Nieuw: knop 'Aan de slag' krijgt geen focus");
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    verwacht(!(await p.locator("#nieuw").count()), "Nieuw: Esc sluit het venster niet");
    await p.reload(); await p.evaluate(() => document.getElementById("splash")?.remove()); await p.waitForTimeout(900);
    verwacht(!(await p.locator("#nieuw").count()), "Nieuw: venster komt vaker dan één keer");
    await p.click("[data-act=settings]"); await p.locator("[data-act=nieuw]").click();
    verwacht(await zichtbaar(p, "#nieuw"), "Nieuw: 'Wat is er nieuw' in Profiel opent het venster niet");
    await p.click("[data-act=nieuwok]");
    verwacht(!(await p.locator("#nieuw").count()), "Nieuw: 'Aan de slag' sluit het venster niet");
  } else {
    verwacht(!(await p.locator("#nieuw").count()), "Nieuw: onderhoudsversie toont toch een venster");
    await p.click("[data-act=settings]");
    verwacht(!(await p.locator("[data-act=nieuw]").count()), "Nieuw: lege 'Wat is er nieuw' in Profiel");
  }
  // nieuwe gebruiker: geen venster, ook niet na de kennismaking
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.evaluate(() => document.getElementById("splash")?.remove()); await p.waitForTimeout(900);
  verwacht(!(await p.locator("#nieuw").count()), "Nieuw: nieuwe gebruiker krijgt het venster");
  verwacht(await p.evaluate(() => __vc.state().gezien === __vc.versie), "Nieuw: nieuwe gebruiker heeft deze versie niet als gezien");
  await ctx.close();
}

// ---------- Beveiliging: tweestapsverificatie, wachtwoordregels en beheer ----------
{
  const p = await start({ onb: null, prof: { name: "Ian" } });
  await p.click("[data-act=settings]");
  verwacht((await p.locator("#c-tfa").textContent()).includes("Uit."), "Tweestaps: staat niet uit bij een nieuwe gebruiker");
  await p.click("[data-act=tfastart]");
  verwacht((await p.locator("#c-tfa").textContent()).includes("JBSW Y3DP EHPK 3PXP"), "Tweestaps: sleutel niet in groepjes van vier");
  await p.fill("#t-code", "12a");
  await p.click("[data-act=tfaon]");
  verwacht((await p.locator("#tnote").textContent()).includes("6 cijfers"), "Tweestaps: onvolledige code wordt niet geweigerd");
  await p.fill("#t-code", "123456");
  await p.click("[data-act=tfaon]");
  verwacht(await p.evaluate(() => __vc.state().tfa === true), "Tweestaps: staat niet aan na een goede code");
  // Herstelcodes: direct na aanzetten, 10 stuks, venster sluit alleen met "Ik heb ze bewaard"
  verwacht(await zichtbaar(p, "#herstel"), "Herstelcodes: geen venster na aanzetten");
  const codes = await p.locator("#herstel .rcl li").allTextContents();
  verwacht(codes.length === 10 && codes.every((c) => /^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(c)) && new Set(codes).size === 10, `Herstelcodes: ${codes.length} codes, niet 10 unieke in de vorm XXXXX-XXXXX`);
  await p.keyboard.press("Escape");
  verwacht(await zichtbaar(p, "#herstel"), "Herstelcodes: Esc sluit het venster (moet blijven tot bevestigd)");
  await p.click("[data-act=rcok]");
  verwacht(!(await p.locator("#herstel").count()), "Herstelcodes: 'Ik heb ze bewaard' sluit het venster niet");
  verwacht((await p.locator("#c-tfa").textContent()).includes("Aan:"), "Tweestaps: kaart zegt niet dat het aan staat");
  verwacht((await p.locator("#rcleft").textContent()).includes("Nog 10 herstelcodes"), "Herstelcodes: aantal staat niet in Profiel");
  // Uitloggen en opnieuw inloggen: eerst de tweede stap, dan pas verder
  await p.click("[data-act=logout]:visible");
  await p.click("[data-act=google]"); await p.waitForTimeout(900);
  verwacht(await zichtbaar(p, "#a-code"), "Tweestaps: na inloggen geen vraag om de code");
  await p.fill("#a-code", "12");
  await p.click("[data-act=tfaok]");
  verwacht(await p.evaluate(() => __vc.state().onb === "tfa"), "Tweestaps: verder zonder geldige code");
  await p.fill("#a-code", "654321");
  await p.click("[data-act=tfaok]");
  verwacht(await p.evaluate(() => __vc.state().onb === "consent"), "Tweestaps: na de code niet door naar de toestemming");
  // Telefoon kwijt: inloggen met een herstelcode zet tweestaps uit
  await p.click("[data-act=logout]:visible");
  await p.click("[data-act=google]"); await p.waitForTimeout(900);
  verwacht(!(await zichtbaar(p, "#a-rc")), "Herstelcode: veld staat al open voordat je 'Telefoon kwijt' kiest");
  await p.click("[data-act=rclost]");
  await p.fill("#a-rc", "AAAAA-AAAAA"); await p.click("[data-act=rcuse]");
  verwacht((await p.locator("#anote").textContent()).includes("klopt niet") && await p.evaluate(() => __vc.state().tfa), "Herstelcode: foute code geweigerd zonder melding, of toch uitgezet");
  await p.fill("#a-rc", "kort"); await p.click("[data-act=rcuse]");
  verwacht((await p.locator("#anote").textContent()).includes("10 letters"), "Herstelcode: te korte code geeft geen uitleg");
  await p.fill("#a-rc", " " + codes[4].toLowerCase().replace("-", " ") + " "); await p.click("[data-act=rcuse]");
  verwacht(await p.evaluate(() => !__vc.state().tfa && __vc.state().rc.length === 0 && __vc.state().onb === "consent"),
    "Herstelcode: goede code (kleine letters, spaties) zet tweestaps niet uit of laat je niet door");
  // Opnieuw aanzetten voor de rest van de test
  await p.evaluate(([k]) => { const s = JSON.parse(localStorage.getItem(k)); s.onb = null; localStorage.setItem(k, JSON.stringify(s)); }, [KEY]);
  await p.reload(); await p.evaluate(() => document.getElementById("splash")?.remove()); await p.waitForTimeout(400);
  await p.click("[data-act=settings]"); await p.click("[data-act=tfastart]"); await p.fill("#t-code", "123456"); await p.click("[data-act=tfaon]"); await p.click("[data-act=rcok]");
  // Uitzetten met bevestiging
  await p.evaluate(([k]) => { const s = JSON.parse(localStorage.getItem(k)); s.onb = null; localStorage.setItem(k, JSON.stringify(s)); }, [KEY]);
  await p.reload(); await p.evaluate(() => document.getElementById("splash")?.remove()); await p.waitForTimeout(400);
  await p.click("[data-act=settings]");
  verwacht(!(await p.locator("#v-auth").textContent()).includes("ian.schrotenboer"), "Tweede stap: nog een mailadres voor hulp in de app");
  await p.click("[data-act=tfaoff]");
  verwacht(await p.evaluate(() => __vc.state().tfa === true), "Tweestaps: uitzetten zonder bevestiging");
  await p.click("[data-act=tfaoffok]");
  verwacht(await p.evaluate(() => __vc.state().tfa === false), "Tweestaps: staat nog aan na uitzetten");
  // Beheer
  await p.click("[data-ptab=admin]");
  const beheer = await p.locator("#v-settings").textContent();
  verwacht(beheer.includes("App-versies") && beheer.includes("Gebruikers · 3"), "Beheer: overzicht toont geen versies of gebruikers");
  verwacht(beheer.includes("Versie " + (await p.evaluate(() => __vc.versie))), "Beheer: huidige versie staat er niet bij");
  verwacht(!/\d+\s*stappen|bpm|slaapscore/i.test(beheer), "Beheer: toont gezondheidswaarden");
  // Wachtwoordregels bij een nieuw account
  await p.click("[data-ptab=profile]"); await p.click("[data-act=logout]:visible");
  await p.click("[data-act=email]");
  for (const [pw, tekst] of [["kort1", "8 tekens"], ["alleenletters", "letters én cijfers"], ["Wachtwoord1", "datalekken"]]) {
    await p.fill("#a-pw", pw); await p.click("[data-act=signup]");
    verwacht((await p.locator("#anote").textContent()).includes(tekst), `Wachtwoord: "${pw}" geeft niet de melding "${tekst}"`);
  }
  await p.fill("#a-pw", "fiets2026"); await p.click("[data-act=signup]");
  verwacht(await p.evaluate(() => __vc.state().onb === "consent"), "Wachtwoord: goed wachtwoord wordt geweigerd");
  await p.context().close();
}

await browser.close();
if (fouten.length) { console.log("Fouten in de functionele test:\n- " + fouten.join("\n- ")); process.exit(1); }
console.log("Geslaagd: alle functies geven de verwachte uitkomst.");
