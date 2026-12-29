const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

function share(script, attributes, title = '', description = '') {
    const button = new EventTarget();
    const attrs = { 'data-id': 'vb' };
    button.getAttribute = name => attrs[name];
    button.setAttribute = (name, value) => { attrs[name] = value; };

    const container = {
        getAttribute: name => attributes[name],
        querySelectorAll: () => [button]
    };
    const window = {
        document: {
            title,
            querySelector: () => description && { getAttribute: () => description },
            querySelectorAll: () => [container]
        },
        location: { href: 'https://example.org/page' },
        navigator: { clipboard: {}, canShare: true }
    };

    runInNewContext(script, { window });
    button.dispatchEvent(new Event('click'));
    return window.location.href;
}

for (const folder of ['src', 'dist']) {
    const script = readFileSync(require.resolve('../' + folder + '/share-buttons.js'), 'utf8');

    test(folder + ': Viber shares custom text and URL as one encoded parameter', () => {
        const url = 'https://example.org/words?q=a%20b&sort=1#top';
        const href = share(script, {
            'data-url': url,
            'data-title': 'Tea & 咖啡',
            'data-desc': '50% + #1'
        }, 'Ignored', 'Ignored');

        assert.equal(href, 'viber://forward?text=' + encodeURIComponent('Tea & 咖啡 - 50% + #1 ' + url));
    });

    test(folder + ': Viber falls back to page details and skips missing text', () => {
        const expected = text => 'viber://forward?text=' + encodeURIComponent(text + 'https://example.org/page');
        assert.equal(share(script, {}, 'Page', 'Details'), expected('Page - Details '));
        assert.equal(share(script, {}, 'Page'), expected('Page '));
        assert.equal(share(script, {}, '', 'Details'), expected('Details '));
        assert.equal(share(script, {}, '  ', '\n'), expected(''));
        assert.equal(share(script, {}), expected(''));
    });

    test(folder + ': Viber keeps the URL within its 200-character limit', () => {
        const url = 'https://example.org/page';
        const title = 'a'.repeat(200 - url.length - 1);
        assert.equal(share(script, {}, title, 'Too long'), 'viber://forward?text=' + encodeURIComponent(title + ' ' + url));
        assert.equal(share(script, {}, title + 'b'), 'viber://forward?text=' + encodeURIComponent(url));
        const longUrl = url + '?q=' + 'x'.repeat(200);
        assert.equal(share(script, { 'data-url': longUrl }, 'Page'), 'viber://forward?text=' + encodeURIComponent(longUrl));
    });
}
