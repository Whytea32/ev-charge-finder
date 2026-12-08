// A distant map selection stays visible without mounting thousands of rows.
export function stationListPage(stations, count, selectedId) {
  const page=stations.slice(0,count)
  const selected=stations.find(s=>s.id===selectedId)
  return selected&&!page.some(s=>s.id===selectedId)?[selected,...page]:page
}
