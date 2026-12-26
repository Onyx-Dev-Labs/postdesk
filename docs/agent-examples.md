# Connect a draft-only writer

Start with one writer and one profile. Postdesk enforces the permissions on the writer key. A prompt alone cannot limit a key that already has publishing rights.

1. In Postdesk, choose **Agents → New agent**. Select the intended profile and choose **Create draft-only key**. Leave automatic publishing and posting time management off.
2. Save the key privately. Cloudflare shows it once. A local Node workspace displays the path to a key file. Use a separate key for each writer.
3. Open **Agents → Hosted MCP** to copy the endpoint. Replace `https://postdesk.example.com/v2/mcp` in the examples with that exact URL. Verify the host before supplying credentials. Never forward headers to a redirect.

## Choose a client

| Client              | Example                                                       | Where to use it                                                                          |
| ------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Grokbot             | [Read-only connection prompt](../examples/agents/grokbot.txt) | Replace the URL and send the prompt. Enter credentials only in private connector fields. |
| Claude Code         | [claude-code.json](../examples/agents/claude-code.json)       | Merge the `postdesk` entry under `mcpServers` in the project's `.mcp.json`.              |
| Cursor              | [cursor.json](../examples/agents/cursor.json)                 | Merge the same entry from the Cursor example into `.cursor/mcp.json`.                    |
| Other HTTP clients  | [Header mapping](#hosted-mcp)                                 | Choose Streamable HTTP with custom headers.                                              |
| Local stdio clients | [stdio.json](../examples/agents/stdio.json)                   | Configure the client to run the Node bridge on the agent's host.                         |

Review project configuration before granting access, especially after pulling changes. Keep actual values out of project files, command arguments and chat. Writers do not need the owner password, workspace encryption key, provider credentials or Cloudflare build token.

## Hosted MCP

For Claude Code and Cursor, supply the following environment variables to the client process from your secret manager. Restart the client after changes. For Grokbot and other HTTP clients, use the same mapping in private header settings. Variable interpolation is client-specific.

| Header                    | Value                                                     |
| ------------------------- | --------------------------------------------------------- |
| `Authorization`           | `Bearer ` followed by the raw `POSTDESK_TOKEN` writer key |
| `CF-Access-Client-Id`     | `POSTDESK_ACCESS_CLIENT_ID`                               |
| `CF-Access-Client-Secret` | `POSTDESK_ACCESS_CLIENT_SECRET`                           |

**Cloudflare Access.** Both JSON examples include the two Access headers. Create a separate [service token](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/) for the writer and allow it through a **Service Auth** policy scoped to `/v2/*`. Keep the owner interface private. The Postdesk bearer header is still required.

**Without Access.** Remove both `CF-Access-` header entries. For a client running on the same machine as Postdesk, you can use `http://127.0.0.1:4317/v2/mcp`. A cloud bot's loopback points to its own host. Use your protected HTTPS endpoint for a remote bot.

Client references cover [Grok Bot custom headers](https://docs.grok.com/grok-bot/mcp), [Claude Code variable expansion](https://code.claude.com/docs/en/mcp#environment-variable-expansion-in-mcp-json) and [Cursor configuration](https://cursor.com/docs/context/mcp).

## Local stdio bridge

Use the [stdio example](../examples/agents/stdio.json) when your client can launch a process. Install Postdesk's dependencies with `npm ci` in a trusted checkout using Node.js 22.19 or newer. Replace both example paths with absolute paths on the agent's host. Give the bridge access to the writer file only, keeping the owner's workspace files private.

For a remote workspace, set `POSTDESK_URL` to its HTTPS **origin** without `/v2/mcp`. If Access is enabled, add `POSTDESK_ACCESS_CLIENT_ID_FILE` and `POSTDESK_ACCESS_CLIENT_SECRET_FILE` in the bridge's `env` section. Each points to a separate file containing only that value. Restart the bridge after rotating credentials.

## Verify before writing

Ask the agent to run this check first.

> Call only `list_social_sets` on Postdesk. Read every page using `limit` and `offset`. Report the ID, handle, platform, method and any `auto_publish` or `manage_schedule` permissions. Stop without writing anything.

Confirm the exact profile and ID. A draft-only account omits both permission fields. Even a paused `auto_publish` entry is a grant. If the results differ, stop and review **Agents → Publishing**. The presence of a tool like `publish_x_post` in the catalog does not prove the key can use it.

**Optional test draft.** This creates one saved draft. For an X profile, open the [sample tool arguments](../examples/agents/draft.json), replace the fictional ID `42` with the verified X ID and choose a unique `idempotency_key`. Call `create_draft` once. Reuse the exact same arguments only if retrying that request. For a LinkedIn profile instead, use its ID and change `platforms.x` to `platforms.linkedin`. Leave out `publish_at` and `plan_at`.

Call `get_draft` with the same `social_set_id` and the returned ID as `draft_id`. Expect `status: "draft"`. Confirm the destination and text in **Write → Drafts**. The owner can move the test to Trash.

If you see an HTML login page, check the Access policy and both service headers. If Postdesk returns 401, check the writer key and variable expansion. For 403, review the profile grant. A browser GET to `/v2/mcp` can return 405 because the MCP endpoint accepts POST. See the [agent API guide](agents.md) for more tools and troubleshooting.
