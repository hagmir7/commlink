export const historyDate = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '')
  return match ? `${match[3]}/${match[2]}/${match[1].slice(2)}` : '—'
}
export const historyAmount = (value) =>
  value == null
    ? '—'
    : Number(value).toLocaleString('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })

export function readHistory(data, company) {
  if (
    !data ||
    data.company?.toLowerCase() !== company.toLowerCase() ||
    !Array.isArray(data.nodes) ||
    !Array.isArray(data.links)
  ) {
    throw new Error('Historique invalide ou société différente.')
  }
  const ids = new Set()
  for (const node of data.nodes) {
    if (
      !node.id ||
      ids.has(node.id) ||
      !Number.isFinite(node.stage) ||
      !node.piece ||
      node.domaine !== 0
    ) {
      throw new Error('Document historique invalide.')
    }
    ids.add(node.id)
  }
  if (data.links.some((link) => !ids.has(link.source) || !ids.has(link.target))) {
    throw new Error('Les liens de l’historique sont incomplets.')
  }
  return data
}

export function historyDetailUrl(node) {
  const url = new URL(node.detailUrl, 'https://history.invalid')
  if (
    url.origin !== 'https://history.invalid' ||
    url.hash ||
    decodeURIComponent(url.pathname) !== `/documents/${node.piece}` ||
    url.searchParams.get('doType') !== String(node.doType) ||
    url.searchParams.get('doDomaine') !== '0' ||
    [...url.searchParams.keys()].some((key) => !['doType', 'doDomaine'].includes(key))
  ) {
    throw new Error('Adresse du document historique invalide.')
  }
  return url.pathname + url.search
}

export function layoutHistory(nodes, links) {
  const stages = [...new Set(nodes.map((node) => node.stage))].sort((a, b) => a - b)
  const groups = stages.map((stage) => nodes.filter((node) => node.stage === stage))
  const height = Math.max(280, ...groups.map((group) => group.length * 150 + 30))
  const positions = new Map()
  groups.forEach((group, column) => {
    const score = (node) => {
      const parents = links
        .filter((link) => link.target === node.id)
        .map((link) => positions.get(link.source))
        .filter(Boolean)
      return parents.length
        ? parents.reduce((sum, parent) => sum + parent.y, 0) / parents.length
        : height / 2
    }
    group.sort(
      (a, b) =>
        score(a) - score(b) ||
        String(a.date).localeCompare(String(b.date)) ||
        a.piece.localeCompare(b.piece)
    )
    group.forEach((node, row) =>
      positions.set(node.id, {
        ...node,
        x: 24 + column * 200,
        y: (height / group.length) * (row + 0.5) - 65
      })
    )
  })
  return {
    nodes: [...positions.values()],
    links,
    width: Math.max(400, stages.length * 200),
    height
  }
}

export function historyError(error) {
  const status = error?.response?.status
  if (status === 404) return 'Aucun en-tête ni trace trouvé pour ce document.'
  if (status === 422)
    return 'Cet historique dépasse les limites de sécurité. Aucun graphe partiel n’est affiché.'
  const data = error?.response?.data
  return (
    data?.message ||
    data?.detail ||
    data?.title ||
    (typeof data === 'string' ? data : error.message) ||
    'Chargement impossible.'
  )
}
