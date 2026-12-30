const teamHost = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/i
const emailAddress = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const skew = 60
const cache = new Map()

export function resetAccessCache() {
  cache.clear()
}

export function accessConfig(env = {}) {
  const team = String(env.CF_ACCESS_TEAM_DOMAIN || '').trim()
  const aud = String(env.CF_ACCESS_AUD || '').trim()
  const emails = String(env.CF_ACCESS_OWNER_EMAILS || '').trim()
  if (!team && !aud && !emails) return null
  if (!team || !aud || !emails)
    throw Error('Configure CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD and CF_ACCESS_OWNER_EMAILS together.')
  const host = team.replace(/^https:\/\//i, '').replace(/\/$/, '')
  if (!teamHost.test(host)) throw Error('Configure CF_ACCESS_TEAM_DOMAIN as a cloudflareaccess.com host.')
  const owners = [
    ...new Set(
      emails
        .split(',')
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean),
    ),
  ]
  if (!owners.length || owners.some((value) => !emailAddress.test(value)))
    throw Error('Configure CF_ACCESS_OWNER_EMAILS with at least one owner email.')
  return { issuer: 'https://' + host.toLowerCase(), aud, emails: owners }
}

function assertion(headers = {}) {
  const header = headers['cf-access-jwt-assertion']
  if (typeof header === 'string' && header.trim()) return header.trim()
  const cookie = headers.cookie || ''
  return /(?:^|; *)CF_Authorization=([^;]+)/.exec(cookie)?.[1]
}

function decode(part) {
  return JSON.parse(Buffer.from(part, 'base64url').toString())
}

async function jwks(issuer, kid) {
  const cached = cache.get(issuer)
  if (cached?.until > Date.now() && cached.keys.some((key) => key.kid === kid)) return cached.keys
  const response = await fetch(issuer + '/cdn-cgi/access/certs')
  if (!response.ok) return []
  const body = await response.json()
  const keys = Array.isArray(body?.keys) ? body.keys : []
  cache.set(issuer, { keys, until: Date.now() + 3600000 })
  return keys
}

export async function ownerFromAccess(headers, config) {
  if (!config) return false
  const token = assertion(headers)
  if (!token) return false
  try {
    const parts = token.split('.')
    if (parts.length !== 3 || parts.some((part) => !part)) return false
    const header = decode(parts[0])
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return false
    const jwk = (await jwks(config.issuer, header.kid)).find((key) => key.kid === header.kid)
    if (!jwk?.n || !jwk?.e) return false
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      Buffer.from(parts[2], 'base64url'),
      Buffer.from(parts[0] + '.' + parts[1]),
    )
    if (!valid) return false
    const payload = decode(parts[1])
    const now = Math.floor(Date.now() / 1000)
    if (payload.iss !== config.issuer) return false
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud]
    if (!audiences.includes(config.aud)) return false
    if (typeof payload.exp !== 'number' || payload.exp <= now - skew) return false
    if (payload.nbf != null && (typeof payload.nbf !== 'number' || payload.nbf > now + skew)) return false
    if (payload.common_name || payload.service_token_status === true) return false
    if (typeof payload.sub !== 'string' || !payload.sub) return false
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
    return config.emails.includes(email)
  } catch {
    return false
  }
}
