import { html } from "hono/html";
import { icon } from "./icons.js";

export const demoBar = (isGuest: boolean) => html`<div class="demo-bar"><div class="wrap spread">
    <span>${icon("sparkle", 16)} <b>Demo</b> <span class="muted">Resets every night</span></span>
    ${isGuest
      ? html`<span class="row"><span class="badge">Guest editor</span><a class="btn small ghost" href="/demo/leave">Leave demo</a></span>`
      : html`<form method="post" action="/demo/start" data-post><button class="btn small primary" type="submit">${icon("eye", 16)} Look around</button></form>`}
  </div></div>`;

export const landing = () => html`
<div class="wrap narrow done-page">
  <span class="done-mark">${icon("edit", 28)}</span>
  <h1>Edit this help center</h1>
  <p class="lead">Write articles, see what people search for, answer messages.</p>
  <form method="post" action="/demo/start" data-post><button class="btn primary big" type="submit">${icon("eye")} Look around</button></form>
</div>`;
