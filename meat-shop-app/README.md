# Meat Shop App

Client project by [DynoBASH](https://dynobash.com): a daily-operations app for a mutton/meat shop in Rawalpindi, Pakistan.

> Practical AI software and automation for businesses.

## What the shop needs to track
- **Buying:** animals bought, live weight, cost, transport, labor and admin, with landed cost per kg
- **Slaughter:** weights of meat, skin and each part, and dressing % per animal
- **Sales:** cash and credit bills by item (meat, mince, liver, lungs, kidneys, heart, tripe and more), including mincing charges
- **Rates:** daily rates per item
- **Credit (udhaar):** customer balances and payments received
- **Staff:** attendance and shop expenses
- **Reports:** daily and monthly summaries and a simple margin

The app is bilingual (English and Urdu), phone-first, and built for large touch targets.

## Status
Stage 1 of 3 ("Understand the process"): an interactive prototype is in `prototype/` for the client to try. Open `prototype/mutton-shop-prototype.html` in a browser. Data stays in the browser only.

## Next steps
1. Requirements form with the shop owner (items, units, rates, credit rules, staff)
2. Approved screenshots before any build
3. Build, deploy and onboard

## Open questions
- Stock on hand: the prototype's margin does not adjust for unsold stock
- Receipts: printed, WhatsApp or none?
- Multi-device or multi-user access needed?
- Currency is Pakistani rupees (Rs)
