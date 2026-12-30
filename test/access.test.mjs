import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSign, generateKeyPairSync } from 'node:crypto'
import { createCloudApp } from '../cloud/http.mjs'
import { resetAccessCache } from '../cloud/access.mjs'
import { Store, random } from '../server/store.mjs'

const origin = 'https://workspace.example'
const team = 'proud-sun-ce80.cloudflareaccess.com'
const issuer = 'https://' + team
const aud = '4b59a40cae376ac0d50605c58a4611647b5f7f824b6aeb8c3a8805e016722ae6'
const ownerEmail = 'sean@inmantechnologies.com'
const certs = issuer + '/cdn-cgi/access/certs'

function keys() {
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const jwk = pair.publicKey.export({ format: 'jwk' })
  jwk.kid = 'owner-key'
  jwk.alg = 'RS256'
  jwk.use = 'sig'
  return { ...pair, jwk }
}

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function signJwt(privateKey, payload, header = { alg: 'RS256', kid: 'owner-key', typ: 'JWT' }) {
  const body = encode(header) + '.' + encode(payload)
  const signer = createSign('RSA-SHA256')
  signer.update(body)
  return body + '.' + signer.sign(privateKey).toString('base64url')
}

function identity(overrides = {}) {
  const now = Math.floor(Date.now() / 1000)
  return {
    type: 'app',
    aud: [aud],
    iss: issuer,
    email: ownerEmail,
    sub: 'owner-sub',
    iat: now,
    nbf: now - 5,
    exp: now + 3600,
    ...overrides,
  }
}

function mockCerts(t, jwk) {
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    if (String(url) === certs) return Response.json({ keys: [jwk] })
    return original(url, init)
  }
  resetAccessCache()
  t.after(() => {
    globalThis.fetch = original
    resetAccessCache()
  })
}

function accessEnv(password, extra = {}) {
  return {
    OWNER_PASSWORD: password,
    CF_ACCESS_TEAM_DOMAIN: team,
    CF_ACCESS_AUD: aud,
    CF_ACCESS_OWNER_EMAILS: ownerEmail,
    ...extra,
  }
}

