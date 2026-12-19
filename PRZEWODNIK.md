# Leki dziecka – przewodnik

Aplikacja pomaga dwojgu rodzicom pilnować leków i suplementów dziecka. Oba telefony widzą to samo i od razu wiedzą, co zostało już podane.

**Adres aplikacji:** https://karniq-svg.github.io/leki-rodzina/

---

## 1. Instalacja na telefonie

### iPhone (iOS 16.4 lub nowszy)
1. Otwórz adres aplikacji w **Safari**. Inna przeglądarka nie zadziała.
2. Stuknij **Udostępnij** (kwadrat ze strzałką ⬆ na dole ekranu).
3. Wybierz **„Do ekranu początkowego”**, a potem **Dodaj**.
4. Zamknij Safari i od teraz otwieraj aplikację **z ikony „Leki”** na ekranie.
   Logowanie w Safari nie przenosi się do ikony, dlatego zaloguj się dopiero w aplikacji z ikony.

### Android
1. Otwórz adres aplikacji w **Chrome**.
2. Stuknij menu **⋮** (prawy górny róg), a potem **„Zainstaluj aplikację”** albo **„Dodaj do ekranu głównego”**.
3. Otwieraj aplikację z ikony **„Leki”**.

## 2. Logowanie
1. Wpisz swój adres e-mail i stuknij **Wyślij kod**.
2. Otwórz pocztę. Przyjdzie wiadomość „Kod logowania – Leki dziecka” z 6-cyfrowym kodem.
3. Wpisz kod w aplikacji i stuknij **Zaloguj**. Kod jest ważny 10 minut.

Nie trzeba zapamiętywać hasła. Po zalogowaniu aplikacja pamięta Cię na tym telefonie.

Kod wysyła Supabase z Twojej skrzynki Gmail (Supabase → Authentication → Emails → SMTP Settings, z „hasłem do aplikacji” Google). Jeśli kod nie przychodzi:
- sprawdź folder **Spam** i **Wysłane** w tym Gmailu;
- jeśli hasło do aplikacji zostało usunięte w Google, utwórz nowe na myaccount.google.com/apppasswords i wpisz je w Supabase w polu **Password** w SMTP Settings.

## 3. Rodzina i drugi rodzic
- **Pierwsza osoba:** po zalogowaniu wybierz **Załóż rodzinę**, wpisz, jak mają Cię widzieć inni (np. „Mama”), i dodaj dziecko (imię i kolor).
- Aplikacja pokaże **6-cyfrowy kod zaproszenia**. Jest ważny 24 godziny i działa tylko raz.
- **Druga osoba:** instaluje aplikację, loguje się swoim e-mailem, wybiera **Mam kod zaproszenia** i wpisuje kod.
- Nowy kod zawsze możesz utworzyć w **Ustawieniach (⚙️) → Rodzina → Utwórz kod zaproszenia**.

## 4. Powiadomienia – włącz na obu telefonach
1. Wejdź w **Ustawienia (⚙️) → Powiadomienia** i stuknij **Włącz powiadomienia**. Telefon zapyta o zgodę: wybierz **Zezwól**.
2. Stuknij **Wyślij próbne powiadomienie**. Po kilku sekundach powinno przyjść „Próbne powiadomienie”.
3. Na ekranie **Dziś** zniknie wtedy niebieski napis „Powiadomienia są wyłączone na tym telefonie”.

Jakie powiadomienia przychodzą:
- **o godzinie dawki** do obojga rodziców; jeśli nikt jej nie oznaczy, przypomnienie wraca co 15 minut, najwyżej 3 razy;
- **„Podane przez: …”**, gdy drugie z rodziców poda lek (planowy lub doraźny);
- **„⚠ Apteczka”** o 9:00 w dniu, w którym lek traci ważność.

## 5. Codzienne używanie
- **Dziś:** lista dzisiejszych dawek. Stuknij **Podane** albo **Pomiń**. Przez 10 minut możesz to **Cofnąć**, gdy stuknięcie było pomyłką.
  Jeśli drugi telefon oznaczył dawkę wcześniej, zobaczysz „✓ Podane – Mama 08:04”, a przycisk zniknie. Dzięki temu dziecko nie dostanie leku dwa razy.
