# Ustawienia powiadomień – projekt (krótki)

## Po co
Nie każdy z rodziny chce dostawać każde powiadomienie (np. babcia tylko o swoich lekach,
ktoś nie chce wiadomości „Podane przez…”). Każda osoba z aplikacją wybiera sama.

## Co widzi użytkownik
Ustawienia → Powiadomienia, pod istniejącymi przyciskami:

```
Powiadamiaj mnie o lekach:
  ☑ Leon   ☑ Zosia   ☐ Tata          (lista domowników)
Rodzaje powiadomień:
  ☑ Pora dawki (i powtórki co 15 min)
  ☑ Podane przez inne osoby           (planowe i doraźne)
  ☑ Apteczka – koniec ważności
```

Zmiana zapisuje się od razu po stuknięciu pola.

## Zasady
- Ustawienie należy do osoby (konta), obowiązuje na wszystkich jej telefonach, nie zmienia nic u innych.
- Domyślnie wszystko zaznaczone. Nowy domownik jest od razu zaznaczony u wszystkich
  (zapisujemy listę WYŁĄCZONYCH domowników, nie włączonych).
- „Pora dawki” wysyłana grupowo (kilka osób o tej samej godzinie) zawiera tylko domowników,
  których odbiorca ma zaznaczonych; jeśli żadnego – nic nie dostaje.
- Ekran „Dziś”, kalendarz i licznik na ikonie bez zmian (pokazują wszystkich).
- Próbne powiadomienie działa niezależnie od tych ustawień.
- Bez ostrzeżenia „nikt nie dostaje przypomnień o…” (decyzja użytkownika).

## Podejścia
1. **Ustawienia w tabeli `members` (wybrane)** – kolumny `muted_child_ids uuid[]`, `notify_due`,
   `notify_given`, `notify_expiry` (boolean, domyślnie true). Automat już czyta `members`, więc
   filtr to kilka linijek w `planNotifications`. Edycja tylko własnego wiersza (istniejąca reguła
   `members_update_self` + uprawnienie do tych kolumn).
2. Osobna tabela ustawień – więcej kodu (nowe reguły, łączenie danych) bez zysku.
3. Ustawienia na telefonie (per urządzenie) – nie dzielą się między telefonami jednej osoby
   i wymagałyby zmiany zapisu subskrypcji; odrzucone.

## Zostawione budującemu
- Klucze odświeżania: przypomnienie o dawce wysyłane osobno dla każdego odbiorcy
  (klucz z dopiskiem id osoby), żeby treść mogła się różnić.
