// Flatten connector options for the existing discovery UI, retaining their parent EVSE.
// An aggregate group remains one summary row regardless of its reported quantity.
function energyPrice(tariff) {
  return tariff.currency === 'INR' && tariff.unit === 'kWh' ? tariff.amount : null
}

export function toStationView(station) {
  const chargers = station.evses.flatMap((evse) => evse.connectors.map((connector) => ({
    id: connector.legacyId || `unit:${encodeURIComponent(evse.id)}:${encodeURIComponent(connector.id)}`,
    unitId: evse.id,
    connectorId: connector.id,
    recordKind: 'unit',
    isDemoData: station.isDemoData,
    label: evse.label || (connector.legacyId ? undefined : evse.id),
    ratedPowerKw: connector.ratedPowerKw,
    connectorType: connector.type,
    pricePerKwh: energyPrice(connector.tariff),
    tariff: connector.tariff,
    demoStatus: connector.demoStatus,
    operationalStatus: evse.operationalStatus,
    canBookDemo: station.isDemoData,
  })))
  for (const group of station.connectionGroups) {
    chargers.push({
      id: `group:${encodeURIComponent(group.id)}`,
      unitId: null,
      connectorId: null,
      recordKind: 'aggregate',
      isDemoData: station.isDemoData,
      label: 'Connection group',
      quantity: group.quantity,
      ratedPowerKw: group.ratedPowerKw,
      connectorType: group.connectorType,
      pricePerKwh: energyPrice(group.tariff),
      tariff: group.tariff,
      demoStatus: 'unknown',
      operationalStatus: group.operationalStatus,
      canBookDemo: false,
    })
  }
  return {
    id: station.legacyId ?? station.id,
    canonicalId: station.id,
    schemaVersion: station.schemaVersion,
    name: station.name,
    address: station.address,
    area: station.area,
    regionId: station.regionId,
    city: station.city,
    state: station.state,
    countryCode: station.countryCode,
    operator: station.operator,
    lat: station.location.lat,
    lng: station.location.lng,
    rating: station.rating,
    isDemoData: station.isDemoData,
    access: station.access,
    sources: station.sources,
    verification: station.verification,
    publicationStatus: station.publicationStatus,
    equipmentSummary: { unitCount: station.evses.length, groupCount: station.connectionGroups.length },
    chargers,
  }
}

export function getEquipmentCountLabel(station) {
  const summary = station.equipmentSummary
  if (!summary) return String(station.chargers?.length ?? 0)
  if (!summary.groupCount) return summary.unitCount ? String(summary.unitCount) : 'Unknown'
  const units = summary.unitCount ? `${summary.unitCount} identified unit${summary.unitCount === 1 ? '' : 's'} + ` : 'Unit count unknown · '
  return `${units}${summary.groupCount} connection group${summary.groupCount === 1 ? '' : 's'}`
}

export function getEquipmentNoun(chargers) {
  const unitIds = chargers.map((charger) => charger.unitId ?? charger.id)
  return chargers.some((charger) => charger.recordKind === 'aggregate') ||
    new Set(unitIds).size !== chargers.length ? 'connector options' : 'chargers'
}

export function canBookDemoCharger(station, charger) {
  return station?.isDemoData === true && !station.archived && Boolean(charger?.id) &&
    charger.recordKind !== 'aggregate' && charger.canBookDemo !== false
}
