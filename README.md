# 貴賓座席編排

A local seating planner for a VIP theatre event. The guest list stays on the left and the seats on the right. You place every guest yourself.

The app does not rank guests, does not download the [Protocol Division precedence list](https://www.protocol.gov.hk/en/precedence.html), and does not invent sample people. That page opens in a new tab when you ask for it. Priority tags are optional labels you set by hand.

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

1. **匯入 Import.** Choose an `.xlsx` file or paste rows. Headers can be `姓名 / 職銜 / 機構` or `Name / Title / Company`, in either language and in any order. A header with one or two wrong letters still maps (`tiltel` to title, `cpmpay` to company). The original header stays visible. A column that matches nothing is kept. Chinese headers stay exact. You can also add one guest at a time.
2. **優先次序 Priority (optional).** Tag a guest as Officiating guest, LegCo, Government official, Co-organiser, or Other. Guests with no tag stay on the list and can still be seated. Sort and filter use only this tag.
3. **場地 Floor plan.** Choose how many seating columns to use. Aisles separate the columns. The usual plan has 3. Set the rows and the seats in each column, and whether the stage is at the front or the back. Mark each row VVIP, VIP, or ordinary. VVIP and VIP use two different colours. The first row of each column marks the center seat. An even seat count marks both middle seats.
4. **入座 Place.** Drag a guest onto a seat. One guest per seat. Drag the seat, or the card, to move them. **取消入座 / Remove** sends them back to the list. Search by Chinese or English name to highlight the seat. Hover a seat to see title and company.
5. **匯出 Export.** Print on A3 landscape, or save that same page as a PDF from the print dialog. Occupied seats show only the name. Download an Excel file of the same seats to edit the names; the app does not open that file again.

A narrow window, including a phone, only shows the finished plan. Widen the browser on a desktop to edit.

Refreshing the page keeps the guests, the floor, and who is sitting where.
