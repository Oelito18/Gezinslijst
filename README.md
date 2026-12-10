# Gezinslijst

Boodschappen, taken en gerechten voor Olivier en partner. Een web-app (PWA) die je op je telefoon op het beginscherm zet.

## Wat zit erin
- Meerdere lijsten (Shoppen, To Do, Drogist, Action, Amazon, Toko/Turk, Voorraad), met eigen categorieën en emoji
- **Standaard bs**: vaste producten. Tik op "+ Op lijst" als iets op is, dan staat het op Shoppen
- **To Do**: takenlijst met een naam per taak (tik op de naam om te wisselen)
- **Gerechten**: de Eetinspiratie-lijst (163 gerechten), met
  - 📅 plannen voor volgende week
  - 🍅 label als er waarschijnlijk nachtschade in zit (automatisch, zelf aan te passen)
  - "Apart erbij" voor wie wel nachtschade eet
  - recept plakken: de app haalt de ingrediënten eruit
  - ingrediënten in één keer naar de boodschappenlijst
- Inloggen met e-mail en wachtwoord (accounts maak je aan in Supabase)
- Live sync tussen telefoons en laptop (via Supabase)

## Opbouw
- `index.html`, `style.css`, `app.js`: de app (geen build-stap nodig)
- `config.js`: Supabase-adres en publishable key. Leeg = demo-modus op het apparaat zelf
- `supabase/schema.sql`: database, beveiliging en live-sync. Eén keer draaien in de Supabase SQL Editor
- Demo zonder database: open de app met `?demo` achter het adres

## Later naar de NAS
Het is een statische site plus Supabase. Op de Ugreen NAS kan dit later met Docker (Supabase self-hosted, of alleen de site via een simpele webserver en Supabase in de cloud laten).
