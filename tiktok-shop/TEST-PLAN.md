# Test day: Wed 3 Dec

20 posts on @dansdailydeals: 5 products × 4 formats (text chat, notification, meme, list/hook), spread over 4 slots so no product or format bunches up. Slides are in the zip: `<product>/<folder>/1.jpg, 2.jpg, 3.jpg`.

For each post: TikTok → + → photo mode → pick the 3 slides in order → add a trending Christmas sound (e.g. "One More Sleep", "Rockin Around the Christmas Tree (slowed)", "Happy Xmas (War Is Over)") → **add the product link** → paste the caption → post.

Before the first post: open each product in the TikTok app and check the price matches slide 2. If it doesn’t, skip that product’s price slides and tell Claude (it re-renders in a minute).

| Time | Product | Folder | Format | Caption |
|---|---|---|---|---|
| 08:00 | myprotein-krispy-kreme-whey | set-01-j1s6fu | chat | #myprotein #krispykreme #secretsanta |
| 08:00 | neutonic-blue-raspberry-cans | set-03-toeob8 | chat | #neutonic #productivitydrink #bluerazz |
| 08:00 | neutonic-focus-pouches | set-04-mwzhcj | list/hook | #neutonic #focuspouches #productivity |
| 08:00 | ps5-controller-charging-pack | set-03-a5aw25 | meme | #ps5 #gaming #stockingfiller |
| 08:00 | what-a-treat-gift-set | set-02-zquk3i | notification | #plouise #whatatreat #giftsforher #boyfriend |
| 12:30 | myprotein-krispy-kreme-whey | set-02-t2689j | notification | #myprotein #krispykreme #giftsforhim |
| 12:30 | neutonic-blue-raspberry-cans | set-01-1t9zxs | notification | #neutonic #productivitydrink #worklife |
| 12:30 | neutonic-focus-pouches | set-10-u9cf0v | chat | #neutonic #focuspouches #productivity |
| 12:30 | ps5-controller-charging-pack | set-05-rnlj3t | list/hook | #ps5 #gaming #stockingfillers |
| 12:30 | what-a-treat-gift-set | set-03-1ixu5f | meme | #plouise #whatatreat #giftsforher #christmasgift |
| 17:30 | myprotein-krispy-kreme-whey | set-03-we30j1 | meme | #myprotein #krispykreme #gymtok |
| 17:30 | neutonic-blue-raspberry-cans | set-02-zhdkst | meme | #neutonic #productivitydrink #deskjob |
| 17:30 | neutonic-focus-pouches | set-09-32mfnh | notification | #neutonic #focuspouches #worklife |
| 17:30 | ps5-controller-charging-pack | set-01-veebkb | chat | #ps5 #stockingfiller #gaming |
| 17:30 | what-a-treat-gift-set | set-05-pe774g | list/hook | #plouise #whatatreat #giftsforher #giftideas |
| 20:30 | myprotein-krispy-kreme-whey | set-05-e0u05r | list/hook | #myprotein #krispykreme #proteinshake |
| 20:30 | neutonic-blue-raspberry-cans | set-04-cfssde | meme | #neutonic #wfh #productivitydrink |
| 20:30 | neutonic-focus-pouches | set-01-v38r68 | meme | #neutonic #focuspouches #deskjob |
| 20:30 | ps5-controller-charging-pack | set-02-29thzl | notification | #ps5 #gaming #giftsforhim |
| 20:30 | what-a-treat-gift-set | set-01-5hzv7h | chat | #plouise #whatatreat #giftsforher #christmasgift |

After posting, tell Claude which went up (or just "all of them") - it marks them posted. In 48 hours it runs `results` and we compare products and formats.

Posted command (Claude runs it):
```
node tiktok-shop/shop.mjs posted myprotein-krispy-kreme-whey j1s6fu t2689j we30j1 e0u05r
node tiktok-shop/shop.mjs posted neutonic-focus-pouches mwzhcj u9cf0v 32mfnh v38r68
node tiktok-shop/shop.mjs posted ps5-controller-charging-pack a5aw25 rnlj3t veebkb 29thzl
node tiktok-shop/shop.mjs posted what-a-treat-gift-set zquk3i 1ixu5f pe774g 5hzv7h
node tiktok-shop/shop.mjs posted neutonic-blue-raspberry-cans toeob8 1t9zxs zhdkst cfssde
```
