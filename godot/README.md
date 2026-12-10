# SkyBoss – wersja Godot

Ten folder to projekt gry SkyBoss w silniku **Godot 4.7**. Wersja przeglądarkowa
(pliki w głównym folderze repozytorium) działa dalej bez zmian.

## Jak otworzyć projekt

1. Zainstaluj **Godot 4.7** (wersja „Standard”, nie .NET): https://godotengine.org/download
2. Zainstaluj **GitHub Desktop**: https://desktop.github.com i sklonuj repozytorium `skyboss`.
3. Uruchom Godota → **Import** → wskaż plik `skyboss/godot/project.godot` → **Import & Edit**.
4. Naciśnij **F5**, żeby zagrać.

## Co gdzie jest

| Folder | Co zawiera | Kto edytuje |
|---|---|---|
| `scenes/` | Ekrany i okienka (`.tscn`) – układ przycisków, paneli, kolorów | Ty w edytorze + Claude |
| `scenes/panels/` | Panele: Flota, Trasy, Załoga, Rynek, Lotniska, Ranking, Finanse, Wiadomości | |
| `scenes/rows/` | Wiersze list (np. samolot na liście floty) | |
| `data/balance.tres` | **Wszystkie liczby balansu** – otwórz i zmieniaj w Inspectorze | Ty |
| `data/aircraft/*.tres` | Samoloty (jeden plik = jeden typ). Cena, zasięg, miejsca, opis, model 3D | Ty |
| `data/airports.json` | Lotniska (prawdziwe, z IATA/ICAO) | Claude |
| `assets/` | Logo, ikony, dźwięki. Tu wrzucaj modele `.glb` z Blendera (`assets/models/`) | Ty |
| `theme/skyboss_theme.tres` | Kolory i wygląd przycisków/paneli | Ty |
| `scripts/core/` | Logika gry: ekonomia, loty, AI, zapisy, konto w chmurze | Claude |
| `scripts/ui/`, `scripts/panels/` | Kod ekranów | Claude |
| `scenes/3d/` | Hangar 3D (`hangar_building.tscn` – budynek do edycji, `hangar_view.tscn` – widok) i hub 3D (`hub_view.tscn` – niebo, słońce, kamera) | Ty + Claude |
| `data/runways.json` | Prawdziwe pasy startowe lotnisk (OurAirports) – nie zmieniamy | Claude |
| `tests/` | Testy (`sim_test.tscn` – symulacja, `ui_test.tscn`, `hangar_test.tscn`, `hub_test.tscn` – zrzuty ekranu) | Claude |

## Najczęstsze zmiany bez kodu

- **Balans**: kliknij dwa razy `data/balance.tres` → zmieniaj liczby w Inspectorze → Ctrl+S.
- **Nowy samolot**: prawy klik na plik w `data/aircraft/` → *Duplicate…* → zmień `id` (musi być unikalne) i resztę pól.
- **Model 3D samolotu**: wrzuć `.glb` do `assets/models/`, potem w pliku samolotu ustaw pole *Model 3d*.
  W Blenderze: nos w stronę osi **+X**, 1 jednostka = 1 metr, koła na wysokości 0. Gra sama postawi model na podłodze hangaru.
  Bez własnego modelu gra buduje samolot z kodu (pola *Length m*, *Span m*, *Diameter m* i *Look* w pliku samolotu).
- **Hangar 3D**: `scenes/3d/hangar_building.tscn` – budynek, światła, szafki, ciągnik, pachołki. Możesz przesuwać,
  usuwać i dodawać elementy. Nazwy `Tug`, `Platform`, `Cart`, `Cones`, `Walls/Banner`, `Roof` są używane przez kod – nie zmieniaj ich.
  (Scenę wygenerował `tools/make_hangar.gd`; ponowne uruchomienie tego skryptu nadpisze Twoje zmiany.)
- **Obrazek samolotu w Rynku**: ustaw pole *Picture* w pliku samolotu.
- **Kolory mapy**: otwórz `scenes/game_screen.tscn`, zaznacz węzeł `Map` i zmieniaj kolory w Inspectorze.
- **Wygląd przycisków**: otwórz `theme/skyboss_theme.tres`.

## Zapisy i konto

- Zapisy lokalne: folder użytkownika Godota (`user://saves`).
- Kody zapisu `SKYBOSS2|…|END` są **wspólne z wersją web** – można przenieść grę w obie strony.
- Konto (nazwa + hasło) i zapis w chmurze to ten sam Supabase co w wersji web.

## Współpraca (Ty + Claude)

- Przed pracą kliknij w GitHub Desktop **Fetch/Pull**, po pracy **Commit** + **Push**.
- Nie edytujemy tego samego pliku w tym samym czasie. Jeśli coś zmieniasz w scenie, napisz, którą.
- Folder `.godot/` jest lokalny (ignorowany przez git) – to normalne.

## Android (APK)

- Gotowe ustawienia eksportu są w `export_presets.cfg` (Project → Export → „Android”).
- Aplikacja to **SkyBoss** (`com.skyboss.game`) i instaluje się **na miejsce** starej aplikacji (wersja web miała Version Code 6, Godot zaczyna od 7).
  Lokalne zapisy starej aplikacji nie przechodzą – przed instalacją zapisz grę w chmurze albo skopiuj kod zapisu.
- Podpis: ten sam klucz co stara aplikacja (`skyboss.keystore`). Klucza **nie** trzymamy w repozytorium.
- Budowanie z terminala: `tools/export_android.sh` (instrukcja w środku pliku).
- Przy każdej nowej wersji podbij *Version Code* w ustawieniach eksportu, inaczej telefon nie przyjmie aktualizacji.
- Przycisk „wstecz” zamyka okienka, potem pyta o wyjście do menu, a z menu zamyka grę.

## Co jeszcze nie jest przeniesione z wersji web

- Eksport do przeglądarki (GitHub Pages) z Godota – na razie w przeglądarce działa wersja web.
- Automatyczne aktualizacje aplikacji na telefonie (stara aplikacja pobiera nowe pliki sama; APK z Godota trzeba na razie instalować ręcznie).
