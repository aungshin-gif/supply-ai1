# Gamepay VOL2 Redemption Site

The GitHub Pages frontend checks registered activation codes and tracks supplier status through the GamePay VOL2 Cloudflare relay at `https://vol2-relay.gamepayactivate.com`.

For a separate deployment, set the `api-origin` meta tag to the relay's HTTPS origin, set its `data-site-origin` to the frontend's HTTPS origin, and allow that same frontend origin on the relay with `FRONTEND_ORIGIN`. The relay catalog endpoint at `/api/v1/products` must return `{"mode":"live","products":[...]}`. With `verificationOnly: true`, the frontend offers code checks and supplier status tracking.

To serve the frontend beside the relay during development, run `FRONTEND_DIR=../supply-ai1 node server.mjs` from the relay checkout and open `http://127.0.0.1:3000`.

When the relay catalog includes `redemptionEnabled: true`, the confirm step explains the account details that the checked code requires. Confirm stays disabled until the customer ticks the permission box. To try this locally with fake data, start the relay with `MOCK_REDEMPTION=1 FRONTEND_DIR=../supply-ai1 node server.mjs`.

## Stocks and pricing

`pricing.html` shows the dated stock snapshot in `pricing-catalog.json`. Publish CNY retail prices by adding a numeric amount for each plan under `retailCnyBySku`. The page converts those amounts using the CNY reference rates from Frankfurter and a fixed rate of 5,500 MMK per USD. Plans without a retail price display a pending state. Choosing a plan opens `purchase.html`, where the customer picks KBZ Pay, UAB Pay, or AYA Pay and opens Telegram `@angsthtun` with the order text. The customer still presses Send. Payment and code delivery stay with human support.

## Product icons

The local icons used to identify each product come from its official site.

- [ChatGPT brand kit](https://openai.com/brand/)
- [Grok](https://grok.com/images/favicon.svg)
- [Gemini](https://www.gstatic.com/lamda/images/gemini_sparkle_4g_512_lt_f94943af3be039176192d.png)
- [Telegram](https://telegram.org/img/t_logo.svg)
- KBZ Pay, AYA Pay, and uabpay app icons from their Google Play listings
