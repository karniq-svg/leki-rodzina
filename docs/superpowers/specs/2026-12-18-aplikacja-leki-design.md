# Aplikacja „Leki dziecka” – projekt

Data: 18.12.2026
Status: do akceptacji

## 1. Po co ta aplikacja

Dwoje rodziców, każde na swoim telefonie (jeden iPhone, jeden Android), pilnuje leków
i suplementów swojego dziecka. Oba telefony mają zawsze te same dane (pełna synchronizacja),
a rodzice mają równe prawa.

Najważniejsze potrzeby:
- **Nie podać leku dwa razy** – każde z rodziców od razu widzi, że drugie już podało dawkę.
- **Nie zapomnieć dawki** – przypomnienia push na oba telefony.
- **Wiedzieć, co mamy w domu** – apteczka z datami ważności i tagami przeznaczenia.

Użytkownik (zamawiający) nie jest programistą: wszystko, co musi zrobić sam
(założenie kont, instalacja na telefonach), musi być opisane krok po kroku.

## 2. Cele, czego nie robimy, czego unikamy

**Cele**
- Ekran „Dziś”, kalendarz, lista leków z dawkowaniem, apteczka.
- Przypomnienia push na oba telefony o godzinie dawki i w dniu końca ważności leku z apteczki.
- Synchronizacja na żywo między iPhone'em i Androidem.
- Kolorystyka biało-błękitna, język polski.
- Koszt 0 zł.

**Czego nie robimy (na razie)**
- Widżetu na ekranie głównym (niemożliwy w aplikacji internetowej – patrz §4). Zamiennik: licznik na ikonie.
- Publikacji w App Store / Google Play.
- Porad medycznych, sprawdzania interakcji, przeliczania dawek na wagę dziecka.
- Liczenia zapasu tabletek, skanowania kodów kreskowych, eksportu do PDF.
- Obsługi wielu niezależnych rodzin przez jedną osobę.

**Czego unikamy (porażka, nawet jeśli „działa”)**
- Podwójna dawka, bo drugi telefon nie zdążył się odświeżyć.
- Przypomnienie, które po cichu nie przyszło, a rodzic o tym nie wie.
- Utrata danych po zmianie lub wyczyszczeniu telefonu.
- Pojawienie się jakiegokolwiek kosztu.

## 3. Ograniczenia

- 0 zł: darmowe plany usług, bez podpinania karty płatniczej.
- iPhone: aplikacja internetowa dodana do ekranu początkowego (Safari → Udostępnij → „Do ekranu początkowego”).
  Powiadomienia push działają **tylko** po takim dodaniu i tylko w iOS 16.4 lub nowszym.
- Darmowa baza Supabase usypia po ok. 7 dniach bez użycia; budzi się ją jednym kliknięciem w panelu Supabase.
- Konta (Supabase, GitHub) zakłada zamawiający, prowadzony krok po kroku.
- Strefa czasowa: Europe/Warsaw (zmiana czasu letni/zimowy musi działać poprawnie).

## 4. Rozważone podejścia (decyzja zamawiającego: aplikacja internetowa)

**Jak dostarczyć aplikację na iPhone'a**
1. Płatne konto Apple Developer (99 USD/rok), instalacja przez TestFlight – wszystko działa, z widżetem. Odrzucone: koszt.
2. Darmowe konto Apple + Mac – aplikacja wygasa co 7 dni, brak powiadomień push z serwera. Odrzucone: uciążliwe.
3. **Aplikacja internetowa (PWA)** dodana do ekranu początkowego – 0 zł, push działa, brak widżetu. **Wybrane przez zamawiającego.**

**Android** (decyzja projektanta, do potwierdzenia): ta sama aplikacja internetowa. Nie budujemy osobnej
aplikacji z widżetem tylko na Androida – to dwie wersje do utrzymania, a widżet miałoby tylko jedno z rodziców.

**Czym zrobić „chmurę”** (decyzja projektanta)
- Kreator bez programowania (np. Glide) – słabe przypomnienia o godzinie, brak twardej blokady podwójnej dawki. Odrzucone.
- Google Firebase – zaplanowane wysyłanie przypomnień wymaga planu z kartą płatniczą. Odrzucone.
- **Supabase** – baza danych, synchronizacja na żywo, logowanie, zadania co minutę, wszystko za darmo. **Wybrane.**

