# 貴賓座席編排

A local seating planner for a VIP theatre event. The guest list stays on the left and the seats on the right. You place every guest yourself.

The app does not rank guests, does not download the [Protocol Division precedence list](https://www.protocol.gov.hk/en/precedence.html), and does not invent sample people. That page opens in a new tab when you ask for it. Priority tags are optional notes you set by hand.

Guest lists and the floor plan stay in this browser (`localStorage`). There is no login, database, or API key.

## Run it

Desktop Chrome is the layout this was built for.

```bash
npm install
npm run dev
```

Open the URL Vite prints (http://localhost:5173). The interface starts in Traditional Chinese. Use the **EN** control to switch to English.

```bash
npm test
npm run build
```

`npm run build` writes a static site to `dist/`. `npm run preview` serves that folder.

## How to use it

1. **匯入 Import.** Choose an `.xlsx` file or paste rows. Headers can be `姓名 / 職銜 / 機構` or `Name / Title / Company`, in either language. You can also add one guest at a time.
2. **優先次序 Priority (optional).** Tag a guest as Officiating guest, LegCo, Government official, Co-organiser, or Other, and add a short note. Guests with no tag stay on the list and can still be seated. Sort and filter use only this tag.
3. **場地 Floor plan.** Set the number of rows, the seats in each row, and whether the stage is at the front or the back. Mark VIP rows. Each VIP row has its own colour.
4. **入座 Place.** Drag a guest onto a seat. One guest per seat. Drag the seat, or the card, to move them. **取消入座 / Remove** sends them back to the list. Search by Chinese or English name to highlight the seat. Hover a seat to see title and company.
5. **匯出 Export.** Print from the browser. The page shows seat labels (for example `第 1 排 · 第 5 座` or `Row 1 · Seat 5`) and a legend with title and company.

A narrow window, including a phone, only shows the finished plan. Widen the browser on a desktop to edit.

Refreshing the page keeps the guests, the floor, and who is sitting where.
