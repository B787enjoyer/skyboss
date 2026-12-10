# ✈️ SkyBoss

Symulator własnej linii lotniczej – w przeglądarce, na komputerze i na telefonie (Android).

**Graj online:** https://b787enjoyer.github.io/skyboss/

**Aplikacja na Androida:** [SkyBoss.apk](https://b787enjoyer.github.io/skyboss/SkyBoss.apk) – od wersji 0.6 aplikacja sama pobiera nowe wersje gry z tej strony (bez internetu gra działa z ostatniej pobranej wersji).

## Jak działają aktualizacje
- `version.json` – numer najnowszej wersji (`build`), paczka plików gry (`update/www.zip`) i jej suma SHA-256.
- Aplikacja przy starcie sprawdza `version.json`; gdy `build` jest wyższy, pobiera paczkę, sprawdza sumę i proponuje ponowne uruchomienie.
- Jeśli pobrana wersja się nie uruchomi, aplikacja wraca do wersji wbudowanej.
- Gdy trzeba zmienić samą aplikację (np. ikonę), `apkCode` w `version.json` rośnie i gra pokazuje przycisk „Pobierz” nowe APK.

## Konta
Logowanie i zapis w chmurze: Supabase (tabela `saves`, każdy gracz widzi tylko swój zapis).

## Struktura
- `index.html`, `css/`, `js/`, `assets/` – gra (czysty HTML/JS, bez kompilacji)
- `android/` – źródła aplikacji Android (budowane ręcznie: aapt2 + javac + d8 + apksigner). Klucz podpisu **nie** jest w repozytorium.
