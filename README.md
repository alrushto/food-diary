# Every Bite

Every Bite is a food diary and calorie and protein calculator in one. You log what you eat and drink as you go, and the app does the math: how much you've had today, and how much is still to go to reach the targets your dietitian gave you.

It was made for someone with an ileostomy who is working to keep weight on. Most food apps are built to help people eat less. This one treats every target as a minimum to reach. A full bar turns gold and says "Target reached", never a warning.

It's free, has no ads, needs no account, and sends your diary nowhere.

## What it does today

**Logging food**
- **Your own menu.** Your regular foods sit as buttons, grouped in sections (Meals, Snacks, Protein, Fruit and so on). One tap logs a food, with an Undo.
- **Often.** A row at the top shows the foods you've used most in the last two weeks.
- **Search.** Looks through your own foods first, then a built-in list of about 8,000 everyday foods.
- **Amounts in everyday words.** "My small bowl", a few bites, ¼, ½, 1½, or grams.
- **Add to it.** Put maple syrup on pancakes or almond butter on toast without changing the saved food. Toppings like salsa, cheese or Greek yogurt are one tap.
- **Build a meal.** Builders for smoothies, pasta bowls, rice bowls, sandwiches and wraps, tacos, plates (a main, a side and a veg), oatmeal or cereal, pizza and yogurt parfaits. Your last choices are ticked to start, and a combination you have often can be saved as a one-tap menu button.
- **Takeout.** About 60 common takeout and restaurant dishes, including Nova Scotia favourites like donair and garlic fingers. Search finds the closest match when your exact dish is not there.
- **Browse food ideas.** A starter list of about 80 common foods and simple dishes. Tick the ones you eat to add them to your menu. Foods that bring a lot of calories or protein per serving are marked.
- **Quick boost.** Suggests three grab-and-go foods from your menu when you're behind for the time of day. It stays folded otherwise, and can be switched off.

**Seeing where you are**
- Two bars for calories and protein, filling as you log.
- Fat, sodium and potassium a tap away on each day's page.
- A Week tab with all seven days at a glance. Tap a day to see everything you had, plus a short note about how the day went.
- Notes on any food, now or days later (for example "liked it" or "thickened output").

**Optional tracking (each can be switched on or off)**
- **Drinks.** Quick buttons for water, coffee, tea, electrolyte drinks and others, with cup sizes and the time of each drink. Electrolyte drinks count their sodium and potassium toward the day.
- **Output.** For people with an ostomy: log each emptying with the time and a thickness score from 1 (thin) to 10 (thick), and optionally how full the bag was, how you felt, and a note.

**Your data**
- **Backup.** Save a backup file to your iPhone's Files app or iCloud Drive, and load it back on a new phone.
- **Share my menu.** Send your menu (foods only, never your diary) as a file a friend can load to get started.
- **Export for analysis.** Save one file with your diary, drinks and output, to look for patterns yourself or with help.

## Your diary stays on your phone

Everyone uses the same web address, but each person's diary, targets and menu are saved only in their own phone's browser storage. There are no accounts and no server that holds your data. The app doesn't send anything anywhere.

This also means that if you delete the app from your home screen, clear Safari's website data, or lose your phone, your diary goes with it unless you've saved a backup. The app reminds you once a week.

## Install it on an iPhone

1. Open the app's web address in **Safari**: https://alrushto.github.io/food-diary/
2. Add it to your Home Screen. Apple's own steps are here: [Bookmark a website in Safari on iPhone](https://support.apple.com/guide/iphone/bookmark-favorite-webpages-iph42ab2f3a7/ios) (see the part about adding a website icon to the Home Screen).
3. Open it from the new icon on your Home Screen, not from Safari. It opens full screen like an app.
4. Enter your own targets from your dietitian or care team. If you don't have any yet, an optional helper ("Help me work out my targets") gives an estimate. It says first to use your care team's numbers during treatment.

*Note: Apple's page names the buttons for each iOS version. I couldn't read that page from my workspace to confirm the exact button names, so I've linked it rather than guess.*

Opening it from the Home Screen icon matters. Apple's WebKit team says apps added to the Home Screen keep their own saved data separately from Safari, so Safari's clean-up of old website data doesn't wipe them. ([WebKit blog](https://webkit.org/?p=10218))

## Where the numbers come from

- **USDA National Nutrient Database for Standard Reference, Release 28**, from the U.S. Department of Agriculture. Public domain (CC0 1.0). ([catalog listing](https://catalog.data.gov/dataset/composition-of-foods-raw-processed-prepared-usda-national-nutrient-database-for-standar-28))
- Mixed dishes in "Browse food ideas" are built from USDA ingredients and marked as estimates.
- Drink button numbers come from product labels, noted in each button's details.
- Anything you type in yourself.

Numbers marked "estimate" or "~" are rough. Close enough is the goal.

## Not medical advice

This is a personal log. It doesn't diagnose anything, give treatment advice, or set targets. Use the targets your dietitian or care team gave you, and bring your diary to those conversations.

## How it's built

A plain web page: HTML and JavaScript, with no build step and no outside services. It works offline once it's been opened. Files: `index.html`, `app.js`, `sw.js` (lets it work offline), `manifest.webmanifest` (lets it install to the Home Screen), icons, and `usda-sr28.json` (the food list).

## Coming next

- **Patterns.** A page that compares output with the foods and drinks before it, shown as hints to talk over with a dietitian, not proof.
- **Recipes.** Build a recipe from its ingredients and the app works out one serving.
- **Barcode scanning** for packaged foods.
- **A Canadian food list** (Health Canada's Canadian Nutrient File) alongside the USDA list.
- **Photos** on foods, handy for meals people drop off.

## Copyright

© 2026 A. All rights reserved. No permission is given to copy, change or share this app or its code. See LICENSE.

The Nunito font (nunito-LICENSE.txt) and ZXing barcode reader (zxing.min.js) keep their own open licences. Food numbers come from the USDA Standard Reference list, which is public domain.
