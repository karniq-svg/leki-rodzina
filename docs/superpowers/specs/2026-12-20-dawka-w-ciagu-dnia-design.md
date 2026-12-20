# Dawka „o dowolnej porze dnia” – projekt (krótki)

## Po co
Przy suplementach liczy się to, że dawkę podano danego dnia, nie o której. Stała godzina
dawała niepotrzebne „spóźniona” i serię przypomnień.

## Co widzi użytkownik
- Formularz leku (planowego), w miejscu godzin: „Kiedy:” (•) O stałych godzinach ( ) O dowolnej porze dnia.
  Przy „dowolnej porze”: pole „Przypomnij, jeśli nie podano do (opcjonalnie)” – godzina, domyślnie puste.
  Dni (codziennie / wybrane), Od, Do – jak dotąd.
- „Dziś” i kalendarz: dawka z etykietą „w ciągu dnia” zamiast godziny, na górze listy domownika,
  z przyciskami Podane / Pomiń jak zwykle.
- Lista leków: opis planu np. „codziennie · w ciągu dnia” albo „pn, śr · w ciągu dnia, przypomnienie 20:00”.

## Zasady
- Jedna dawka na dzień. Ochrona przed podwójnym podaniem jak przy zwykłych dawkach.
- Bez godziny przypomnienia: nigdy „spóźniona”, żadnych powiadomień.
- Z godziną: od tej godziny „spóźniona” (liczy się do licznika na ikonie) i jedno powiadomienie
  bez powtórek: „Leon: Probiotyk 1 kaps. – jeszcze nie podano dziś”; respektuje ustawienia
  powiadomień (rodzaj „Pora dawki”, wybór domowników).
- Po północy nieodhaczona – „pominięta” w kalendarzu. Nie przechodzi na „wczoraj” na ekranie Dziś.

## Podejścia
1. **Flaga w planie (wybrane)** – kolumny `anytime boolean` i `remind_at text` w `schedules`, `times` puste.
   Dawka dnia ma umowną chwilę = lokalna północ tego dnia, więc istniejąca unikalność
   (lek, chwila) i zapis „Podane” działają bez zmian.
2. Sztuczna godzina 23:59 – psuje statusy (cały dzień „nadchodząca”) i przypomnienia.
3. Osobny rodzaj „cel dzienny” z własną tabelą – dużo nowego kodu bez zysku.
