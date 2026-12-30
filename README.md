# Gamepay VOL2 Redemption Site

The GitHub Pages frontend checks registered activation codes and tracks supplier status through the GamePay VOL2 Cloudflare relay at `https://vol2-relay.gamepayactivate.com`.

For a separate deployment, set the `api-origin` meta tag to the relay's HTTPS origin, set its `data-site-origin` to the frontend's HTTPS origin, and allow that same frontend origin on the relay with `FRONTEND_ORIGIN`. The relay catalog endpoint at `/api/v1/products` must return `{"mode":"live","products":[...]}`. With `verificationOnly: true`, the frontend offers code checks and supplier status tracking.

To serve the frontend beside the relay during development, run `FRONTEND_DIR=../supply-ai1 node server.mjs` from the relay checkout and open `http://127.0.0.1:3000`.

To try the full redemption flow locally, start the relay with `MOCK_REDEMPTION=1 FRONTEND_DIR=../supply-ai1 node server.mjs`. Only on a loopback address, the page then shows the account field that the checked code requires, sends the sample details to the relay on Confirm, and follows the result. The public site keeps its current behavior.

## Stocks and pricing

`pricing.html` shows the dated supplier stock snapshot in `pricing-catalog.json`. Publish your CNY retail prices by adding a numeric amount for each SKU under `retailCnyBySku`. The page converts those amounts using the CNY reference rates from Frankfurter and a fixed rate of 5,700 MMK per USD. SKUs without a retail price display a pending state.

## Product icons

The local icons used to identify each product come from its official site.

- [ChatGPT brand kit](https://openai.com/brand/)
- [Grok](https://grok.com/images/favicon.svg)
- [Gemini](https://www.gstatic.com/lamda/images/gemini_sparkle_4g_512_lt_f94943af3be039176192d.png)
