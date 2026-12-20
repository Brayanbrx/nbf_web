import { contentSecurityPolicy } from './csp';

describe('Política de contenido', () => {
  it('permite por su huella solo los scripts que trae la página', () => {
    const policy = contentSecurityPolicy(`
      <script src="main.js" type="module"></script>
      <script type="application/ld+json" data-seo="">{"a":1}</script>
      <script id="ng-state" type="application/json">{"b":2}</script>
      <script>alert(1)</script>`);
    // echo -n 'alert(1)' | openssl dgst -sha256 -binary | base64
    expect(policy).toContain(
      "script-src 'self' 'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI=';",
    );
    expect(policy).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain('; frame-src https://www.youtube-nocookie.com;');
  });
});
