# Apteczka: „Pozostałe” – projekt (krótki)

## Po co
Leki bez tagu nie dają się wyświetlić filtrem, więc trudno je znaleźć, żeby później przypisać im tagi.

## Co widzi użytkownik
Nad listą, po przyciskach tagów, ostatni przycisk **„Pozostałe (N)”**: N = liczba leków bez tagu.
Stuknięcie pokazuje tylko te leki, drugie stuknięcie zdejmuje filtr (jak przy tagach).

## Zasady
- To nie jest prawdziwy tag: nie zapisuje się w bazie, nie ma go w podpowiedziach tagów.
- Przycisk jest widoczny, gdy są leki bez tagu i istnieje choć jeden tag (bez żadnych tagów
  „Pozostałe” = pełna lista, więc przycisk nic by nie dawał) – decyzja budującego.
- Po dodaniu tagu lek znika z „Pozostałych”; gdy nie ma już leków bez tagu, przycisk znika, a filtr się zdejmuje.
- Działa razem z wyszukiwaniem po nazwie.

## Podejścia
1. **Osobna opcja filtra (wybrane)** – `filterCabinet(items, { text, tag, untagged })`; w ekranie stan „Pozostałe” obok wybranego tagu.
2. Specjalny tag „pozostałe” zapisywany w bazie – trzeba by go pilnować przy każdej zmianie tagów; odrzucone.
3. Sekcja „Bez tagu” na dole listy zamiast filtra – zmienia układ listy (sortowanie po dacie ważności); odrzucone.
