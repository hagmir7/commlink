import { api, getCompany } from '../utils/api'
import { historyDetailUrl, readHistory } from '../utils/documentHistory'

export async function getDocumentHistory(type, piece, company, signal) {
  if (!company || getCompany() !== company) throw new Error('La société a changé.')
  const { data } = await api.get(
    `/documents/${encodeURIComponent(type)}/${encodeURIComponent(piece)}/historique`,
    { signal }
  )
  if (signal.aborted || getCompany() !== company) throw new Error('La société a changé.')
  return readHistory(data, company)
}

export async function getHistoryDocument(node, company, signal) {
  if (!company || getCompany() !== company) throw new Error('La société a changé.')
  const { data } = await api.get(historyDetailUrl(node), { signal })
  if (signal.aborted || getCompany() !== company) throw new Error('La société a changé.')
  if (data?.piece !== node.piece || data.doType !== node.doType || !Array.isArray(data.lignes)) {
    throw new Error('Réponse du document historique invalide.')
  }
  return data
}