function fixture(t, env) {
  const store = new Store({ live: true })
  t.after(() => store.db.close())
  const sessions = new Map()
  const app = createCloudApp({ store, env, origin, sessions, flows: new Map(), limits: new Map() })
  let cookie = ''
  async function request(path, body, extra = {}) {
    const response = await app.fetch(
      new Request(new URL(path, origin), {
        method: body ? 'POST' : 'GET',
        headers: {
          origin,
          'x-postdesk': 'owner',
          'content-type': 'application/json',
          cookie,
          ...extra,
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
    )
    if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0]
    return response
  }
  return { store, request, sessions, cookie: () => cookie, clearCookie: () => (cookie = '') }
}

test('unconfigured cloud workspace still requires the owner password', async (t) => {
  const password = random()
  const { privateKey } = keys()
  const { request } = fixture(t, { OWNER_PASSWORD: password })
  const token = signJwt(privateKey, identity())
  assert.equal((await request('/api/state', null, { 'cf-access-jwt-assertion': token })).status, 401)
  const login = await request('/api/login', { password })
  assert.equal(login.status, 200)
  assert.equal((await request('/api/state')).status, 200)
  const logout = await request('/api/logout', {})
  assert.deepEqual(await logout.json(), { ok: true })
})

test('valid Access JWT creates an owner session without the password', async (t) => {
  const password = random()
  const { privateKey, jwk } = keys()
  mockCerts(t, jwk)
  const { request, sessions } = fixture(t, accessEnv(password))
  const token = signJwt(privateKey, identity())
  const state = await request('/api/state', null, { 'cf-access-jwt-assertion': token })
  assert.equal(state.status, 200)
  assert.match(state.headers.get('set-cookie'), /pd_session=[\w-]+; Path=\/; HttpOnly; SameSite=Lax/)
  assert.equal(sessions.size, 1)
  assert.equal((await request('/api/state')).status, 200)
})

test('CF_Authorization cookie is accepted when the assertion header is absent', async (t) => {
  const password = random()
  const { privateKey, jwk } = keys()
  mockCerts(t, jwk)
  const { request } = fixture(t, accessEnv(password))
  const token = signJwt(privateKey, identity())
  const state = await request('/api/state', null, { cookie: 'CF_Authorization=' + token })
  assert.equal(state.status, 200)
})

test('password login remains available when Access is configured', async (t) => {
  const password = random()
  const { jwk } = keys()
  mockCerts(t, jwk)
  const { request } = fixture(t, accessEnv(password))
  assert.equal((await request('/api/state')).status, 401)
  assert.equal((await request('/api/login', { password })).status, 200)
  assert.equal((await request('/api/state')).status, 200)
})

test('bad signature, audience, expiry, issuer and email cannot open a session', async (t) => {
  const password = random()
  const owner = keys()
  const other = keys()
  mockCerts(t, owner.jwk)
  const { request } = fixture(t, accessEnv(password))
  const cases = [
    signJwt(other.privateKey, identity()),
    signJwt(
      owner.privateKey,
      identity({ aud: ['ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff'] }),
    ),
    signJwt(owner.privateKey, identity({ exp: Math.floor(Date.now() / 1000) - 120 })),
    signJwt(owner.privateKey, identity({ iss: 'https://other-team.cloudflareaccess.com' })),
    signJwt(owner.privateKey, identity({ email: 'intruder@example.com' })),
    'not-a-jwt',
  ]
  for (const token of cases) {
    const response = await request('/api/state', null, { 'cf-access-jwt-assertion': token })
    assert.equal(response.status, 401, token.slice(0, 24))
    assert.equal(response.headers.get('set-cookie'), null)
  }
})

test('service-token Access identities are never treated as the owner', async (t) => {
  const password = random()
  const { privateKey, jwk } = keys()
  mockCerts(t, jwk)
  const { request } = fixture(t, accessEnv(password))
  const token = signJwt(
    privateKey,
    identity({
      email: ownerEmail,
      sub: '',
      common_name: 'e367826f93b8d71185e03fe518aff3b4.access',
    }),
  )
  const response = await request('/api/state', null, { 'cf-access-jwt-assertion': token })
  assert.equal(response.status, 401)
})

test('writer API still requires a bearer token when an owner Access JWT is present', async (t) => {
  const password = random()
  const { privateKey, jwk } = keys()
  mockCerts(t, jwk)
  const { request, store } = fixture(t, accessEnv(password))
  const token = signJwt(privateKey, identity())
  assert.equal((await request('/api/state', null, { 'cf-access-jwt-assertion': token })).status, 200)
  const id = store.addBrowser('One', '@one')
  const grant = await (await request('/api/grant', { name: 'Writer', accountIds: [id] })).json()
  const denied = await request('/v2/social-sets', null, {
    'cf-access-jwt-assertion': token,
    authorization: '',
  })
  assert.equal(denied.status, 401)
  const allowed = await request('/v2/social-sets', null, {
    authorization: 'Bearer ' + grant.token,
    'x-postdesk': '',
  })
  assert.equal(allowed.status, 200)
})

test('logout clears the owner session and points at Access logout when configured', async (t) => {
  const password = random()
  const { privateKey, jwk } = keys()
  mockCerts(t, jwk)
  const { request } = fixture(t, accessEnv(password))
  const token = signJwt(privateKey, identity())
  assert.equal((await request('/api/state', null, { 'cf-access-jwt-assertion': token })).status, 200)
  const logout = await request('/api/logout', {})
  assert.equal(logout.status, 200)
  assert.deepEqual(await logout.json(), { ok: true, logout: '/cdn-cgi/access/logout' })
})

test('partial Access configuration fails closed', async (t) => {
  const store = new Store({ live: true })
  t.after(() => store.db.close())
  assert.throws(
    () =>
      createCloudApp({
        store,
        origin,
        env: { OWNER_PASSWORD: random(), CF_ACCESS_AUD: aud },
      }),
    /CF_ACCESS/,
  )
})
