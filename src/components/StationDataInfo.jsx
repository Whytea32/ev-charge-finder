import { safeSourceUrl } from '../data/stationModel.js'
import { formatSourceDate as dateLabel } from '../utils/sourceInfo.js'

function SourceLink({ url, children }) {
  const href = safeSourceUrl(url)
  return href ? <a href={href} target="_blank" rel="noreferrer">{children}<span className="visually-hidden"> (opens in a new tab)</span></a> : children
}

function StationDataInfo({ station }) {
  const verification = station.verification
  return (
    <section className="station-data-info" aria-label="Access and data provenance">
      <h2 className="section-title">Access and source</h2>
      <p>Access · {station.access?.type || 'unknown'}</p>
      {station.access?.hours && <p>Hours · {station.access.hours}</p>}
      {station.access?.notes && <p>{station.access.notes}</p>}
      <p>Independent verification · {verification?.verifiedAt ?
        <time dateTime={verification.verifiedAt}>{dateLabel(verification.verifiedAt)}</time> : 'Not recorded'}</p>
      {verification?.method && <p>{verification.method}</p>}
      {verification?.evidenceUrl && <p><SourceLink url={verification.evidenceUrl}>Verification evidence</SourceLink></p>}
      {!station.sources?.length ? <p>Source details not listed.</p> : station.sources.map((source, index) => (
        <div key={index}>
          <p><SourceLink url={source.url}>{source.provider}</SourceLink> · {source.stationId}</p>
          {source.attribution && <p>{source.attribution}</p>}
          <p>License · <SourceLink url={source.license.url}>{source.license.name || 'Not recorded'}</SourceLink></p>
          {source.importedAt && <p>Imported · <time dateTime={source.importedAt}>{dateLabel(source.importedAt)}</time></p>}
          {source.sourceUpdatedAt && <p>Source updated · <time dateTime={source.sourceUpdatedAt}>{dateLabel(source.sourceUpdatedAt)}</time></p>}
          {source.sourceVerifiedAt && <p>Source verification · <time dateTime={source.sourceVerifiedAt}>{dateLabel(source.sourceVerifiedAt)}</time></p>}
        </div>
      ))}
    </section>
  )
}

export default StationDataInfo
