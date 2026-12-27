import React, { useState } from 'react'
import { DateTime } from 'luxon'
import { Trend } from '../client/Analytics'
import { PublishingActivity } from '../client/Organization'

const metrics = {
  impressions: 'Impressions',
  engagements: 'Engagements',
  engagementRate: 'Engagement rate',
  followers: 'Followers',
  likes: 'Likes',
  replies: 'Replies',
  reposts: 'Reposts',
  followerGrowth: 'Follower growth',
}
const rate = (sample) => ({ ...sample, engagementRate: (sample.engagements * 100) / sample.impressions })
function report(accounts, days) {
  const series = []
  const today = DateTime.local().startOf('day')
  const empty = () => ({
    impressions: 0,
    engagements: 0,
    followers: 0,
    likes: 0,
    replies: 0,
    reposts: 0,
    followerGrowth: 0,
  })
  const totals = empty()
  for (let i = 90; i >= 0; i--) {
    const row = empty()
    for (const a of accounts) {
      const seed = (i + 3) * a.id
      const impressions = Math.round(
        ((2100 - 9 * i) * (1.22 + 0.51 * Math.sin(seed * 11) + 0.31 * Math.cos(seed * 3))) / a.id,
      )
      const likes = Math.round(impressions * (0.03 + 0.009 * Math.cos(seed)))
      const replies = Math.round(likes / 6),
        reposts = Math.round(likes / 4)
      row.impressions += impressions
      row.likes += likes
      row.replies += replies
      row.reposts += reposts
      row.engagements += likes + replies + reposts
      row.followerGrowth += Math.floor(likes / 8)
    }
    row.followers =
      (series.at(-1)?.followers ?? accounts.reduce((n, a) => n + Math.floor(3200 / a.id), 0)) +
      row.followerGrowth
    if (i < days)
      for (const k of Object.keys(totals)) totals[k] = k === 'followers' ? row[k] : totals[k] + row[k]
    series.push(rate({ ...row, day: today.minus({ days: i }).toISODate() }))
  }
  return { totals: rate(totals), series: series.slice(-days) }
}
export default function Reports({ state, button, select, accountId }) {
  const [activity, tab] = useState(false),
    [days, range] = useState(30)
  const [choice, choose] = useState(null)
  const id = choice?.scope === accountId ? choice.id : accountId
  return (
    <section className="column insights">
      <div className="toolbar">
        {button}
        <h2>Analyze</h2>
      </div>
      <div className="orgbody">
        <div className="insInner">
          <div className="insTabs">
            <button aria-pressed={!activity} onClick={() => tab(false)}>
              Performance
            </button>
            <button aria-pressed={activity} onClick={() => tab(true)}>
              Publishing activity
            </button>
          </div>
          {activity ? (
            <PublishingActivity {...{ state, accountId, select }} />
          ) : (
            <>
              <div className="insRow insHeading">
                <h1>Performance</h1>
                <select
                  aria-label="Analytics account"
                  value={id || ''}
                  onChange={(e) => choose({ scope: accountId, id: Number(e.target.value) })}
                >
                  <option value="">All accounts</option>
                  {state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.handle}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Date range"
                  value={days}
                  onChange={(e) => range(Number(e.target.value))}
                >
                  {[7, 30, 90].map((n) => (
                    <option key={n} value={n}>
                      Last {n} days
                    </option>
                  ))}
                </select>
              </div>
              <p className="insNote">
                Fictional metrics. See your simulated posts in Publishing activity.
              </p>
              <Trend
                labels={metrics}
                report={report(
                  state.accounts.filter((a) => !id || a.id === id),
                  days,
                )}
                note="Select a metric and move over the chart to inspect a day."
              />
            </>
          )}
        </div>
      </div>
    </section>
  )
}
