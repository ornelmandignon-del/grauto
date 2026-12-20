/**
 * URL dédiée de la FAQ : #/faq
 * Vérifie l'ouverture directe, le bouton Retour du navigateur et le retrait
 * de #/faq au retour à l'accueil, avec un historique simulé.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAQ_HASH, isFaqHash, openFaqUrl, leaveFaqUrl } from '../src/utils/faqLink.ts';

/** Petit navigateur simulé : historique, adresse et événements popstate/hashchange. */
function createBrowser(initialUrl = '/') {
  const entries = [initialUrl];
  let index = 0;
  let state = null;
  const listeners = new Map();

  const parse = (url) => {
    const hashIndex = url.indexOf('#');
    return {
      pathname: hashIndex >= 0 ? url.slice(0, hashIndex) || '/' : url,
      search: '',
      hash: hashIndex >= 0 ? url.slice(hashIndex) : '',
    };
  };

  const location = {
    get pathname() {
      return parse(entries[index]).pathname;
    },
    get search() {
      return parse(entries[index]).search;
    },
    get hash() {
      return parse(entries[index]).hash;
    },
  };

  const emit = (type) => {
    for (const listener of listeners.get(type) ?? []) listener();
  };

  const history = {
    get state() {
      return state;
    },
    pushState(nextState, _title, url) {
      state = nextState;
      entries.splice(index + 1);
      entries.push(url);
      index += 1;
    },
    replaceState(nextState, _title, url) {
      state = nextState;
      entries[index] = url;
    },
    back() {
      if (index === 0) return;
      index -= 1;
      state = null;
      queueMicrotask(() => {
        emit('popstate');
        emit('hashchange');
      });
    },
  };

  return {
    location,
    history,
    entries,
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
  };
}

test('ouverture directe de #/faq : la page FAQ est reconnue', () => {
  const browser = createBrowser('/#/faq');
  assert.equal(isFaqHash(browser.location), true);
  assert.equal(FAQ_HASH, '#/faq');
});

test('une autre adresse n\'est pas confondue avec la FAQ', () => {
  for (const url of ['/', '/#/faq-autres', '/#/vehicule/1', '/?x=1']) {
    const browser = createBrowser(url);
    assert.equal(isFaqHash(browser.location), false, url);
  }
});

test('ouvrir la FAQ ajoute #/faq et le bouton Retour du navigateur revient à l\'accueil', async () => {
  const browser = createBrowser('/');
  let view = isFaqHash(browser.location) ? 'faq' : 'marketplace';

  browser.addEventListener('popstate', () => {
    view = isFaqHash(browser.location) ? 'faq' : 'marketplace';
  });

  openFaqUrl(browser.history, browser.location);
  view = 'faq';

  assert.equal(browser.entries.length, 2);
  assert.equal(browser.location.hash, '#/faq');
  assert.equal(browser.location.pathname, '/');
  assert.equal(view, 'faq');

  browser.history.back();
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(browser.location.hash, '');
  assert.equal(browser.location.pathname, '/');
  assert.equal(view, 'marketplace');
});

test('Retour à l\'accueil depuis un lien partagé retire #/faq sans quitter le site', () => {
  const browser = createBrowser('/#/faq');
  let backCalls = 0;
  const originalBack = browser.history.back.bind(browser.history);
  browser.history.back = () => {
    backCalls += 1;
    originalBack();
  };

  const usedBack = leaveFaqUrl(browser.history, browser.location);

  assert.equal(usedBack, false);
  assert.equal(backCalls, 0);
  assert.equal(browser.location.hash, '');
  assert.equal(browser.location.pathname, '/');
  assert.equal(isFaqHash(browser.location), false);
});

test('Retour à l\'accueil après ouverture depuis le site utilise l\'historique', async () => {
  const browser = createBrowser('/');
  let view = 'marketplace';

  browser.addEventListener('popstate', () => {
    view = isFaqHash(browser.location) ? 'faq' : 'marketplace';
  });

  openFaqUrl(browser.history, browser.location);
  view = 'faq';
  assert.equal(browser.location.hash, '#/faq');

  const usedBack = leaveFaqUrl(browser.history, browser.location);
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(usedBack, true);
  assert.equal(browser.location.hash, '');
  assert.equal(view, 'marketplace');
});

test('quitter la FAQ sans y être ne change ni l\'adresse ni l\'historique', () => {
  const browser = createBrowser('/');
  assert.equal(leaveFaqUrl(browser.history, browser.location), false);
  assert.deepEqual(browser.entries, ['/']);
});
