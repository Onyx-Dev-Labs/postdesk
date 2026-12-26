import React, { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { api, fmt } from './kit'

const metrics = {
  active: 'Total upvotes',
  upvotes: 'New upvotes',
  visitors: 'Unique visitors',
  conversionRate: 'Visitor conversion',
}
const actionMetrics = {
  githubClicks: 'GitHub clicks',
  deployClicks: 'Deploy clicks',
  tourStarts: 'Tour starts',
  tourHalf: 'Watched 50%',
  tourEnds: 'Tour completions',
}

export function WebsiteAnalytics({ Trend }) {
  const [days, setDays] = useState(30)
  const [version, refresh] = useState(0)
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  const hasActions = Object.keys(actionMetrics).every((name) =>
    Number.isSafeInteger(report?.totals?.[name]),
  )
  useEffect(() => {
    let current = true
    setReport(null)
    setError('')
    api('/api/website-analytics?days=' + days)
      .then((data) => {
        if (current) setReport(data)
      })
      .catch(() => {
        if (current) setError('Website analytics are unavailable. Try refreshing.')
      })
    return () => {
      current = false
    }
  }, [days, version])

  return (
    <section className="websiteReport">
      <div className="insRow insHeading">
        <h1>Website analytics</h1>
        <select
          aria-label="Website date range"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {[7, 30, 90].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
        </select>
        <button className="btn secondary" onClick={() => refresh((n) => n + 1)}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !report ? (
        <p role="status">Loading website analytics…</p>
      ) : (
        <>
          <p className="webPeriod">
            {hasActions ? 'Site activity' : 'Paid hosting interest'} ·{' '}
            {fmt(report.series[0].day, 'UTC', 'LLL d')} to{' '}
            {fmt(report.series.at(-1).day, 'UTC', 'LLL d, yyyy')} UTC
            {report.series.length < days && ' · Tracking started during this period'}
          </p>
          <Trend
            report={report}
            labels={hasActions ? { ...metrics, ...actionMetrics } : metrics}
            initialMetric="active"
            empty="Conversion appears after the first measured visit."
            note="Upvotes reflect active votes. New upvotes exclude votes that were undone. Blank days precede measurement of the selected metric."
          />
          {hasActions && (
            <div className="insSync">
              <h2>How are clicks and views counted?</h2>
              <p>
                Each browser tab counts once per link type and video milestone. Deploy clicks count visits
                to the Cloudflare setup flow. Installation success is unknown.
              </p>
              <p>
                The tour counts playback across distinct portions of the video. Completion requires
                reaching the end after watching at least 95%. Visitors who opt out are excluded.
              </p>
            </div>
          )}
          <div className="insSync">
            <h2>How many visitors voted?</h2>
            <p>
              {report.totals.visitors ? (
                <>
                  <strong>
                    {report.converted.toLocaleString()} of {report.totals.visitors.toLocaleString()}
                  </strong>{' '}
                  measured browsers cast an active vote in this period.
                </>
              ) : (
                'No measured visits in this period yet.'
              )}
            </p>
            <p>
              Each browser counts once per period and once per day on the chart. Private browsing,
              clearing cookies or using multiple devices can change the estimate. Visitors who opt out can
              still vote.
            </p>
          </div>
        </>
      )}
    </section>
  )
}
