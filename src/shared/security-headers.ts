/**
 * The page is static, so scripts cannot carry a per-request nonce and inline scripts
 * have to be allowed. Everything else is limited to this site: no outside script, no
 * outside request, no framing.
 */
export function securityHeaders(isDev: boolean): { key: string; value: string }[] {
  const policy = [
    `default-src 'self'`,
    `script-src 'self' 'unsafe-inline'${isDev ? ` 'unsafe-eval'` : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`,
    `connect-src 'self'`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ];
  return [
    { key: 'Content-Security-Policy', value: policy.join('; ') },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'no-referrer' },
    { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  ];
}
