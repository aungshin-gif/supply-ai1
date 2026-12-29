# Supply AI 1

Static Burmese demo site for checking demo codes against [GamePay Relay 1](https://github.com/aungshin-gif/gamepay-relay1).

Run both repositories together by starting the relay with `FRONTEND_DIR=../supply-ai1 node server.mjs` from a sibling relay checkout. Open `http://127.0.0.1:3000`. Try `DEMO-1234` for an available package, `DEMO-USED` for a used code, or `DEMO-0000` for a missing code.

For GitHub Pages, set the `api-origin` meta tag in `index.html` to the deployed relay HTTPS origin. On the relay, set `FRONTEND_ORIGIN` to the GitHub Pages origin. A blank meta tag selects the same origin, for the combined demo.

This site checks demo codes. It does not collect account credentials or activate subscriptions.