## 5. Jak to działa – dla użytkownika

### 5.1 Pierwsze uruchomienie
1. Rodzic otwiera adres aplikacji w przeglądarce. Na iPhonie aplikacja wykrywa, że nie jest dodana
   do ekranu początkowego, i pokazuje instrukcję z obrazkami, jak to zrobić.
2. Logowanie: adres e-mail → przychodzi 6-cyfrowy kod → wpisuje go w aplikacji. Bez haseł.
   (Decyzja projektanta: e-mail zamiast samego kodu rodziny, bo po zmianie telefonu lub wyczyszczeniu
   przeglądarki da się wrócić do danych. Kod wpisuje się w aplikacji, a nie przez link, bo link na iPhonie
   otworzyłby się w Safari, a nie w zainstalowanej aplikacji.)
3. Rodzic podaje, jak ma być widoczny dla drugiego („Mama”, „Tata”).
4. Pierwszy rodzic zakłada rodzinę i dostaje **kod zaproszenia** (6 cyfr, ważny 24 h). Drugi rodzic po
   zalogowaniu wpisuje kod i dołącza. Każdy członek rodziny może wygenerować nowy kod. Liczba
   członków nie jest ograniczona.
5. Aplikacja prosi o zgodę na powiadomienia (na iPhonie dopiero po kliknięciu przycisku – wymóg Apple).

### 5.2 Dzieci
- Imię i kolor (z palety błękitów i kilku kolorów pomocniczych). Można dodać więcej niż jedno dziecko.

### 5.3 Leki i suplementy (dawkowanie)
Pola:
- dla którego dziecka,
- nazwa (np. „Witamina D”), rodzaj: lek / suplement,
- dawka – tekst z podpowiedziami jednostek (np. „5 ml”, „1 tabletka”, „2 krople”),
- godziny podawania (jedna lub więcej, np. 8:00 i 20:00),
- dni: codziennie albo wybrane dni tygodnia,
- od kiedy – do kiedy (data końca opcjonalna, np. antybiotyk na 7 dni),
- notatka (np. „po jedzeniu”),
- opcjonalne powiązanie z pozycją w apteczce.

Edycja dawkowania obowiązuje od dzisiaj; historia podanych dawek się nie zmienia.
Lek można zakończyć (przenosi się do „Zakończone”), zamiast go kasować.

### 5.3a Leki doraźne („w razie potrzeby”) – decyzja zamawiającego: dodać
Leki podawane bez planu, np. syrop przeciwgorączkowy w nocy. Największe ryzyko podwójnej dawki.
- Przy leku można zaznaczyć „doraźny” (wtedy bez godzin i dni) oraz opcjonalnie wpisać
  **minimalny odstęp między dawkami** (np. 6 h) i **maksymalną liczbę dawek na dobę** (np. 4).
  Aplikacja sama niczego nie podpowiada – wartości wpisuje rodzic (brak porad medycznych).
- Duży przycisk **„Podaj teraz”** na ekranie „Dziś”: wybór dziecka → wybór leku (z listy leków
  doraźnych lub prosto z apteczki) → dawka (podpowiedziana z poprzedniego razu) → godzina
  (domyślnie „teraz”, można cofnąć, np. „20 min temu”) → zapisz.
- Przed zapisem, jeśli od ostatniej dawki minęło mniej niż wpisany odstęp albo przekroczono limit na dobę,
  aplikacja pokazuje wyraźne ostrzeżenie, np.
  „Ostatnia dawka: 02:10 (Mama), 2 h temu. Minimalny odstęp: 6 h. Na pewno podać?”.
  To ostrzeżenie, nie blokada – decyzja należy do rodzica.
- Po zapisie wszyscy pozostali członkowie rodziny dostają push, np. „💊 Mama podała Zosi Nurofen 5 ml (02:10)”.
- Pozycja z apteczki, która jest przeterminowana, jest przy wyborze oznaczona ⚠ „Przeterminowany”.
- Cofnięcie przez 10 minut, jak przy zwykłych dawkach.
- Na ekranie „Dziś” sekcja „Podane doraźnie” z dawkami z ostatnich 24 h i licznikiem
  „następna możliwa za 3 h 50 min” (tylko gdy wpisano odstęp). Gdy czas minie: „można podać”.
- W kalendarzu dawki doraźne widać na liście danego dnia (osobny znaczek, nie zmieniają koloru kropki).

