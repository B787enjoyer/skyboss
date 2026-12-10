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
| `tests/` | Testy (`sim_test.tscn` – symulacja, `ui_test.tscn` – zrzuty ekranu) | Claude |

## Najczęstsze zmiany bez kodu

- **Balans**: kliknij dwa razy `data/balance.tres` → zmieniaj liczby w Inspectorze → Ctrl+S.
- **Nowy samolot**: prawy klik na plik w `data/aircraft/` → *Duplicate…* → zmień `id` (musi być unikalne) i resztę pól.
- **Model 3D samolotu**: wrzuć `.glb` do `assets/models/`, potem w pliku samolotu ustaw pole *Model 3d*.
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

## Co jeszcze nie jest przeniesione z wersji web

- Pełna lista 24 wydarzeń z gazetą „Kurier Lotniczy” (na razie prostsze wydarzenia).
- Hangar 3D i rozbudowa hubu w 3D, edytor malowania samolotów, samouczek.
- Eksport na Androida (APK) i do przeglądarki z Godota.
