# Supply AI 1

Static Burmese demo redemption site backed by [GamePay Relay 1](https://github.com/aungshin-gif/gamepay-relay1).

Run both repositories together by starting the relay with `FRONTEND_DIR=../supply-ai1 node server.mjs` from a sibling relay checkout. Open `http://127.0.0.1:3000`. Use `DEMO-1234` to check a package, confirm redemption, and see the result. Enter the same code on the Status page to recover its reference. Use `DEMO-USED` for a used code or `DEMO-0000` for a missing code.

For GitHub Pages, set the `api-origin` meta tag in `index.html` to the deployed relay HTTPS origin. On the relay, set `FRONTEND_ORIGIN` to the GitHub Pages origin. A blank meta tag selects the same origin, for the combined demo.

Activation is simulated. This site does not collect account credentials or activate subscriptions.
