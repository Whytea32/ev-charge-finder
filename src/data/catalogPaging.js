export const CATALOG_PAGE_SIZE = 500
export const MAX_CATALOG_RECORDS = 10000
export const MAX_SETTING_RECORDS = 20000

// Fetch sequential, document-ID-ordered pages. Publish no partial response.
// The caller supplies SDK-specific query construction; snapshots stay intact.
export async function readPagedDocuments(fetchPage, { pageSize = CATALOG_PAGE_SIZE, maxRecords = MAX_CATALOG_RECORDS } = {}) {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || !Number.isSafeInteger(maxRecords) || maxRecords < pageSize) throw new Error('Invalid catalogue paging limits')
  const documents = [], seen = new Set()
  let cursor = null
  for (;;) {
    const page = await fetchPage(cursor, pageSize)
    if (!Array.isArray(page) || page.length > pageSize) throw new Error('Invalid catalogue page')
    if (documents.length + page.length > maxRecords) throw new Error('Catalogue exceeds the supported regional read budget')
    for (const document of page) {
      if (typeof document?.id !== 'string' || !document.id || seen.has(document.id)) throw new Error('Duplicate or invalid paginated identity')
      seen.add(document.id)
      documents.push(document)
    }
    if (page.length < pageSize) return documents
    cursor = page.at(-1)
  }
}