### 5.4 Ekran „Dziś” (główny)

```
┌─────────────────────────────┐
│  Dziś, czwartek 18 grudnia  │
│                             │
│  🔵 Zosia                    │
│  08:00  Witamina D  1 kropla│
│         ✓ Podane – Tata 8:05│
│  14:00  Antybiotyk  5 ml    │
│         [ Podane ] [Pomiń]  │
│  20:00  Antybiotyk  5 ml    │
│         [ Podane ] [Pomiń]  │
│                             │
│  Podane doraźnie (24 h)     │
│  02:10  Nurofen 5 ml – Mama │
│    ⏱ następna możliwa za 3h50│
│                             │
│     [ 💊 Podaj teraz ]       │
│                             │
│  ⚠ Apteczka: Nurofen –      │
│    termin ważności minął    │
└─────────────────────────────┘
 [Dziś] [Kalendarz] [Leki] [Apteczka]
```

- Dawki pogrupowane według dziecka, w kolejności godzin.
- „Podane” zapisuje, **kto** i **o której**. „Pomiń” zapisuje dawkę jako świadomie pominiętą.
- **Blokada podwójnej dawki**: jeśli drugie z rodziców już oznaczyło dawkę, przycisk znika i widać
  „✓ Podane – Mama 14:02”. Gdy oboje klikną w tej samej chwili, zapisze się tylko pierwsze kliknięcie,
  a drugie zobaczy komunikat „Ta dawka została już podana przez Mamę o 14:02”.
  (Wymóg techniczny: unikalność w bazie danych, a nie tylko w interfejsie.)
- Cofnięcie: przez 10 minut od oznaczenia można kliknąć „Cofnij” (pomyłka).
- Dawka po czasie, nieoznaczona, jest wyróżniona (np. pomarańczowy pasek „Spóźniona”).
- Dawka nieoznaczona do końca dnia staje się w kalendarzu „pominiętą bez oznaczenia”.
- Bez internetu: widać ostatnio pobrane dane z napisem „Brak połączenia”, ale **nie da się oznaczyć
  dawki** – tak, żeby drugi telefon nigdy nie dostał nieaktualnej informacji.

### 5.5 Kalendarz
- Widok miesiąca; pod każdym dniem kropka: zielona – wszystko podane, czerwona – coś pominięte,
  szara – dni przyszłe z zaplanowanymi dawkami.
- Kliknięcie dnia pokazuje listę dawek tego dnia (jak na ekranie „Dziś”, z historią kto podał).
- Filtr dzieci, jeśli jest ich więcej niż jedno.

### 5.6 Apteczka
Pola pozycji: nazwa, data ważności, tagi, notatka (np. „otwarte 3.12”).
- Tagi dowolne, z podpowiedziami: gorączka, ból, alergia, kaszel, katar, brzuch, skóra, rany, witaminy, oczy, uszy.
- Wyszukiwanie po nazwie, filtr po tagu, sortowanie po dacie ważności.
- **Przypomnienie w dniu końca ważności**: push do wszystkich członków rodziny o 9:00 tego dnia,
  np. „Nurofen (syrop) traci dziś ważność”.
- Od tego dnia pozycja jest czerwona z dopiskiem „Przeterminowany”, dopóki ktoś jej nie usunie
  albo nie zmieni daty (nowe opakowanie).
- Jeśli lek z kalendarza jest powiązany z przeterminowaną pozycją, przy jego dawkach widać ⚠.

### 5.7 Przypomnienia (push)
- O godzinie dawki: push do **wszystkich** członków rodziny, np. „14:00 · Zosia · Antybiotyk 5 ml”.
  Kilka dawek o tej samej godzinie → jedno powiadomienie z listą.
- Jeśli dawka nie jest oznaczona: przypomnienie powtarza się co 15 minut, maksymalnie 3 razy
  (14:15, 14:30, 14:45).
- Gdy jedno z rodziców oznaczy dawkę, pozostali dostają krótkie „✓ Mama podała Zosi Antybiotyk 5 ml”,
  a powtórki ustają.
