# Apteczka: sortowanie i zwarte wiersze – projekt (krótki)

## Po co
Lista apteczki będzie długa – musi być przejrzysta i dać się ułożyć tak, jak w danej chwili potrzeba.

## Co widzi użytkownik
```
Sortuj:  [Ważność] [A–Z] [Przeznaczenie] [Ostatnio używane]
Tagi:    [alergia] [ból] [gorączka] [Pozostałe (2)]

Nurofen (syrop)…                 do 12.01.2027
  gorączka  ból
```
- **Ważność** (domyślnie): najbliższy termin na górze.
- **A–Z**: alfabetycznie po polsku (Ł po L, Ż na końcu).
- **Przeznaczenie** (wersja B, wybór użytkownika): jedna lista, każdy lek raz, alfabetycznie według
  pierwszego (alfabetycznie) tagu leku; przy tym samym tagu według ważności; leki bez tagu na końcu.
- **Ostatnio używane**: ostatnio użyty na górze, z dopiskiem „użyty DD.MM”; nigdy nieużywane na końcu wg ważności.
  Użycie = „Podaj teraz” z tej pozycji apteczki albo „Podane” leku z planu powiązanego z tą pozycją.
- Filtr (szukaj, tag, Pozostałe) działa najpierw, potem kolejność.
- Wybrane sortowanie zapamiętuje telefon (każdy telefon osobno).

## Wiersz
- Jedna linia: nazwa (za długa skracana „…”), po prawej „do DD.MM.RRRR”; w trybie „Ostatnio używane” przed datą „użyty DD.MM ·”.
- Przeterminowany: data na czerwono z „⚠”, czerwony pasek z lewej (jak dziś); słowo „Przeterminowany” zostaje dla czytników ekranu.
- Tagi w drugiej, niższej linii; bez tagów – wiersz jednoliniowy. Notatka nie jest pokazywana na liście.
- Wiersz nadal ≥ 48 px wysokości (dotyk).

## Podejścia
1. **Czyste funkcje w domenie + przełącznik w ekranie (wybrane)** – `sortCabinet`, `cabinetLastUsed`; ekran tylko wybiera tryb.
2. Kolumna „ostatnio użyty” w bazie – zbędna, dane już są w historii dawek; odrzucone.
3. Przeznaczenie jako grupy z nagłówkami (lek w każdej swojej grupie) – użytkownik wybrał jedną listę (B).
