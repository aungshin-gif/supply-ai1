# Gamepay VOL2 Redemption Site

English-language demo redemption site backed by [GamePay Relay 1](https://github.com/aungshin-gif/gamepay-relay1). The landing page explains the demo and links to the redemption flow.

Run both repositories together by starting the relay with `FRONTEND_DIR=../supply-ai1 node server.mjs` from a sibling relay checkout. Open `http://127.0.0.1:3000` and select **Start redemption**. Pick ChatGPT, Grok, or Gemini, then use the matching demo code to check a package, confirm redemption, and see the result. Enter the same code under **Track status** to recover its reference.

| Product | Demo code |
|---|---|
| ChatGPT Plus | `DEMO-1234` |
| Grok Plus | `DEMO-GROK` |
| Google AI Pro | `DEMO-GEMINI` |

`DEMO-REJECT` under Grok Plus passes code check and shows a rejected result after the redeeming stage. `DEMO-USED` exercises the already-used result on ChatGPT. `DEMO-0000` exercises a missing code. A customer code issued in the relay's private demo admin works with the product selected when it was issued.

On GitHub Pages, a blank `api-origin` uses a browser-only demo. It accepts the example codes above and keeps demo references and status in this browser. It does not accept codes issued by a relay. To connect a deployed relay, set the `api-origin` meta tag in `index.html` to its HTTPS origin and set the relay's `FRONTEND_ORIGIN` to the GitHub Pages origin. Elsewhere, a blank tag uses the same-origin relay for the combined demo.

Activation is simulated. This site does not collect account credentials or activate subscriptions.

## Product icons

The local icons used to identify each product come from its official site.

- [ChatGPT brand kit](https://openai.com/brand/)
- [Grok](https://grok.com/images/favicon.svg)
- [Gemini](https://www.gstatic.com/lamda/images/gemini_sparkle_4g_512_lt_f94943af3be039176192d.png)
