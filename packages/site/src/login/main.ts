import '@heron/player/fonts';
import '@heron/player/base.css';
import '../site.css';
import '../people.css';
import wordmark from '@heron/player/logo/heron-wordmark.svg';
import { LOGIN_PROBLEMS } from '@heron/server/types';
import { html, nothing, render } from 'lit';
import { t } from '../messages.ts';

const parameters = new URLSearchParams(location.search);
const problem = LOGIN_PROBLEMS.find((name) => name === parameters.get('problem'));
// The server checks that this is an address of the site.
const address = `auth/start?to=${encodeURIComponent(parameters.get('to') ?? '/')}`;

render(
  html`<main class="login">
    <img src=${wordmark} alt=${t('site.title')} width="174" height="70" />
    <h1>${t('login.heading')}</h1>
    <p>${t('login.intro')}</p>
    ${problem ? html`<p class="warning" role="alert">${t(`login.${problem}`)}</p>` : nothing}
    <a class="button primary" href=${address}>${t('login.enter')}</a>
  </main>`,
  document.body,
);
