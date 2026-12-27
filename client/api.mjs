export async function api(path, body) {
  const res = await fetch(
    path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-postdesk': 'owner' },
          body: JSON.stringify(body),
        },
  )
  const result = await res.json()
  if (!res.ok) throw Object.assign(new Error(result.error || 'Request failed'), { status: res.status })
  return result
}
