# Gamepay VOL2 Redemption Site

The landing page shows activation products and links to redemption and status tracking. The customer frontend uses [GamePay Relay 1](https://github.com/aungshin-gif/gamepay-relay1) for code checks and processing once a live relay is available.

For a live deployment, set the `api-origin` meta tag to the relay's HTTPS origin and allow the frontend origin with `FRONTEND_ORIGIN`. The relay catalog endpoint at `/api/v1/products` must return `{"mode":"live","products":[...]}`. If it also returns `verificationOnly: true`, the site offers code checks and supplier status tracking. The frontend displays the product information and reports unavailability while waiting for a live service.

To serve the frontend beside the relay during development, run `FRONTEND_DIR=../supply-ai1 node server.mjs` from the relay checkout and open `http://127.0.0.1:3000`.

## Stocks and pricing

`pricing.html` shows the dated supplier stock snapshot in `pricing-catalog.json`. Publish your CNY retail prices by adding a numeric amount for each SKU under `retailCnyBySku`. The page converts those amounts using the CNY reference rates from Frankfurter and a fixed rate of 5,700 MMK per USD. SKUs without a retail price display a pending state.

## Product icons

The local icons used to identify each product come from its official site.

- [ChatGPT brand kit](https://openai.com/brand/)
- [Grok](https://grok.com/images/favicon.svg)
- [Gemini](https://www.gstatic.com/lamda/images/gemini_sparkle_4g_512_lt_f94943af3be039176192d.png)
