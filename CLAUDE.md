# Werkafspraken Vital Connect

## Bij elke update
1. Commit en push naar `main`. GitHub Actions bouwt dan een nieuwe APK (artefact `VitalConnect-<versie>-build<n>-<commit>`).
2. Werk de **app-preview in Claude** bij, zodat die de app volgt:
   - Pas `prototype/index.html` aan naar de nieuwe staat van de app (schermen, kleuren, teksten, versienummer).
   - Publiceer een nieuwe versie van het Claude-artifact **Vital Connect**
     (slug `e697eca5-9da6-4bd3-9333-549e7e9dbe05`, https://claude.ai/artifact/VUXmRLgxCuWe5GRVnUCQKn)
     met het label van de app-versie, bijvoorbeeld `v0.2.0`.
3. Verhoog `versionName` in `android/app/build.gradle.kts` bij een zichtbare wijziging en schrijf `release-notities/v<versie>.md` (Nieuw / Verbeterd / Installeren). Met de vaste sleutel maakt GitHub dan een release met APK en AAB.
   De punten onder **## Nieuw** (`- **Titel.** uitleg`) verschijnen na de update één keer in de app als "Nieuw in Vital Connect" (zoals BOA Paraat; `WhatsNew.kt`). Schrijf ze voor gebruikers, kort en in B1. Alleen verbeteringen? Laat **## Nieuw** weg, dan komt er geen venster.
   Zet ze daarna in de preview met `python3 tests/nieuw-preview.py` (de functionele test controleert dat ze gelijk zijn).
   Een bestaande versie opnieuw uitbrengen: pas `release-notities/v<versie>.md` aan in dezelfde push; dan vervangt GitHub APK, AAB en tekst van die release.
4. Raakt de wijziging de Play Store (rechten, gegevens, schermen), werk dan `play-store/` en `site/privacy.html` bij.

## Vaste controles bij elke update (verplicht, vóór de push)
1. **Stresstest:** `node tests/stress-preview.mjs` (apenproef op de preview) en `tests/stress-db.sql` via Supabase
   (`execute_sql`; maakt een tijdelijke testgebruiker met jaren aan data, meet de RPC's en ruimt alles op).
   Grenzen: elke RPC onder 300 ms bij 5 jaar data, geen JavaScript-fouten in de preview.
2. **Chaostest:** `node tests/chaos-preview.mjs` (kapotte opslag, snel tikken en vegen, herladen, draaien, extreme invoer)
   en `tests/chaos-db.sql` via `execute_sql` (onzin en randgevallen op elke RPC die de app gebruikt). Alles moet ok zijn.
3. **Belastingtest:** `tests/belasting.sql` via `execute_sql` (500 gebruikers + 1 zware, cron-selectie op de index,
   app openen < 300 ms, dag van een gemiddelde gebruiker < 1 s, cache gelijk aan volledige berekening, 0 logregels bij succes).
   Capaciteit en aannames: `docs/belasting-1-miljoen.md`.
3a. **Functionele test en bugtest:** `node tests/functioneel-preview.mjs` (elke functie van de preview met de verwachte uitkomst)
   en de workflow **Bugtest app** (`.github/workflows/bugtest.yml`: unittests in `android/app/src/test` en Android Lint zonder fouten).
   Bij een nieuwe functie of een opgeloste bug komt er een test bij.
4. **Opschonen:** `python3 tests/opschonen.py` zoekt ongebruikte imports, functies, CSS-klassen, bestanden en databasefuncties,
   dubbele code en uitgeschakelde code. Verwijder wat echt overbodig is; functies van de app blijven behouden.
5. **Veiligheidscheck:** `tests/veiligheid.sql` (RLS op elke tabel, geen rechten voor anon, isolatie tussen gebruikers)
   plus `get_advisors` (security en performance) in Supabase, en `python3 tests/opschonen.py --veiligheid`
   (back-up uit, geen cleartext, geen geheimen in de code).
6. **Opruimen na de databasetests:** `vacuum full analyze public.daily_metrics;` en `public.workouts` via `execute_sql`, ook tussen chaos- en stresstest en vóór de belastingtest
   (5 december 2026: stresstest direct na de chaostest metric_stats 567 ms en export 10,5 s, na opruimen 136 ms en 0,8 s)
   (25 november 2026: statistieken direct na stress- en chaostest 391 ms, na opruimen 113 ms).
   De tests schrijven honderdduizenden rijen en draaien ze terug; de tabel ruimt Postgres zelf op, de index niet
   (25 november 2026: 2.493 rijen in 58 MB tabel en 246 MB index, na opbouwen 312 kB en 352 kB).
   Controleer daarna met `pg_relation_size` en `pg_indexes_size` dat de tabel weer klein is.
7. Meld de uitkomst kort in de commit of release-notities. Een rode controle wordt eerst opgelost.

## Schaal (afspraken die bij elke wijziging blijven gelden)
- De app opent met één verzoek (`app_state`); nieuwe schermgegevens komen daar bij, niet in een extra verzoek.
- Statistieken over de hele geschiedenis komen uit `metric_stats_cache`; grote queries joinen niet per rij met kleine tabellen.
- Uploads schrijven alleen gewijzigde waarden; `sync_runs` krijgt alleen fouten.
- Ophaal-bronnen (Google Health, Suunto): hooguit eens per 10 minuten (vernieuwen) of 30 minuten (achtergrond) per gebruiker en bron; servertaak `vitaal-sync` in porties (`sync_shards` in `app_secrets`).

## Vormgeving
- Ontwerpskill: `.claude/skills/impeccable` (Impeccable 4.11, Apache 2.0; zonder de hooks). Gebruik `/impeccable critique`, `audit`, `polish` enz. voor ontwerpwerk aan de app en de preview.
- Kleuren staan in `android/.../Theme.kt`, `res/values(-night)/colors.xml` (opstartachtergrond), als CSS-variabelen bovenaan `prototype/index.html` en in `site/style.css`; houd ze gelijk. Licht = salie: achtergrond #DCE6E1, tegels #FFFFFF zonder rand, lijnen #CCD7D2. Donker = OLED-zwart met tegels in diep salie (ontwerp G, december 2026, canvas "Vital Connect – dagringen in donkere modus"): achtergrond #000000, tegels #0F1D19 met een rand van 1 px #1D3029 (`tileBorder` in Theme.kt, `--tileb` in de preview en de site), lijnen #1D3029, gedempte tekst #9DB5AD.
- Tabbladen: Vandaag, Gezondheid (statistieken over de hele geschiedenis), Slaap, Training. Koppelingen en account achter het persoon-icoon.
- Kleur als tekst: categoriekleuren (activiteit, hart, slaap, herstel, lichaam) zijn voor stippen en iconen. Als tekst op wit gebruik je de donkere tint (`inkOf` in Theme.kt, `--actink` enz. in de preview), minstens 4,5:1. Statuskleur "Let op" = `caution` (licht #B36B00, donker #E8B04A); `warn` is alleen een achtergrond.
- Teksten zeggen wat de gebruiker kan doen: de zin onder de ringen noemt alleen beweging die vandaag nog kan (slaap: vooruitkijken naar vanavond), herstel noemt welk signaal afwijkt, het trainingsfilter zegt "Verborgen" (niet "telt niet mee").
- Getallen met betekenis: bij "lager is beter" (gewicht, rusthartslag) de afstand tot het doel en geen balk; scores als …/100; verschillen pas tonen boven de drempel per categorie (`deltaThreshold`: hart en herstel 3%, slaap 2%, rest 1%); Nederlandse getallen ("18.000", "3,5 mln", nooit "18k").
- Overal ronde hoeken: invulvelden 16 dp (`Shapes` in Theme.kt, `.fld input` in de preview), keuzes met `Segmented` als ronde balk met een rond pilletje voor de keuze (geen rechte tussenschotten), knoppen als pil, tegels 20–24 dp.
- Lange schermen kort houden: Gezondheid één kaart per metric met laatste meting en drie cijfers (30 dagen, gemiddeld, record); Training per week, oudere weken ingeklapt, met een lijnicoon per sport (`sportIcon`); Koppelingen eerst de bronnen, daarna de instellingen.
- De dagringen kleuren per positie, fel en gelijk in licht en donker: abrikoos #FF8438, zeegroen #26E8C8, indigo #7B83FF (`RING_COLORS` in Theme.kt, `--ring1..3` in de preview). De sporen onder de ringen zijn neutraal, nooit een doorzichtige ringkleur.
- Blok bovenaan Vandaag, in licht en donker gelijk (ontwerp C, canvas "Vital Connect – dagringen in donkere modus"): begroeting los op de achtergrond, de dagringen in een tegel (kaartkleur: wit of #0F1D19 met rand) met percentages per doel en daaronder een lijn met wat er nog te halen is. Sporen: licht #E3E9E6, donker #1C2D27. De procenten per doel staan in een eigen kolom rechts, verticaal gecentreerd naast het doel en in het midden uitgelijnd; in donker in een pilletje (spoorkleur), in licht zonder (de donkere ringtint haalt op grijs geen 4,5:1). Tekst en pijlen in ringkleur gebruiken in licht de donkere tinten #B8500F, #0C7C6A, #4F57E0 (`ringInk` in Theme.kt, `--ringink1..3` in de preview), in donker de ringkleur zelf.

## Backend
- Koppelingen: zie `docs/koppelingen.md`. Eén bestand per bron in `supabase/functions/_shared/providers/`; generieke functies
  `connect`, `connect-callback`, `sync`, `disconnect`; terugkeer via `app.vital-connect.nl/koppelen/<slug>/`; register in de tabel
  `providers` (`sync`, `available`). Nieuwe bron = providerbestand + rij in `providers` + terugkeerpagina + geheimen.
- Een kolom pas verwijderen nadat de app-versie die hem niet meer gebruikt is uitgebracht; anders mislukt het opslaan in de oude app (400 bij PATCH profiles).
- Supabase-project `qtythirnpokfptchavgy`. Nieuwe migraties krijgen als bestandsnaam de versie die Supabase toekent.
- Elke edge function moet in `supabase/config.toml` staan, anders rolt de GitHub-koppeling hem niet uit.
- Instellingen in het Supabase-dashboard (mails, rate limits, MFA, wachtwoordregels, hook) staan in `docs/supabase-instellingen.md`; houd die bij als je er iets aan verandert.
- Tweestapsverificatie (vrijwillig, TOTP) wordt afgedwongen in de database. Een nieuwe tabel met gegevens van gebruikers krijgt naast de eigen-rijen-policy ook
  `create policy "tweestapsverificatie" … as restrictive for all to authenticated using ((select public.mfa_ok())) with check ((select public.mfa_ok()))`.
  Een nieuwe `security definer`-functie voor de app controleert `public.mfa_ok()`; edge functions gebruiken `userFrom` (weigert een sessie zonder tweede stap). `tests/veiligheid.sql` controleert dit.
- Tweestapsverificatie herstellen doet de gebruiker zelf met herstelcodes (`create_recovery_codes`, `use_recovery_code`); de app noemt geen contactadres voor herstel. Sms-herstel is onderzocht en niet gebouwd (zie `docs/supabase-instellingen.md`).
- Databasetests eindigen niet met een fout: ze draaien terug in een subtransactie en geven een tabel terug (`pg_temp.testrapport`). Houd dat zo bij nieuwe tests.
- Mails bevatten alleen een code, nooit een link (scanners van werk- en schoolmail openen links en verbruiken zo de code).
- Beheer: `admin_overview()` (alleen `public.beheerders`) toont gebruik, versies, koppelingen en fouten, nooit gezondheidswaarden. Nieuwe beheergegevens komen daar bij.
- Nieuwe wachtwoorden: minstens 8 tekens met letters en cijfers, en niet in Have I Been Pwned (`passwordProblem` en `leakCount` in `Api.kt`). Leaked password protection van Supabase zelf kan pas op het Pro-abonnement.