- Podanie leku doraźnego: natychmiastowy push do pozostałych członków rodziny (patrz §5.3a).
- Kliknięcie powiadomienia otwiera ekran „Dziś”.
- **Licznik na ikonie**: liczba dzisiejszych dawek po czasie, jeszcze nieoznaczonych.
- **Kontrola, czy powiadomienia działają**: w Ustawieniach przycisk „Wyślij próbne powiadomienie”
  i widoczny status („Powiadomienia włączone na tym telefonie: tak/nie”). Jeśli na telefonie powiadomienia
  są wyłączone, na ekranie „Dziś” widać stały baner ostrzegawczy.

### 5.8 Ustawienia
- Moje imię wyświetlane, wyloguj.
- Członkowie rodziny, kod zaproszenia, usunięcie członka.
- Dzieci (dodaj, edytuj, kolor).
- Powiadomienia: status, próbne powiadomienie.
- Instrukcja „Jak dodać do ekranu początkowego” (iPhone i Android).

### 5.9 Wygląd
- Biało-błękitny: tło białe, akcenty błękitne (np. #E8F4FD tło kart, #2B8FD6 przyciski, #0B5A94 nagłówki),
  zieleń dla „podane”, czerwień dla „pominięte / przeterminowane”, pomarańcz dla „spóźnione”.
- Duże przyciski (łatwo trafić jedną ręką, z dzieckiem na ręku), czytelna czcionka systemowa.
- Ikona aplikacji: biała kapsułka/serce na błękitnym tle.

## 6. Jak to zbudować (decyzje projektanta)

- **Aplikacja**: Vite + React + TypeScript, PWA (manifest + service worker, np. vite-plugin-pwa).
- **Hosting**: GitHub Pages (darmowy), automatyczne wdrożenie po każdej zmianie (GitHub Actions).
  Repozytorium publiczne – w kodzie nie ma żadnych danych rodziny ani tajnych kluczy
  (publiczny klucz Supabase jest do tego przeznaczony, dane chroni RLS).
- **Chmura**: Supabase (plan darmowy):
  - Postgres z regułami dostępu RLS: każdy widzi wyłącznie dane swojej rodziny.
  - Realtime – zmiany od drugiego rodzica pojawiają się w ciągu sekund.
  - Logowanie e-mail z kodem OTP.
  - pg_cron co minutę wywołuje Edge Function, która wysyła należne przypomnienia (Web Push, klucze VAPID
    w sekretach Supabase) i powtórki; codziennie o 9:00 – przypomnienia o ważności.
  - Każde wysłane przypomnienie jest zapisywane, żeby nie wysłać go dwa razy.
- **Dane** (zarys):
  `families`, `members` (użytkownik ↔ rodzina, imię wyświetlane), `invites` (kod, ważność),
  `children`, `medications` (nazwa, rodzaj, dawka, notatka, powiązanie z apteczką),
  `schedules` (lek, godziny, dni tygodnia, od, do – zmiana dawkowania = nowy wpis od dzisiaj),
  `dose_events` (harmonogram + planowana data/godzina, status podane/pominięte, kto, kiedy;
  **unikalne** na parę harmonogram + planowany termin), `prn_doses` (dawki doraźne: dziecko, lek lub
  pozycja apteczki, dawka, kiedy podano, kto; w `medications` pola: doraźny, min. odstęp, max na dobę),
  `cabinet_items` (nazwa, ważność, tagi, notatka),
  `push_subscriptions` (członek, urządzenie), `sent_notifications` (dziennik wysyłek).
  Lista dawek dnia jest wyliczana z harmonogramów; w bazie zapisujemy tylko to, co rodzic zrobił.
- **Testy**: logika wyliczania dawek (dni tygodnia, daty od–do, zmiana czasu, edycja dawkowania),
  statusów oraz ostrzeżeń dla dawek doraźnych (odstęp, limit na dobę) – testy jednostkowe pisane przed kodem; reguły RLS i blokada podwójnej dawki – testy na bazie;
  główne ścieżki (dołączenie do rodziny, oznaczenie dawki, widok drugiego rodzica) – testy w przeglądarce.
- **Dla zamawiającego**: przewodnik krok po kroku (zakładanie kont Supabase i GitHub, wklejenie kluczy,
  instalacja na iPhonie i Androidzie, włączenie powiadomień, „budzenie” uśpionej bazy).

## 7. Zostawione budowniczemu
- Dokładny układ ekranów formularzy, ikony, animacje.
- Wybór bibliotek pomocniczych (kalendarz, daty, ikony).
- Szczegółowa struktura tabel i nazwy pól.
- Treść komunikatów, o ile pozostaje prosta i po polsku.