- **💊 Podaj teraz:** dla leków „w razie potrzeby”, np. syropu na gorączkę. Wybierz lek, sprawdź dawkę i stuknij **Zapisz**. Jeśli od ostatniej dawki minęło mniej czasu niż minimalny odstęp wpisany przy leku, aplikacja zapyta, czy na pewno podać.
- **Kalendarz:** kropka pod dniem – zielona: wszystko podane, czerwona: coś pominięte, szara: zaplanowane. Stuknij dzień, żeby zobaczyć, kto i kiedy podał.
- **Leki:** dodawanie i zmiana leków. Wpisz nazwę, dawkę i godziny (albo zaznacz „W razie potrzeby”). Zmiana godzin działa od chwili zapisu i nie zmienia historii. **Zakończ przyjmowanie** przenosi lek do „Zakończone”.
- **Apteczka:** leki w domu z datą ważności i tagami (np. gorączka, alergia). Wyszukiwanie po nazwie i filtr po tagu. Przeterminowane pozycje są na czerwono.

Aplikacja **nie podpowiada dawek ani odstępów**. Wszystkie wartości wpisuje rodzic, zgodnie z zaleceniem lekarza lub ulotką.

## 6. Bez internetu
Bez połączenia widać ostatnio pobrane dane i napis **„Brak połączenia”**, ale przyciski są wyłączone. Dzięki temu drugi telefon nigdy nie dostanie nieaktualnej informacji. Po powrocie internetu wszystko odświeża się samo.

## 7. Gdy przypomnienia przestały przychodzić
1. Sprawdź, czy na ekranie **Dziś** nie ma napisu „Powiadomienia są wyłączone”. Jeśli jest, włącz je ponownie w Ustawieniach.
2. W **Ustawieniach** stuknij **Wyślij próbne powiadomienie**.
3. iPhone: sprawdź **Ustawienia telefonu → Powiadomienia → Leki** oraz tryb **Skupienie / Nie przeszkadzać**.
4. Android: sprawdź, czy oszczędzanie baterii nie blokuje Chrome.
5. Jeśli nic nie przychodzi do obojga, a ostatnio nikt nie korzystał z aplikacji przez ponad tydzień, zobacz punkt 8.

## 8. Usypianie darmowej bazy (Supabase)
Darmowa baza danych **usypia, gdy przez 7 dni nikt jej nie używa** (np. po długim urlopie). Wtedy aplikacja pokaże „Nie udało się połączyć”.
Jak ją obudzić:
1. Zaloguj się na **supabase.com** i otwórz projekt **leki-rodzina**.
2. Stuknij **Restore project** (Przywróć projekt) i poczekaj kilka minut.

Przy codziennym używaniu to się nie zdarza.

## 9. Do czego służą darmowe usługi
| Usługa | Do czego | Koszt |
|---|---|---|
| **GitHub** | przechowuje kod i publikuje stronę aplikacji (GitHub Pages) | 0 zł |
| **Supabase** | baza danych w chmurze, logowanie kodem z e-maila, wysyłanie przypomnień co minutę | 0 zł (plan Free) |
| **Gmail** | wysyła e-mail z kodem logowania | 0 zł |

Żadna z usług nie wymaga karty płatniczej.

## 10. Sprawdzenie na dwóch telefonach (lista odbioru)
- [ ] Oba telefony są w tej samej rodzinie (w Ustawieniach → Rodzina widać oboje rodziców).
- [ ] Próbne powiadomienie przychodzi na oba telefony.
- [ ] Lek z godziną za 3 minuty → przypomnienie przychodzi na oba telefony.
- [ ] „Podane” na Androidzie → na iPhonie w ciągu kilku sekund widać „✓ Podane – …” i przychodzi powiadomienie „Podane przez: …”.
- [ ] „Podaj teraz” na jednym telefonie → drugi dostaje powiadomienie.
- [ ] Pozycja w apteczce z dzisiejszą datą ważności → powiadomienie po 9:00.
- [ ] Tryb samolotowy → przyciski „Podane”, „Pomiń” i „Podaj teraz” są wyłączone.
