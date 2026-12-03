# Tabelle Stanizzi

Tabelle stipendiali del comparto scuola dal 1° maggio 1990 al CCNL Istruzione e Ricerca 2025-2027, in un'unica serie storica.

Sito pubblicato: https://dexgeas.github.io/tabelle-stanizzi/

Per ogni qualifica e data il sito mostra le voci per fascia di anzianità, la 13ª, CIA o RPD, la voce unica PassWeb, la retribuzione ai fini TFR e gli imponibili mensili TFS e TFR. Puoi anche fare la ricerca inversa, cioè trovare la fascia partendo da un imponibile noto.

La tabella unica mette a confronto tutti i periodi, compresi gli importi 2025 pagati prima del rinnovo.

## Struttura

- `index.html`: pagina
- `data.js`: dati (archivio storico + CCNL 2025-27, con correzioni)
- `app.js`: logica di calcolo e interfaccia
- `style.css`: grafica, tema chiaro e scuro, stampa
- `fonts/`: font Titillium Web e Source Sans 3 in locale (solo latin, pesi 400, 600, 700), con le licenze OFL. Il sito non carica nulla da servizi esterni
- `favicon.svg`: icona

È un sito statico, senza build: basta pubblicarlo con GitHub Pages dalla radice del ramo `main`.

## Fonti

- CCNL Istruzione e Ricerca 2025-2027, sottoscritto in via definitiva il 1° luglio 2026 (tabelle A2, A3, A5)
- CCNL Istruzione e Ricerca 2022-2024 (23 dicembre 2025)
- Archivio storico: elaborazione Stanizzi su CCNL Comparto Scuola e dati INPS

L'elenco delle correzioni apportate ai dati originali è nella sezione "Fonti e correzioni" del sito.
